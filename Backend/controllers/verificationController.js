import { privateContacts } from '../utils/contactAccess.js';
import path from 'path';
import { unlink } from 'node:fs/promises';
import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import {
  encryptBufferToFile,
  decryptFileToBuffer,
  hashIdentityReference,
} from '../utils/encryption.js';
import { PRIVATE_VAULT_DIR } from '../middleware/uploadMiddleware.js';
import { createNotification } from '../services/notificationService.js';
import { recordAdminAction, recordAuditLog } from '../services/auditService.js';

const latest = `LEFT JOIN verification_events e ON e.user_id=u.id
  AND e.event_id=(SELECT MAX(x.event_id) FROM verification_events x WHERE x.user_id=u.id)`;

async function event(conn, userId, actor, id, method, stage, message = null) {
  await conn.execute(
    `INSERT INTO verification_events
    (user_id,actor_id,case_id,review_method,stage,public_message) VALUES (:1,:2,:3,:4,:5,:6)`,
    [userId, actor, id, method, stage, message]
  );
}

async function lockForSubmission(conn, userId) {
  const [[account]] = await conn.execute(
    'SELECT verification_status FROM users WHERE id=:1 FOR UPDATE',
    [userId]
  );
  const [[previous]] = await conn.execute(
    'SELECT stage FROM verification_events WHERE user_id=:1 ORDER BY event_id DESC FETCH FIRST 1 ROWS ONLY',
    [userId]
  );
  if (
    !['Pending', 'Rejected'].includes(account?.verification_status) &&
    !(
      account?.verification_status === 'Under Review' && previous?.stage === 'Information requested'
    )
  ) {
    throw new AppError(409, 'A review is already in progress or completed.');
  }
}

export async function requestAssistance(req, res) {
  if (req.body?.consent !== true)
    throw new AppError(400, 'Consent is required to request assistance.');
  const caseId = uuidv4();
  await withTransaction(async (conn) => {
    await lockForSubmission(conn, req.user.id);
    await event(conn, req.user.id, req.user.id, caseId, 'Assisted', 'Submitted');
    await conn.execute("UPDATE users SET verification_status='Under Review' WHERE id=:1", [
      req.user.id,
    ]);
  });
  return sendSuccess(res, 201, 'Assisted review requested.', {
    id: caseId,
    status: 'Under Review',
  });
}

