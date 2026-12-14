import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { createNotification } from '../services/notificationService.js';
import { recordAdminAction } from '../services/auditService.js';

export async function performCheckIn(req, res) {
  const { bookingId, agreementAccepted } = req.body;
  const earlyCheckinApproved = false;
  if (!bookingId || ![true, 'true'].includes(agreementAccepted)) {
    throw new AppError(400, 'Confirmed bookingId and agreement acceptance are required.');
  }

  const photoUrls = (req.files || []).map((f) => `/uploads/public/${f.filename}`);
  const checkInId = `CHK-${uuidv4().slice(0, 8).toUpperCase()}`;

  const result = await withTransaction(async (conn) => {
    const [bookings] = await conn.execute(
      "SELECT b.*, TO_CHAR(b.joining_date, 'YYYY-MM-DD') AS join_day FROM bookings b WHERE b.id = :1 AND b.user_id = :2 FOR UPDATE",
      [bookingId, req.user.id]
    );
    if (bookings.length === 0) throw new AppError(404, 'Booking not found.');
    const b = bookings[0];
    if (b.status !== 'Confirmed') {
      throw new AppError(
        400,
        `Check-in is only allowed for Confirmed bookings. Current status: ${b.status}`
      );
    }

    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format();
    if (!earlyCheckinApproved && b.join_day > today)
      throw new AppError(409, 'Check-in opens on ' + b.join_day + ' (India time).');
    await conn.execute('SELECT id FROM rooms WHERE id=:1 FOR UPDATE', [b.room_id]);
    const [existingChk] = await conn.execute(
      'SELECT id FROM check_in_records WHERE booking_id = :1 FETCH FIRST 1 ROWS ONLY',
      [bookingId]
    );
    if (existingChk.length > 0)
      throw new AppError(409, 'Check-in already completed for this booking.');

    const [activeBeds] = await conn.execute(
      "SELECT bed_number FROM room_memberships WHERE room_id = :1 AND status IN ('Active', 'LeavingPending')",
      [b.room_id]
    );
    const usedBeds = new Set(activeBeds.map((m) => m.bed_number));
    const [roomRows] = await conn.execute(
      'SELECT total_beds FROM rooms WHERE id = :1 FETCH FIRST 1 ROWS ONLY',
      [b.room_id]
    );
    let assignedBed = null;
    for (let i = 1; i <= roomRows[0].total_beds; i += 1) {
      const candidate = `Bed-${i}`;
      if (!usedBeds.has(candidate)) {
        assignedBed = candidate;
        break;
      }
    }
    if (!assignedBed) throw new AppError(409, 'No free bed available in this room.');

    await conn.execute(
      `INSERT INTO check_in_records (id, booking_id, user_id, room_id, bed_number, early_checkin_approved, agreement_accepted, agreement_accepted_at, condition_photos_json, checked_in_at)
       VALUES (:1, :2, :3, :4, :5, :6, 1, CURRENT_TIMESTAMP, :7, CURRENT_TIMESTAMP)`,
      [
        checkInId,
        bookingId,
        req.user.id,
        b.room_id,
        assignedBed,
        earlyCheckinApproved ? 1 : 0,
        JSON.stringify(photoUrls),
      ]
    );

    const membershipId = `MEM-${uuidv4().slice(0, 8).toUpperCase()}`;
    await conn.execute(
      `INSERT INTO room_memberships (id, user_id, room_id, booking_id, bed_number, status, joined_at)
       VALUES (:1, :2, :3, :4, :5, 'Active', CURRENT_TIMESTAMP)`,
      [membershipId, req.user.id, b.room_id, bookingId, assignedBed]
    );

    return { checkInId, membershipId, assignedBed };
  });

  await createNotification({
    userId: req.user.id,
    targetRole: 'user',
    category: 'Check-in',
    title: 'Check-in Completed',
    message: `You are checked into ${result.assignedBed}. Welcome to your Cozykin Stays room!`,
    actionTab: 'my-room',
  });

  return sendSuccess(res, 201, 'Check-in completed successfully.', result);
}

