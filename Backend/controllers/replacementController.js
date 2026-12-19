import { roomRule, requireRoom, requirePair } from '../services/eligibility.js';
import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { calculateCompatibilityReport } from '../utils/compatibility.js';
import { createNotification } from '../services/notificationService.js';
import { recordAdminAction } from '../services/auditService.js';

export async function createReplacementRequest(req, res) {
  const { expectedLeavingDate, reason } = req.body;
  if (!expectedLeavingDate) throw new AppError(400, 'expectedLeavingDate is required.');

  const memberships = await query(
    "SELECT * FROM room_memberships WHERE user_id = :1 AND status = 'Active' FETCH FIRST 1 ROWS ONLY",
    [req.user.id]
  );
  if (memberships.length === 0) {
    throw new AppError(
      400,
      'An active checked-in room membership is required to request replacement.'
    );
  }
  const mem = memberships[0];

  const existing = await query(
    `SELECT id FROM replacement_requests
     WHERE leaving_user_id = :1 AND booking_id = :2 AND status NOT IN ('Completed', 'Rejected', 'Cancelled', 'Failed')
     FETCH FIRST 1 ROWS ONLY`,
    [req.user.id, mem.booking_id]
  );
  if (existing.length > 0) {
    throw new AppError(409, 'An active replacement request already exists for this booking.');
  }

  const reqId = `REP-${uuidv4().slice(0, 8).toUpperCase()}`;
  await withTransaction(async (conn) => {
    await conn.execute(
      `INSERT INTO replacement_requests
         (id, leaving_user_id, room_id, booking_id, membership_id, expected_leaving_date, reason, status)
       VALUES (:1, :2, :3, :4, :5, TO_DATE(:6, 'YYYY-MM-DD'), :7, 'Pending')`,
      [reqId, req.user.id, mem.room_id, mem.booking_id, mem.id, expectedLeavingDate, reason || null]
    );
    await conn.execute("UPDATE room_memberships SET status = 'LeavingPending' WHERE id = :1", [
      mem.id,
    ]);
  });

  await createNotification({
    targetRole: 'admin',
    category: 'Replacement',
    title: 'New Roommate Replacement Request',
    message: `${req.user.name} requested replacement (${reqId}) for room ${mem.room_id}.`,
    actionTab: 'smart-replacement',
  });

  const roommates = await query(
    "SELECT user_id FROM room_memberships WHERE room_id = :1 AND user_id != :2 AND status = 'Active'",
    [mem.room_id, req.user.id]
  );
  for (const rm of roommates) {
    await createNotification({
      userId: rm.user_id,
      targetRole: 'user',
      category: 'Replacement',
      title: 'Roommate Departure & Replacement Requested',
      message: `${req.user.name} plans to leave on ${expectedLeavingDate}. Choose to find a replacement or stay alone.`,
      actionTab: 'leave-requests',
    });
  }

  return sendSuccess(res, 201, 'Replacement request submitted.', { id: reqId, status: 'Pending' });
}

export async function getMyReplacementWorkflow(req, res) {
  const rows = await query(
    `SELECT rr.*, r.room_number, r.room_name, r.location, r.monthly_rent, r.security_deposit
     FROM replacement_requests rr
     JOIN rooms r ON rr.room_id = r.id
     WHERE rr.leaving_user_id = :1
        OR rr.room_id IN (SELECT room_id FROM room_memberships WHERE user_id = :2 AND status = 'Active')
        OR rr.selected_candidate_id = :3
     ORDER BY rr.created_at DESC`,
    [req.user.id, req.user.id, req.user.id]
  );
  return sendSuccess(res, 200, 'Replacement workflow retrieved.', rows);
}

export async function adminApproveReplacement(req, res) {
  const { replacementId } = req.params;
  const { decision, notes } = req.body;
  if (!['Approved', 'Rejected'].includes(decision)) {
    throw new AppError(400, 'Decision must be Approved or Rejected.');
  }

  const rows = await query(
    'SELECT * FROM replacement_requests WHERE id = :1 FETCH FIRST 1 ROWS ONLY',
    [replacementId]
  );
  if (rows.length === 0) throw new AppError(404, 'Replacement request not found.');
  const rr = rows[0];

  const nextStatus = decision === 'Approved' ? 'Matching' : 'Rejected';
  await withTransaction(async (conn) => {
    const [pending] = await conn.execute(
      'SELECT status FROM replacement_requests WHERE id=:1 FOR UPDATE',
      [replacementId]
    );
    if (pending[0]?.status !== 'Pending') throw new AppError(409, 'Already reviewed.');
    await conn.execute('UPDATE replacement_requests SET status = :1 WHERE id = :2', [
      nextStatus,
      replacementId,
    ]);
    await conn.execute(
      `INSERT INTO replacement_approvals (replacement_request_id, approver_id, approver_role, decision, notes)
       VALUES (:1, :2, 'Admin', :3, :4)`,
      [replacementId, req.user.id, decision, notes || null]
    );
    if (decision === 'Rejected') {
      await conn.execute("UPDATE room_memberships SET status = 'Active' WHERE id = :1", [
        rr.membership_id,
      ]);
    }
  });

  await recordAdminAction({
    adminId: req.user.id,
    actionType: `Replacement ${decision}`,
    targetType: 'replacement_requests',
    targetId: replacementId,
    details: notes || '',
  });

  await createNotification({
    userId: rr.leaving_user_id,
    targetRole: 'user',
    category: 'Replacement',
    title: `Replacement Request ${decision}`,
    message:
      decision === 'Approved'
        ? `Your replacement request ${replacementId} was approved. Matching is now active.`
        : `Your replacement request ${replacementId} was rejected. ${notes || ''}`,
    actionTab: 'leave-requests',
  });

  return sendSuccess(res, 200, `Replacement request updated to ${nextStatus}.`);
}

