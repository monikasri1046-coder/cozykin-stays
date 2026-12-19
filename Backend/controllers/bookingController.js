import { requireRoom } from '../services/eligibility.js';
import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { createNotification } from '../services/notificationService.js';
import { recordAdminAction } from '../services/auditService.js';

export async function createBooking(req, res) {
  const { roomId, joiningDate, stayDurationMonths, agreementAccepted } = req.body;
  if (!roomId || !joiningDate || !stayDurationMonths) {
    throw new AppError(400, 'roomId, joiningDate, and stayDurationMonths are required.');
  }
  if (
    !['string', 'number'].includes(typeof stayDurationMonths) ||
    !Number.isSafeInteger(Number(stayDurationMonths)) ||
    Number(stayDurationMonths) < 1 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(joiningDate) ||
    !Number.isFinite(Date.parse(joiningDate)) ||
    new Date(joiningDate).toISOString().slice(0, 10) !== joiningDate
  ) {
    throw new AppError(400, 'Enter a valid joining date and positive whole months.');
  }
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format();
  if (joiningDate < today) throw new AppError(400, 'Joining date cannot be in the past.');
  if (agreementAccepted !== true) {
    throw new AppError(400, 'You must accept the room booking agreement to proceed.');
  }

  const bookingId = `BKG-${uuidv4().slice(0, 8).toUpperCase()}`;

  const created = await withTransaction(async (conn) => {
    await conn.execute('SELECT id FROM users WHERE id = :1 FOR UPDATE', [req.user.id]);
    const [existingActive] = await conn.execute(
      `SELECT id FROM bookings
       WHERE user_id = :1 AND status IN ('Pending', 'Approved', 'Payment Pending', 'Confirmed')
       FETCH FIRST 1 ROWS ONLY`,
      [req.user.id]
    );
    if (existingActive.length > 0) {
      throw new AppError(409, 'You already have an active or pending booking.');
    }

    const [rooms] = await conn.execute('SELECT * FROM rooms WHERE id = :1 FOR UPDATE', [roomId]);
    if (rooms.length === 0) throw new AppError(404, 'Room not found.');

    await requireRoom(conn, req.user.id, roomId);
    const room = rooms[0];
    if (room.availability_status !== 'Available' || room.available_beds < 1) {
      throw new AppError(409, 'Selected room has no available beds.');
    }

    await conn.execute(
      `INSERT INTO bookings (
         id, user_id, room_id, joining_date, stay_duration_months, monthly_rent, security_deposit,
         agreement_accepted, agreement_accepted_at, status
       ) VALUES (:1, :2, :3, TO_DATE(:4, 'YYYY-MM-DD'), :5, :6, :7, 1, CURRENT_TIMESTAMP, 'Pending')`,
      [
        bookingId,
        req.user.id,
        roomId,
        joiningDate,
        Number(stayDurationMonths),
        room.monthly_rent,
        room.security_deposit,
      ]
    );

    return {
      bookingId,
      roomId,
      roomName: room.room_name,
      monthlyRent: room.monthly_rent,
      securityDeposit: room.security_deposit,
      status: 'Pending',
    };
  });

  await createNotification({
    targetRole: 'admin',
    category: 'Booking',
    title: 'New Room Booking Request',
    message: `${req.user.name} requested booking ${bookingId} for ${created.roomName}.`,
    actionTab: 'booking-approvals',
  });

  return sendSuccess(res, 201, 'Booking request submitted and pending admin approval.', created);
}

export async function getMyBookings(req, res) {
  const rows = await query(
    `SELECT b.*, TO_CHAR(b.joining_date,'YYYY-MM-DD') AS join_day,
       r.room_number, r.room_name, r.location, r.address, r.electricity_charges, r.water_charges, r.internet_charges
     FROM bookings b
     JOIN rooms r ON b.room_id = r.id
     WHERE b.user_id = :1
     ORDER BY b.created_at DESC`,
    [req.user.id]
  );
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format();
  return sendSuccess(
    res,
    200,
    'Bookings retrieved.',
    rows.map((row) => ({
      ...row,
      check_in_open: row.status === 'Confirmed' && row.join_day <= today,
    }))
  );
}