export async function requestCheckOut(req, res) {
  const { bookingId, requestedLeavingDate, reason } = req.body;
  if (!bookingId || !requestedLeavingDate) {
    throw new AppError(400, 'bookingId and requestedLeavingDate are required.');
  }

  const memberships = await query(
    "SELECT * FROM room_memberships WHERE booking_id = :1 AND user_id = :2 AND status IN ('Active', 'LeavingPending') FETCH FIRST 1 ROWS ONLY",
    [bookingId, req.user.id]
  );
  if (memberships.length === 0) {
    throw new AppError(400, 'No active room membership found for this booking.');
  }

  const checkOutId = `OUT-${uuidv4().slice(0, 8).toUpperCase()}`;
  const finalPhotos = (req.files || []).map((f) => `/uploads/public/${f.filename}`);

  await withTransaction(async (conn) => {
    const [bookings] = await conn.execute('SELECT status FROM bookings WHERE id=:1 FOR UPDATE', [
      bookingId,
    ]);
    const [pending] = await conn.execute(
      "SELECT id FROM check_out_records WHERE booking_id=:1 AND status='Pending'",
      [bookingId]
    );
    if (bookings[0]?.status !== 'Confirmed' || pending.length)
      throw new AppError(409, 'Checkout already requested.');
    await conn.execute(
      `INSERT INTO check_out_records (id, booking_id, user_id, room_id, requested_leaving_date, reason, final_photos_json, status)
       VALUES (:1, :2, :3, :4, TO_DATE(:5, 'YYYY-MM-DD'), :6, :7, 'Pending')`,
      [
        checkOutId,
        bookingId,
        req.user.id,
        memberships[0].room_id,
        requestedLeavingDate,
        reason || null,
        JSON.stringify(finalPhotos),
      ]
    );
  });

  await createNotification({
    targetRole: 'admin',
    category: 'Check-out',
    title: 'New Check-out Request',
    message: `${req.user.name} submitted check-out request ${checkOutId} for ${requestedLeavingDate}.`,
    actionTab: 'checkout-management',
  });

  return sendSuccess(res, 201, 'Check-out request submitted.', {
    id: checkOutId,
    status: 'Pending',
  });
}

export async function adminCompleteCheckOut(req, res) {
  const { checkOutId } = req.params;
  const {
    actualLeavingDate,
    pendingRent = 0,
    damageCharges = 0,
    otherCharges = 0,
    inspectionRemarks,
    decision = 'Completed',
  } = req.body;

  if (
    !['Completed', 'Rejected'].includes(decision) ||
    [pendingRent, damageCharges, otherCharges].some(
      (x) => !Number.isFinite(Number(x)) || Number(x) < 0
    )
  ) {
    throw new AppError(400, 'Invalid checkout decision or charges.');
  }
  const outRows = await query(
    `SELECT c.*, b.joining_date, b.security_deposit
     FROM check_out_records c
     JOIN bookings b ON c.booking_id = b.id
     WHERE c.id = :1 FETCH FIRST 1 ROWS ONLY`,
    [checkOutId]
  );
  if (outRows.length === 0) throw new AppError(404, 'Check-out record not found.');
  const rec = outRows[0];

  const actualDateStr =
    actualLeavingDate || new Date(rec.requested_leaving_date).toISOString().slice(0, 10);
  const totalDeductions = Number(pendingRent) + Number(damageCharges) + Number(otherCharges);
  const refundable = Math.max(0, Number(rec.security_deposit) - totalDeductions);

  const joinMs = new Date(rec.joining_date).getTime();
  const leaveMs = new Date(actualDateStr).getTime();
  const days = Math.max(0, Math.round((leaveMs - joinMs) / (1000 * 60 * 60 * 24)));
  const months = Math.floor(days / 30);
  const remDays = days % 30;
  const durationSummary = `${months} Month(s), ${remDays} Day(s)`;

  await withTransaction(async (conn) => {
    const [locked] = await conn.execute('SELECT status FROM bookings WHERE id=:1 FOR UPDATE', [
      rec.booking_id,
    ]);
    const [requests] = await conn.execute(
      'SELECT status FROM check_out_records WHERE id=:1 FOR UPDATE',
      [checkOutId]
    );
    if (locked[0]?.status !== 'Confirmed' || requests[0]?.status !== 'Pending') {
      throw new AppError(409, 'Booking or checkout has already been processed.');
    }
    await conn.execute(
      `UPDATE check_out_records
       SET actual_leaving_date = TO_DATE(:1, 'YYYY-MM-DD'), stay_duration_summary = :2, pending_rent = :3, damage_charges = :4,
           other_charges = :5, refundable_deposit = :6, inspection_remarks = :7, status = :8, reviewed_by = :9, completed_at = CURRENT_TIMESTAMP
       WHERE id = :10`,
      [
        actualDateStr,
        durationSummary,
        Number(pendingRent),
        Number(damageCharges),
        Number(otherCharges),
        refundable,
        inspectionRemarks || null,
        decision,
        req.user.id,
        checkOutId,
      ]
    );

    if (decision === 'Completed') {
      await conn.execute("UPDATE bookings SET status = 'Completed' WHERE id = :1", [
        rec.booking_id,
      ]);
      await conn.execute(
        "UPDATE room_memberships SET status = 'CheckedOut', left_at = CURRENT_TIMESTAMP WHERE booking_id = :1",
        [rec.booking_id]
      );
      await conn.execute(
        "UPDATE rooms SET available_beds = LEAST(total_beds, available_beds + 1), availability_status = CASE WHEN availability_status='Fully Occupied' THEN 'Available' ELSE availability_status END WHERE id = :1",
        [rec.room_id]
      );
    }
  });

  await recordAdminAction({
    adminId: req.user.id,
    actionType: `Check-out ${decision}`,
    targetType: 'check_out_records',
    targetId: checkOutId,
    details: `Refundable: INR ${refundable}`,
  });

  if (decision === 'Completed') {
    await createNotification({
      userId: rec.user_id,
      targetRole: 'user',
      category: 'Check-out',
      title: 'Check-out Completed & Review Eligible',
      message: `Check-out ${checkOutId} completed (${durationSummary}). Refundable deposit: ₹${refundable}. Please share your stay review!`,
      actionTab: 'reviews',
    });
  }

  return sendSuccess(res, 200, `Check-out ${decision.toLowerCase()}.`, {
    stayDurationSummary: durationSummary,
    refundableDeposit: refundable,
  });
}