export async function submitVerification(req, res) {
  const { documentType, documentReference } = req.body;
  if (documentType === 'Aadhaar Card')
    throw new AppError(
      400,
      'Choose another current photo ID or request assisted review. Do not upload Aadhaar.'
    );
  if (req.body.consent !== 'true')
    throw new AppError(400, 'Consent is required for document review.');
  const method = req.body.olderPhoto === 'true' ? 'Alternative' : 'Document';
  const allowedTypes = ['Passport', 'Driving Licence', 'Voter ID'];
  if (!allowedTypes.includes(documentType)) {
    throw new AppError(400, 'Unsupported government identity document type.');
  }
  if (
    typeof documentReference !== 'string' ||
    documentReference.trim().length < 4 ||
    documentReference.length > 100
  ) {
    throw new AppError(
      400,
      'A valid document reference number is required for duplicate detection.'
    );
  }

  const refHash = hashIdentityReference(documentType, documentReference);
  const existingDup = await query(
    'SELECT user_id FROM user_verifications WHERE identity_ref_hash = :1 AND user_id != :2 FETCH FIRST 1 ROWS ONLY',
    [refHash, req.user.id]
  );
  if (existingDup.length > 0) {
    throw new AppError(
      409,
      'This identity document is already associated with another Cozykin Stays account.'
    );
  }

  const maskedRef = `XXXX-${documentReference.trim().slice(-4)}`;
  const verificationId = `VER-${uuidv4().slice(0, 8).toUpperCase()}`;

  const files = req.files || {};
  if (!files.idFront?.length || !files.liveSelfie?.length)
    throw new AppError(400, 'ID front and selfie are required.');
  if (!files.liveSelfie[0].mimetype.startsWith('image/'))
    throw new AppError(400, 'Selfie must be an image.');
  const savedDocs = [];
  const createdFiles = [];

  await withTransaction(async (conn) => {
    await lockForSubmission(conn, req.user.id);
    await event(conn, req.user.id, req.user.id, verificationId, method, 'Submitted');
    await conn.execute(
      `MERGE INTO user_verifications v
       USING (SELECT :1 AS user_id FROM DUAL) src
       ON (v.user_id = src.user_id)
       WHEN MATCHED THEN
         UPDATE SET id = :2, document_type = :3, identity_ref_hash = :4, masked_ref = :5,
                    status = 'Under Review', review_notes = NULL, reviewer_id = NULL, reviewed_at = NULL,
                    liveness_passed = 0, face_match_passed = 0, liveness_score = NULL, updated_at = CURRENT_TIMESTAMP
       WHEN NOT MATCHED THEN
         INSERT (id, user_id, document_type, identity_ref_hash, masked_ref, liveness_provider, status)
         VALUES (:6, :7, :8, :9, :10, 'ManualAdminReview', 'Under Review')`,
      [
        req.user.id,
        verificationId,
        documentType,
        refHash,
        maskedRef,
        verificationId,
        req.user.id,
        documentType,
        refHash,
        maskedRef,
      ]
    );

    const [saved] = await conn.execute('SELECT id FROM user_verifications WHERE user_id=:1', [
      req.user.id,
    ]);
    const fileEntries = [
      { key: 'idFront', role: 'id_front' },
      { key: 'idBack', role: 'id_back' },
      { key: 'liveSelfie', role: 'live_selfie' },
    ];

    for (const entry of fileEntries) {
      const file = files[entry.key]?.[0];
      if (file) {
        const docId = `DOC-${uuidv4().slice(0, 8).toUpperCase()}`;
        const encPath = path.join(PRIVATE_VAULT_DIR, `${docId}.enc`);
        const { ivHex, authTagHex } = encryptBufferToFile(file.buffer, encPath);
        createdFiles.push(encPath);
        await conn.execute(
          `INSERT INTO user_documents (id, user_id, verification_id, doc_role, encrypted_file_path, iv_hex, auth_tag_hex, mime_type, file_size_bytes)
           VALUES (:1, :2, :3, :4, :5, :6, :7, :8, :9)`,
          [
            docId,
            req.user.id,
            saved[0].id,
            entry.role,
            encPath,
            ivHex,
            authTagHex,
            file.mimetype,
            file.size,
          ]
        );
        savedDocs.push({ docId, role: entry.role });
      }
    }

    await conn.execute("UPDATE users SET verification_status = 'Under Review' WHERE id = :1", [
      req.user.id,
    ]);
  }).catch(async (error) => {
    await Promise.allSettled(createdFiles.map((file) => unlink(file)));
    throw error;
  });

  await createNotification({
    targetRole: 'admin',
    category: 'Verification',
    title: 'New Identity Verification Submitted',
    message: `${req.user.name} submitted ${documentType} (${maskedRef}) for human verification review.`,
    actionTab: 'identity-face-verification',
  });

  return sendSuccess(
    res,
    201,
    'Verification documents encrypted and submitted for review. Account remains Under Review until approved.',
    {
      status: 'Under Review',
      maskedRef,
      uploadedDocuments: savedDocs,
    }
  );
}

const caseSelect = `SELECT COALESCE(e.case_id,v.id) AS id, u.id AS user_id, u.verification_status AS status,
  NVL(e.event_id,0) AS revision, e.stage, NVL(e.review_method,'Document') AS review_method,
  e.public_message AS review_notes, v.document_type,v.masked_ref, NVL(e.created_at,v.created_at) AS updated_at`;
const caseFrom =
  ` FROM users u ` +
  latest +
  `
  LEFT JOIN user_verifications v ON v.user_id=u.id AND (e.case_id IS NULL OR e.case_id=v.id)`;

export async function getVerificationStatus(req, res) {
  const [row] = await query(caseSelect + caseFrom + ' WHERE u.id=:1', [req.user.id]);
  return sendSuccess(res, 200, 'Verification status retrieved.', row);
}

export async function listPendingVerifications(req, res) {
  const rows = await query(
    caseSelect +
      ', u.full_name,u.email,u.mobile' +
      caseFrom +
      ` WHERE e.case_id IS NOT NULL OR v.id IS NOT NULL
      ORDER BY CASE WHEN u.verification_status='Under Review' THEN 0 ELSE 1 END, updated_at DESC`
  );
  return sendSuccess(res, 200, 'Verification queue retrieved.', privateContacts(req.user, rows));
}