export async function findReplacementCandidates(req, res) {
  const { replacementId } = req.params;
  const rrRows = await query(
    `SELECT rr.*, r.location, r.monthly_rent
     FROM replacement_requests rr JOIN rooms r ON rr.room_id = r.id
     WHERE rr.id = :1 FETCH FIRST 1 ROWS ONLY`,
    [replacementId]
  );
  if (rrRows.length === 0) throw new AppError(404, 'Replacement request not found.');
  const rr = rrRows[0];

  await requireParticipant(req.user, rr);
  const remainingMembers = await query(
    "SELECT user_id FROM room_memberships WHERE room_id = :1 AND user_id != :2 AND status = 'Active' FETCH FIRST 1 ROWS ONLY",
    [rr.room_id, rr.leaving_user_id]
  );
  const anchorUserId = remainingMembers[0]?.user_id || rr.leaving_user_id;
  const anchorPrefsRows = await query(
    'SELECT * FROM user_preferences WHERE user_id = :1 FETCH FIRST 1 ROWS ONLY',
    [anchorUserId]
  );
  const anchorPrefs = anchorPrefsRows[0] || { min_budget: 0, max_budget: rr.monthly_rent * 1.5 };

  const eligibleUsers = await query(
    `SELECT u.id AS profile_id, u.full_name, u.user_category, u.preferred_location AS user_pref_loc, u.profile_photo_path, p.*
     FROM users u
     JOIN roles r ON u.role_id = r.id
     LEFT JOIN user_preferences p ON p.user_id = u.id
     WHERE u.id != :1 AND u.gender=(SELECT gender FROM users WHERE id=:2)
 AND EXISTS (SELECT 1 FROM rooms target_room WHERE target_room.id=:3 AND ${roomRule('target_room.id', 'u.gender')})
       AND u.verification_status = 'Verified'
       AND u.account_status = 'Active'
       AND r.name = 'user'
       AND u.id NOT IN (SELECT user_id FROM room_memberships WHERE status IN ('Active', 'PendingCheckIn', 'LeavingPending'))`,
    [rr.leaving_user_id, rr.leaving_user_id, rr.room_id]
  );

  const ranked = eligibleUsers
    .map((u) => {
      const comp = calculateCompatibilityReport(anchorPrefs, u);
      return {
        userId: u.profile_id,
        fullName: u.full_name,
        userCategory: u.user_category,
        preferredLocation: u.preferred_location || u.user_pref_loc,
        profilePhotoPath: u.profile_photo_path,
        ...comp,
      };
    })
    .sort((a, b) => b.compatibilityPercentage - a.compatibilityPercentage);

  return sendSuccess(res, 200, 'Replacement candidates retrieved.', ranked);
}

async function requireParticipant(user, rr) {
  if (
    rr.leaving_user_id === user.id ||
    user.role === 'superadmin' ||
    (user.role === 'admin' &&
      (!user.adminPermissions.length ||
        user.adminPermissions.some((p) => ['*', 'replacements'].includes(p))))
  )
    return;
  const rows = await query(
    "SELECT id FROM room_memberships WHERE room_id=:1 AND user_id=:2 AND status='Active'",
    [rr.room_id, user.id]
  );
  if (!rows.length) throw new AppError(403, 'Only participants may manage a replacement.');
}