export async function submitEmergencyLeave(req, res) {
  const { bookingId, emergencyReason, expectedLeavingDate, additionalDetails } = req.body;
  if (!bookingId || !emergencyReason || !expectedLeavingDate) {
    throw new AppError(400, 'bookingId, emergencyReason, and expectedLeavingDate are required.');
  }

  const memberships = await query(
    "SELECT room_id FROM room_memberships WHERE booking_id = :1 AND user_id = :2 AND status IN ('Active', 'LeavingPending') FETCH FIRST 1 ROWS ONLY",
    [bookingId, req.user.id]
  );
  if (memberships.length === 0) throw new AppError(400, 'Active checked-in membership required.');

  const id = `EMG-${uuidv4().slice(0, 8).toUpperCase()}`;
  await query(
    `INSERT INTO emergency_requests (id, user_id, booking_id, room_id, emergency_reason, expected_leaving_date, additional_details)
     VALUES (:1, :2, :3, :4, :5, TO_DATE(:6, 'YYYY-MM-DD'), :7)`,
    [
      id,
      req.user.id,
      bookingId,
      memberships[0].room_id,
      emergencyReason,
      expectedLeavingDate,
      additionalDetails || null,
    ]
  );

  await createNotification({
    targetRole: 'admin',
    category: 'Emergency Leave',
    title: 'URGENT: Emergency Leave Request',
    message: `${req.user.name} submitted emergency leave (${emergencyReason}) for ${expectedLeavingDate}.`,
    actionTab: 'leave-management',
  });

  return sendSuccess(res, 201, 'Emergency leave request submitted for urgent admin review.', {
    id,
  });
}

export async function listCurrentRecords(req, res) {
  const rows = await query(
    `SELECT m.*,r.room_name,r.location,b.monthly_rent,b.security_deposit,
      (SELECT c.id FROM check_out_records c WHERE c.booking_id=m.booking_id AND c.status='Pending' FETCH FIRST 1 ROWS ONLY) AS checkout_id
    FROM room_memberships m JOIN rooms r ON r.id=m.room_id JOIN bookings b ON b.id=m.booking_id
    WHERE m.user_id=:1 AND m.status IN ('Active','LeavingPending')`,
    [req.user.id]
  );
  return sendSuccess(res, 200, 'Records retrieved.', rows);
}

export async function listEmergencyLeaveRecords(req, res) {
  const rows = await query(
    `SELECT * FROM emergency_requests WHERE user_id=:1 ORDER BY created_at DESC`,
    [req.user.id]
  );
  return sendSuccess(res, 200, 'Records retrieved.', rows);
}
