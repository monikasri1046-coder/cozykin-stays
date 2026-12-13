import path from 'path';
import { unlink } from 'node:fs/promises';
import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { encryptBufferToFile, decryptFileToBuffer, hashIdentityReference } from '../utils/encryption.js';
import { PRIVATE_VAULT_DIR } from '../middleware/uploadMiddleware.js';
import { createNotification } from '../services/notificationService.js';
import { recordAdminAction, recordAuditLog } from '../services/auditService.js';

export async function submitVerification(req, res) {
  const { documentType, documentReference } = req.body;
  const allowedTypes = ['Aadhaar Card', 'Passport', 'Driving Licence', 'Voter ID'];
  if (!allowedTypes.includes(documentType)) {
    throw new AppError(400, 'Unsupported government identity document type.');
  }
  if (!documentReference || documentReference.trim().length < 4) {
    throw new AppError(400, 'A valid document reference number is required for duplicate detection.');
  }

  const refHash = hashIdentityReference(documentType, documentReference);
  const existingDup = await query(
    'SELECT user_id FROM user_verifications WHERE identity_ref_hash = :1 AND user_id != :2 FETCH FIRST 1 ROWS ONLY',
    [refHash, req.user.id]
  );
  if (existingDup.length > 0) {
    throw new AppError(409, 'This identity document is already associated with another Cozykin Stays account.');
  }

  const maskedRef = `XXXX-${documentReference.trim().slice(-4)}`;
  const verificationId = `VER-${uuidv4().slice(0, 8).toUpperCase()}`;

  const files = req.files || {};
  if (!files.idFront?.length || !files.liveSelfie?.length) throw new AppError(400, 'ID front and selfie are required.');
  if (!files.liveSelfie[0].mimetype.startsWith('image/')) throw new AppError(400, 'Selfie must be an image.');
  const savedDocs = [];
  const createdFiles = [];

  await withTransaction(async (conn) => {
    const [accounts] = await conn.execute('SELECT verification_status FROM users WHERE id=:1 FOR UPDATE', [req.user.id]);
    if (!['Pending','Rejected'].includes(accounts[0]?.verification_status)) {
      throw new AppError(409, 'This account is not awaiting a new submission.');
    }
    await conn.execute(
      `MERGE INTO user_verifications v
       USING (SELECT :1 AS user_id FROM DUAL) src
       ON (v.user_id = src.user_id)
       WHEN MATCHED THEN
         UPDATE SET document_type = :2, identity_ref_hash = :3, masked_ref = :4,
                    status = 'Under Review', review_notes = NULL, reviewer_id = NULL, reviewed_at = NULL,
                    liveness_passed = 0, face_match_passed = 0, liveness_score = NULL, updated_at = CURRENT_TIMESTAMP
       WHEN NOT MATCHED THEN
         INSERT (id, user_id, document_type, identity_ref_hash, masked_ref, liveness_provider, status)
         VALUES (:5, :6, :7, :8, :9, 'ManualAdminReview', 'Under Review')`,
      [req.user.id, documentType, refHash, maskedRef, verificationId, req.user.id, documentType, refHash, maskedRef]
    );

    const [saved] = await conn.execute('SELECT id FROM user_verifications WHERE user_id=:1', [req.user.id]);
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
          [docId, req.user.id, saved[0].id, entry.role, encPath, ivHex, authTagHex, file.mimetype, file.size]
        );
        savedDocs.push({ docId, role: entry.role });
      }
    }

    await conn.execute("UPDATE users SET verification_status = 'Under Review' WHERE id = :1", [req.user.id]);
  }).catch(async error => {
    await Promise.allSettled(createdFiles.map(file => unlink(file)));
    throw error;
  });

  await createNotification({
    targetRole: 'admin',
    category: 'Verification',
    title: 'New Identity Verification Submitted',
    message: `${req.user.name} submitted ${documentType} (${maskedRef}) for human verification review.`,
    actionTab: 'identity-face-verification',
  });

  return sendSuccess(res, 201, 'Verification documents encrypted and submitted for review. Account remains Under Review until approved.', {
    status: 'Under Review',
    maskedRef,
    uploadedDocuments: savedDocs,
  });
}