export async function reviewVerification(req, res) {
  const { userId } = req.params;
  const { decision, notes, revision, checked } = req.body;
  if (
    !['Verified', 'Rejected', 'Information requested'].includes(decision) ||
    !Number.isInteger(revision) ||
    (notes != null && (typeof notes !== 'string' || notes.length > 500))
  ) {
    throw new AppError(400, 'Provide a valid decision and review revision.');
  }
  if (decision !== 'Verified' && !notes?.trim())
    throw new AppError(400, 'Explain the next step to the resident.');
  if (decision === 'Verified' && checked !== true)
    throw new AppError(400, 'Confirm that current evidence was checked.');
  if (userId === req.user.id) throw new AppError(403, 'Self review is unavailable.');
  const status = decision === 'Information requested' ? 'Under Review' : decision;
  await withTransaction(async (conn) => {
    await conn.execute('SELECT id FROM users WHERE id=:1 FOR UPDATE', [userId]);
    const [[row]] = await conn.execute(caseSelect + caseFrom + ' WHERE u.id=:1', [userId]);
    if (!row?.id) throw new AppError(404, 'No submission to review.');
    if (
      row.status !== 'Under Review' ||
      revision !== row.revision ||
      row.stage === 'Information requested'
    ) {
      throw new AppError(409, 'Review changed. Reload the queue before deciding.');
    }
    if (decision === 'Verified' && row.document_type === 'Aadhaar Card') {
      throw new AppError(400, 'Request a current alternative ID or assisted review.');
    }
    await event(
      conn,
      userId,
      req.user.id,
      row.id,
      row.review_method,
      decision,
      notes?.trim() || null
    );
    await conn.execute(
      `UPDATE user_verifications SET status=:1,review_notes=:2,reviewer_id=:3,
      reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE user_id=:4 AND id=:5`,
      [status, notes || null, req.user.id, userId, row.id]
    );
    await conn.execute('UPDATE users SET verification_status=:1 WHERE id=:2', [status, userId]);
  });

  await recordAdminAction({
    adminId: req.user.id,
    actionType: `Verification ${decision}`,
    targetType: 'user_verifications',
    targetId: userId,
    details: 'Manual review',
  });
  await recordAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: `Verification ${decision}`,
    target: userId,
    details: 'Manual review',
    ipAddress: req.ip,
  });

  await createNotification({
    userId,
    targetRole: 'user',
    category: 'Verification',
    title: `Identity Verification: ${decision}`,
    message: 'Open Verification to see your latest review and next steps.',
    actionTab: 'verification',
  });

  return sendSuccess(res, 200, `User verification marked as ${decision}.`);
}

export async function streamPrivateDocument(req, res) {
  const { docId } = req.params;
  const docs = await query(
    `SELECT d.* FROM user_documents d JOIN users u ON u.id=d.user_id
    ${latest} JOIN user_verifications v ON v.user_id=u.id AND v.id=d.verification_id
    WHERE d.id=:1 AND (e.case_id IS NULL OR e.case_id=v.id)`,
    [docId]
  );
  if (docs.length === 0) throw new AppError(404, 'Document not found.');

  const doc = docs[0];
  const perms = req.user.adminPermissions;
  const reviewer =
    req.user.role === 'superadmin' ||
    (req.user.role === 'admin' &&
      (!perms.length || perms.includes('*') || perms.includes('verifications')));
  if (doc.user_id !== req.user.id && !reviewer) {
    throw new AppError(403, 'Forbidden: cannot access another user’s private document.');
  }

  const plainBuffer = decryptFileToBuffer(doc.encrypted_file_path, doc.iv_hex, doc.auth_tag_hex);
  res.setHeader('Content-Type', doc.mime_type);
  res.setHeader('Cache-Control', 'no-store');
  return res.send(plainBuffer);
}

export async function listAdminDocumentsRecords(req, res) {
  const rows = await query(
    `SELECT d.id,d.doc_role,d.mime_type,d.created_at FROM user_documents d JOIN users u ON u.id=d.user_id
    ${latest} JOIN user_verifications v ON v.user_id=u.id AND v.id=d.verification_id
    WHERE d.user_id=:1 AND (e.case_id IS NULL OR e.case_id=v.id) ORDER BY d.created_at DESC`,
    [req.params.userId]
  );
  return sendSuccess(res, 200, 'Records retrieved.', rows);
}