export async function inviteReplacementCandidate(req, res) {
  const { replacementId } = req.params;
  const { candidateUserId, compatibilityScore } = req.body;
  if (!candidateUserId) throw new AppError(400, 'candidateUserId is required.');

  const [workflow] = await query('SELECT * FROM replacement_requests WHERE id=:1', [replacementId]);
  if (!workflow) throw new AppError(404, 'Replacement not found.');
  await requireParticipant(req.user, workflow);
  const candId = `RPC-${uuidv4().slice(0, 8).toUpperCase()}`;
  await withTransaction(async (conn) => {
    await conn.execute('SELECT id FROM replacement_requests WHERE id=:1 FOR UPDATE', [
      replacementId,
    ]);
    await requirePair(conn, workflow.leaving_user_id, candidateUserId);
    await requireRoom(conn, candidateUserId, workflow.room_id);
    const [current] = await conn.execute('SELECT status FROM replacement_requests WHERE id=:1', [
      replacementId,
    ]);
    if (current[0]?.status !== 'Matching')
      throw new AppError(409, 'Replacement is not accepting invitations.');
    await conn.execute(
      `MERGE INTO replacement_candidates rc
       USING (SELECT :1 AS replacement_request_id, :2 AS candidate_user_id FROM DUAL) src
       ON (rc.replacement_request_id = src.replacement_request_id AND rc.candidate_user_id = src.candidate_user_id)
       WHEN MATCHED THEN
         UPDATE SET invitation_status = 'Invited', compatibility_score = :3
       WHEN NOT MATCHED THEN
         INSERT (id, replacement_request_id, candidate_user_id, compatibility_score, invitation_status)
         VALUES (:4, :5, :6, :7, 'Invited')`,
      [
        replacementId,
        candidateUserId,
        Number(compatibilityScore || 75),
        candId,
        replacementId,
        candidateUserId,
        Number(compatibilityScore || 75),
      ]
    );
    await conn.execute(
      "UPDATE replacement_requests SET status = 'Awaiting Acceptance' WHERE id = :1",
      [replacementId]
    );
  });

  await createNotification({
    userId: candidateUserId,
    targetRole: 'user',
    category: 'Replacement',
    title: 'Roommate Replacement Invitation',
    message: `You have been invited as a replacement roommate for request ${replacementId}.`,
    actionTab: 'leave-requests',
  });

  return sendSuccess(res, 201, 'Replacement candidate invited.', { id: candId });
}

export async function candidateRespondReplacement(req, res) {
  const { replacementId } = req.params;
  const { decision } = req.body;
  if (!['Accepted', 'Rejected'].includes(decision)) {
    throw new AppError(400, 'Decision must be Accepted or Rejected.');
  }

  await withTransaction(async (conn) => {
    await conn.execute('SELECT id FROM replacement_requests WHERE id=:1 FOR UPDATE', [
      replacementId,
    ]);
    const [invites] = await conn.execute(
      `SELECT c.id FROM replacement_candidates c JOIN replacement_requests r ON r.id=c.replacement_request_id
      WHERE r.id=:1 AND c.candidate_user_id=:2 AND c.invitation_status='Invited' AND r.status='Awaiting Acceptance'`,
      [replacementId, req.user.id]
    );
    if (!invites.length) throw new AppError(409, 'No pending invitation.');
    await conn.execute(
      `UPDATE replacement_candidates
       SET invitation_status = :1, responded_at = CURRENT_TIMESTAMP
       WHERE replacement_request_id = :2 AND candidate_user_id = :3`,
      [decision, replacementId, req.user.id]
    );
    if (decision === 'Accepted') {
      await conn.execute(
        "UPDATE replacement_requests SET selected_candidate_id = :1, status = 'Awaiting Admin Approval' WHERE id = :2",
        [req.user.id, replacementId]
      );
    } else {
      await conn.execute("UPDATE replacement_requests SET status = 'Matching' WHERE id = :1", [
        replacementId,
      ]);
    }
  });

  await createNotification({
    targetRole: 'admin',
    category: 'Replacement',
    title: `Replacement Candidate ${decision}`,
    message: `${req.user.name} ${decision.toLowerCase()} replacement invitation ${replacementId}.`,
    actionTab: 'smart-replacement',
  });

  return sendSuccess(res, 200, `Replacement invitation ${decision.toLowerCase()}.`);
}