export async function getVerificationStatus(req, res) {
  const rows = await query(
    `SELECT id, document_type, masked_ref, liveness_provider, liveness_passed, face_match_passed,
            status, review_notes, reviewed_at, created_at, updated_at
     FROM user_verifications WHERE user_id = :1 FETCH FIRST 1 ROWS ONLY`,
    [req.user.id]
  );
  return sendSuccess(res, 200, 'Verification status retrieved.', rows[0] || { status: req.user.verificationStatus });
}

export async function listPendingVerifications(_req, res) {
  const rows = await query(
    `SELECT v.id, v.user_id, u.full_name, u.email, u.mobile, v.document_type, v.masked_ref,
            v.liveness_provider, v.liveness_passed, v.face_match_passed, v.status, v.review_notes, v.created_at
     FROM user_verifications v
     JOIN users u ON v.user_id = u.id
     ORDER BY CASE v.status
       WHEN 'Under Review' THEN 1
       WHEN 'Pending' THEN 2
       WHEN 'Rejected' THEN 3
       WHEN 'Verified' THEN 4
       ELSE 5 END, v.created_at DESC`
  );
  return sendSuccess(res, 200, 'Verification queue retrieved.', rows);
}

export async function reviewVerification(req, res) {
  const { userId } = req.params;
  const { decision, notes, livenessPassed, faceMatchPassed } = req.body;
  const allowed = ['Verified', 'Rejected', 'Suspended', 'Under Review'];
  if (!allowed.includes(decision)) {
    throw new AppError(400, 'Invalid verification decision.');
  }

  await withTransaction(async (conn) => {
    await conn.execute('SELECT id FROM users WHERE id=:1 FOR UPDATE', [userId]);
    const [records] = await conn.execute('SELECT id FROM user_verifications WHERE user_id=:1 FOR UPDATE', [userId]);
    if (!records.length) throw new AppError(404, 'No submission to review.');
    await conn.execute(
      `UPDATE user_verifications
       SET status = :1, review_notes = :2, reviewer_id = :3, reviewed_at = CURRENT_TIMESTAMP,
           liveness_passed = COALESCE(TO_NUMBER(:4), liveness_passed),
           face_match_passed = COALESCE(TO_NUMBER(:5), face_match_passed)
       WHERE user_id = :6`,
      [
        decision,
        notes || null,
        req.user.id,
        livenessPassed === undefined ? null : livenessPassed ? 1 : 0,
        faceMatchPassed === undefined ? null : faceMatchPassed ? 1 : 0,
        userId,
      ]
    );
    await conn.execute('UPDATE users SET verification_status = :1 WHERE id = :2', [decision, userId]);
  });

  await recordAdminAction({
    adminId: req.user.id,
    actionType: `Verification ${decision}`,
    targetType: 'user_verifications',
    targetId: userId,
    details: notes || '',
  });
  await recordAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: `Verification ${decision}`,
    target: userId,
    details: notes || '',
    ipAddress: req.ip,
  });

  await createNotification({
    userId,
    targetRole: 'user',
    category: 'Verification',
    title: `Identity Verification: ${decision}`,
    message:
      decision === 'Verified'
        ? 'Your identity and face verification have been approved!'
        : `Your verification status is now ${decision}. ${notes || ''}`,
    actionTab: 'verification',
  });

  return sendSuccess(res, 200, `User verification marked as ${decision}.`);
}

export async function streamPrivateDocument(req, res) {
  const { docId } = req.params;
  const docs = await query('SELECT * FROM user_documents WHERE id = :1 FETCH FIRST 1 ROWS ONLY', [docId]);
  if (docs.length === 0) throw new AppError(404, 'Document not found.');

  const doc = docs[0];
  const perms = req.user.adminPermissions;
  const reviewer = req.user.role === 'superadmin' || (req.user.role === 'admin' &&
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
  const rows = await query(`SELECT id,doc_role,mime_type,created_at FROM user_documents WHERE user_id=:1 ORDER BY created_at DESC`, [req.params.userId]);
  return sendSuccess(res, 200, 'Records retrieved.', rows);
}