export async function adminReviewBooking(req, res) {
  const { bookingId } = req.params;
  const { decision, notes } = req.body;
  if (!['Approved', 'Rejected'].includes(decision)) {
    throw new AppError(400, 'Decision must be Approved or Rejected.');
  }

  let targetUserId = null;
  let confirmed = false;
  await withTransaction(async (conn) => {
    const [bookings] = await conn.execute('SELECT * FROM bookings WHERE id = :1 FOR UPDATE', [
      bookingId,
    ]);
    if (bookings.length === 0) throw new AppError(404, 'Booking not found.');
    const b = bookings[0];
    if (b.status !== 'Pending') throw new AppError(409, 'Booking already reviewed.');
    targetUserId = b.user_id;

    if (decision === 'Approved') {
      const [rooms] = await conn.execute(
        'SELECT available_beds, availability_status FROM rooms WHERE id = :1 FOR UPDATE',
        [b.room_id]
      );
      await requireRoom(conn, b.user_id, b.room_id);
      if (rooms[0].availability_status !== 'Available' || rooms[0].available_beds < 1) {
        throw new AppError(409, 'Room no longer has available beds.');
      }
      confirmed = b.security_deposit === 0;
      if (confirmed) {
        await conn.execute(
          `UPDATE rooms SET available_beds=available_beds-1,
          availability_status=CASE WHEN available_beds=1 THEN 'Fully Occupied' ELSE 'Available' END
          WHERE id=:1`,
          [b.room_id]
        );
      }
      await conn.execute(
        'UPDATE bookings SET status = :1, admin_notes = :2, approved_by = :3, approved_at = CURRENT_TIMESTAMP WHERE id = :4',
        [confirmed ? 'Confirmed' : 'Payment Pending', notes || null, req.user.id, bookingId]
      );
    } else {
      await conn.execute(
        "UPDATE bookings SET status = 'Rejected', admin_notes = :1, approved_by = :2, approved_at = CURRENT_TIMESTAMP WHERE id = :3",
        [notes || null, req.user.id, bookingId]
      );
    }
  });

  await recordAdminAction({
    adminId: req.user.id,
    actionType: `Booking ${decision}`,
    targetType: 'bookings',
    targetId: bookingId,
    details: notes || '',
  });

  await createNotification({
    userId: targetUserId,
    targetRole: 'user',
    category: 'Booking',
    title: `Booking ${decision}`,
    message: confirmed
      ? `Booking ${bookingId} is confirmed. No deposit is due.`
      : decision === 'Approved'
        ? `Your booking ${bookingId} is approved! Complete payment to confirm your room.`
        : `Your booking ${bookingId} was rejected. ${notes || ''}`,
    actionTab: 'my-bookings',
  });

  return sendSuccess(res, 200, `Booking ${decision.toLowerCase()} successfully.`);
}

export async function cancelBooking(req, res) {
  const { bookingId } = req.params;
  await withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      'SELECT * FROM bookings WHERE id = :1 AND user_id = :2 FOR UPDATE',
      [bookingId, req.user.id]
    );
    if (rows.length === 0) throw new AppError(404, 'Booking not found.');
    const b = rows[0];
    if (!['Pending', 'Payment Pending', 'Confirmed'].includes(b.status)) {
      throw new AppError(400, `Booking cannot be cancelled from ${b.status} status.`);
    }

    const [active] = await conn.execute(
      "SELECT id FROM room_memberships WHERE booking_id=:1 AND status IN ('Active','LeavingPending')",
      [bookingId]
    );
    if (active.length) throw new AppError(409, 'Use checkout for an active stay.');
    await conn.execute("UPDATE bookings SET status = 'Cancelled' WHERE id = :1", [bookingId]);
    if (b.status === 'Confirmed') {
      await conn.execute(
        "UPDATE rooms SET available_beds = LEAST(total_beds, available_beds + 1), availability_status = CASE WHEN availability_status='Fully Occupied' THEN 'Available' ELSE availability_status END WHERE id = :1",
        [b.room_id]
      );
      await conn.execute(
        "UPDATE room_memberships SET status = 'CheckedOut', left_at = CURRENT_TIMESTAMP WHERE booking_id = :1",
        [bookingId]
      );
    }
  });

  return sendSuccess(res, 200, 'Booking cancelled successfully.');
}