export async function finalizeReplacement(req, res) {
  const { replacementId } = req.params;
  const { paymentId = null, rentAdjustmentAmount = 0 } = req.body;

  const result = await withTransaction(async (conn) => {
    const [rrRows] = await conn.execute(
      'SELECT * FROM replacement_requests WHERE id = :1 FOR UPDATE',
      [replacementId]
    );
    if (rrRows.length === 0) throw new AppError(404, 'Replacement request not found.');
    const rr = rrRows[0];

    if (rr.status !== 'Awaiting Admin Approval' || !rr.selected_candidate_id) {
      throw new AppError(400, 'No accepted replacement candidate selected.');
    }

    const [candRows] = await conn.execute(
      'SELECT id, verification_status, account_status FROM users WHERE id = :1 FOR UPDATE',
      [rr.selected_candidate_id]
    );
    if (
      !candRows.length ||
      candRows[0].account_status !== 'Active' ||
      candRows[0].verification_status !== 'Verified'
    ) {
      throw new AppError(400, 'Replacement candidate must be verified.');
    }

    const [bookings] = await conn.execute(
      "SELECT id FROM bookings WHERE user_id=:1 AND status IN ('Pending','Approved','Confirmed','Payment Pending')",
      [rr.selected_candidate_id]
    );
    if (bookings.length) throw new AppError(409, 'The candidate already has a booking.');
    const [previous] = await conn.execute('SELECT status FROM bookings WHERE id=:1 FOR UPDATE', [
      rr.booking_id,
    ]);
    if (previous[0]?.status !== 'Confirmed')
      throw new AppError(409, 'The previous stay is no longer active.');
    const [oldMemRows] = await conn.execute(
      'SELECT * FROM room_memberships WHERE id = :1 FOR UPDATE',
      [rr.membership_id]
    );
    const oldMem = oldMemRows[0];
    if (oldMem?.status !== 'LeavingPending')
      throw new AppError(409, 'This membership has already changed.');

    const [roomRows] = await conn.execute('SELECT * FROM rooms WHERE id = :1 FOR UPDATE', [
      rr.room_id,
    ]);
    await requireRoom(conn, rr.selected_candidate_id, rr.room_id);
    const room = roomRows[0];

    await conn.execute(
      "UPDATE room_memberships SET status = 'Replaced', left_at = CURRENT_TIMESTAMP WHERE id = :1",
      [oldMem.id]
    );
    await conn.execute("UPDATE bookings SET status = 'Completed' WHERE id = :1", [rr.booking_id]);

    const newBookingId = `BKG-${uuidv4().slice(0, 8).toUpperCase()}`;
    const newMembershipId = `MEM-${uuidv4().slice(0, 8).toUpperCase()}`;
    const confId = `RCF-${uuidv4().slice(0, 8).toUpperCase()}`;

    await conn.execute(
      `INSERT INTO bookings (id, user_id, room_id, joining_date, stay_duration_months, monthly_rent, security_deposit, agreement_accepted, agreement_accepted_at, status, approved_by, approved_at)
       VALUES (:1, :2, :3, TRUNC(SYSDATE), 6, :4, :5, 1, CURRENT_TIMESTAMP, 'Confirmed', :6, CURRENT_TIMESTAMP)`,
      [
        newBookingId,
        rr.selected_candidate_id,
        rr.room_id,
        room.monthly_rent,
        room.security_deposit,
        req.user.id,
      ]
    );

    await conn.execute(
      `INSERT INTO room_memberships (id, user_id, room_id, booking_id, bed_number, status, joined_at)
       VALUES (:1, :2, :3, :4, :5, 'Active', CURRENT_TIMESTAMP)`,
      [newMembershipId, rr.selected_candidate_id, rr.room_id, newBookingId, oldMem.bed_number]
    );

    await conn.execute(
      `INSERT INTO replacement_confirmations (id, replacement_request_id, old_user_id, new_user_id, new_booking_id, new_membership_id, rent_adjustment_amount, payment_id, confirmed_at)
       VALUES (:1, :2, :3, :4, :5, :6, :7, :8, CURRENT_TIMESTAMP)`,
      [
        confId,
        replacementId,
        rr.leaving_user_id,
        rr.selected_candidate_id,
        newBookingId,
        newMembershipId,
        Number(rentAdjustmentAmount),
        paymentId,
      ]
    );

    await conn.execute("UPDATE replacement_requests SET status = 'Completed' WHERE id = :1", [
      replacementId,
    ]);

    return {
      confId,
      oldUserId: rr.leaving_user_id,
      newUserId: rr.selected_candidate_id,
      newBookingId,
      newMembershipId,
    };
  });

  await createNotification({
    userId: result.oldUserId,
    targetRole: 'user',
    category: 'Replacement',
    title: 'Replacement Completed',
    message: `Your replacement (${replacementId}) is completed. You can now finalize check-out.`,
    actionTab: 'leave-requests',
  });
  await createNotification({
    userId: result.newUserId,
    targetRole: 'user',
    category: 'Replacement',
    title: 'Room Membership Confirmed',
    message: `Welcome! Your replacement membership (${result.newMembershipId}) is now active.`,
    actionTab: 'my-room',
  });

  return sendSuccess(res, 200, 'Replacement finalized atomically.', result);
}

export async function listInvitationsRecords(req, res) {
  const rows = await query(
    `SELECT c.*,r.room_name FROM replacement_candidates c JOIN replacement_requests rr ON rr.id=c.replacement_request_id JOIN rooms r ON r.id=rr.room_id WHERE c.candidate_user_id=:1 ORDER BY c.created_at DESC`,
    [req.user.id]
  );
  return sendSuccess(res, 200, 'Records retrieved.', rows);
}
