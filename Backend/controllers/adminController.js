import { privateContacts } from '../utils/contactAccess.js';
import { disconnectSessions } from '../services/realtimeService.js';
import { executeWrite } from '../config/database.js';
import { query } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { recordAdminAction, recordAuditLog } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';

export async function getOverviewStats(_req, res) {
  const [
    usersCount,
    verifiedCount,
    pendingVerifCount,
    roomsCount,
    bookingsCount,
    pendingReplacements,
    emergencyCount,
    revenueSum,
    openComplaints,
  ] = await Promise.all([
    query(
      "SELECT COUNT(*) AS total FROM users u JOIN roles r ON u.role_id = r.id WHERE r.name = 'user'"
    ),
    query(
      "SELECT COUNT(*) AS total FROM users u JOIN roles r ON u.role_id = r.id WHERE r.name = 'user' AND u.verification_status = 'Verified'"
    ),
    query("SELECT COUNT(*) AS total FROM user_verifications WHERE status = 'Under Review'"),
    query(
      "SELECT COUNT(*) AS total, SUM(CASE WHEN availability_status = 'Available' AND available_beds > 0 THEN 1 ELSE 0 END) AS available FROM rooms WHERE availability_status != 'Inactive'"
    ),
    query('SELECT COUNT(*) AS total FROM bookings'),
    query(
      "SELECT COUNT(*) AS total FROM replacement_requests WHERE status IN ('Pending', 'Under Review')"
    ),
    query(
      "SELECT COUNT(*) AS total FROM emergency_requests WHERE status = 'Pending Emergency Admin Review'"
    ),
    query("SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE status = 'Paid'"),
    query("SELECT COUNT(*) AS total FROM complaints WHERE status IN ('Open', 'Investigating')"),
  ]);

  return sendSuccess(res, 200, 'Admin overview statistics retrieved.', {
    totalRegisteredUsers: usersCount[0].total,
    totalVerifiedUsers: verifiedCount[0].total,
    pendingVerifications: pendingVerifCount[0].total,
    totalRooms: roomsCount[0].total,
    availableRooms: Number(roomsCount[0].available || 0),
    totalBookings: bookingsCount[0].total,
    pendingReplacementRequests: pendingReplacements[0].total,
    emergencyLeaveRequests: emergencyCount[0].total,
    totalRevenue: Number(revenueSum[0].total || 0),
    pendingComplaints: openComplaints[0].total,
  });
}

export async function listUsers(req, res) {
  const { search = '', category = '' } = req.query;
  const conditions = ["r.name = 'user'"];
  const params = [];

  if (search) {
    params.push(...Array(3).fill(`%${search}%`));
    conditions.push(
      '(LOWER(u.full_name) LIKE LOWER(:1) OR LOWER(u.email) LIKE LOWER(:2) OR u.id LIKE :3)'
    );
  }
  if (category) {
    params.push(category);
    conditions.push(`u.user_category = :${params.length}`);
  }

  const rows = await query(
    `SELECT u.id, u.full_name, u.email, u.mobile, u.user_category, u.verification_status, u.account_status, u.created_at
     FROM users u JOIN roles r ON u.role_id = r.id
     WHERE ${conditions.join(' AND ')} ORDER BY u.created_at DESC`,
    params
  );
  return sendSuccess(res, 200, 'Users retrieved.', privateContacts(req.user, rows));
}

export async function updateUserAccountStatus(req, res) {
  const { userId } = req.params;
  const { status, reason } = req.body;
  const allowed = ['Active', 'Suspended', 'Blocked'];
  if (!allowed.includes(status)) throw new AppError(400, 'Invalid account status.');

  const changed = await executeWrite(
    "UPDATE users SET account_status = :1, block_reason = :2 WHERE id = :3 AND role_id = (SELECT id FROM roles WHERE name = 'user')",
    [status, reason || null, userId]
  );
  if (!changed) throw new AppError(404, 'Resident not found.');
  if (status !== 'Active') disconnectSessions(userId);
  await recordAdminAction({
    adminId: req.user.id,
    actionType: `User ${status}`,
    targetType: 'users',
    targetId: userId,
    details: reason || '',
  });
  await recordAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: `Account ${status}`,
    target: userId,
    details: reason || '',
    ipAddress: req.ip,
  });
  await createNotification({
    userId,
    targetRole: 'user',
    category: 'Security',
    title: `Account Status: ${status}`,
    message: `Your account status was updated to ${status}. ${reason || ''}`,
    actionTab: 'settings',
  });

  return sendSuccess(res, 200, `User account updated to ${status}.`);
}

export async function listAppeals(_req, res) {
  const rows = await query(
    'SELECT a.*, u.full_name, u.email FROM appeals a JOIN users u ON a.user_id = u.id ORDER BY a.created_at DESC'
  );
  return sendSuccess(res, 200, 'Appeals retrieved.', rows);
}

export async function reviewAppeal(req, res) {
  const { appealId } = req.params;
  const { decision, adminNotes } = req.body;
  if (!['Approved', 'Rejected'].includes(decision)) throw new AppError(400, 'Invalid decision.');

  const rows = await query('SELECT * FROM appeals WHERE id = :1 FETCH FIRST 1 ROWS ONLY', [
    appealId,
  ]);
  if (rows.length === 0) throw new AppError(404, 'Appeal not found.');

  await query(
    'UPDATE appeals SET status = :1, admin_notes = :2, reviewed_by = :3, reviewed_at = CURRENT_TIMESTAMP WHERE id = :4',
    [decision, adminNotes || null, req.user.id, appealId]
  );

  if (decision === 'Approved') {
    await query("UPDATE users SET account_status = 'Active', block_reason = NULL WHERE id = :1", [
      rows[0].user_id,
    ]);
  }

  return sendSuccess(res, 200, `Appeal ${decision.toLowerCase()}.`);
}

export async function listAllBookings(_req, res) {
  const rows = await query(
    `SELECT b.*, u.full_name, r.room_number, r.room_name
     FROM bookings b JOIN users u ON b.user_id = u.id JOIN rooms r ON b.room_id = r.id
     ORDER BY b.created_at DESC`
  );
  return sendSuccess(res, 200, 'All bookings retrieved.', rows);
}

export async function listAllReplacements(_req, res) {
  const rows = await query(
    `SELECT rr.*, u.full_name AS leaving_user_name, r.room_number
     FROM replacement_requests rr
     JOIN users u ON rr.leaving_user_id = u.id
     JOIN rooms r ON rr.room_id = r.id
     ORDER BY rr.created_at DESC`
  );
  return sendSuccess(res, 200, 'All replacement requests retrieved.', rows);
}

export async function listEmergencyRequests(_req, res) {
  const rows = await query(
    `SELECT e.*, u.full_name, r.room_number
     FROM emergency_requests e JOIN users u ON e.user_id = u.id JOIN rooms r ON e.room_id = r.id
     ORDER BY e.created_at DESC`
  );
  return sendSuccess(res, 200, 'Emergency requests retrieved.', rows);
}

export async function listAllComplaints(_req, res) {
  const rows = await query('SELECT * FROM complaints ORDER BY created_at DESC');
  return sendSuccess(res, 200, 'Complaints retrieved.', rows);
}

export async function listCheckoutsRecords(req, res) {
  const rows = await query(
    `SELECT c.*, u.full_name, r.room_name FROM check_out_records c JOIN users u ON u.id=c.user_id JOIN rooms r ON r.id=c.room_id ORDER BY c.created_at DESC`
  );
  return sendSuccess(res, 200, 'Records retrieved.', rows);
}

export async function listReviewsRecords(req, res) {
  const rows = await query(
    `SELECT v.*, r.room_name FROM reviews v JOIN rooms r ON v.room_id=r.id ORDER BY v.created_at DESC`
  );
  return sendSuccess(res, 200, 'Records retrieved.', rows);
}

export async function updateComplaintsResolveRecords(req, res) {
  const { status, notes } = req.body;
  if (!['Investigating', 'Resolved', 'Dismissed'].includes(status))
    throw new AppError(400, 'Invalid decision.');
  const changed = await executeWrite(
    `UPDATE complaints SET status=:1, resolution_notes=:2, resolved_by=:3 WHERE id=:4`,
    [status, notes || null, req.user.id, req.params.id]
  );
  if (!changed) throw new AppError(404, 'No matching request to update.');
  return sendSuccess(res, 200, 'Decision recorded.');
}

export async function updateEmergencyRequestsReviewRecords(req, res) {
  const { status, notes } = req.body;
  if (!['Approved', 'Rejected'].includes(status)) throw new AppError(400, 'Invalid decision.');
  const changed = await executeWrite(
    `UPDATE emergency_requests SET status=:1, admin_notes=:2, reviewed_by=:3, reviewed_at=CURRENT_TIMESTAMP WHERE id=:4 AND status='Pending Emergency Admin Review'`,
    [status, notes || null, req.user.id, req.params.id]
  );
  if (!changed) throw new AppError(404, 'No matching request to update.');
  return sendSuccess(res, 200, 'Decision recorded.');
}

export async function securityOverview(_req, res) {
  const [accounts, sessions] = await Promise.all([
    query(`SELECT u.id, u.full_name, u.account_status, u.failed_login_attempts, u.lockout_until
      FROM users u JOIN roles r ON r.id=u.role_id WHERE r.name='user'
      AND (u.failed_login_attempts>0 OR u.account_status IN ('Blocked','Suspended'))
      ORDER BY u.failed_login_attempts DESC`),
    query(`SELECT s.id, u.full_name, s.device_name, s.last_active_at FROM user_sessions s
      JOIN users u ON u.id=s.user_id JOIN roles r ON r.id=u.role_id
      WHERE r.name='user' AND s.is_active=1 AND s.expires_at>CURRENT_TIMESTAMP ORDER BY s.last_active_at DESC`),
  ]);
  return sendSuccess(res, 200, 'Security overview retrieved.', { accounts, sessions });
}

export async function revokeDevice(req, res) {
  const changed = await executeWrite(
    `UPDATE user_sessions SET is_active=0, revoked_at=CURRENT_TIMESTAMP
    WHERE id=:1 AND is_active=1 AND user_id IN (SELECT u.id FROM users u JOIN roles r ON r.id=u.role_id WHERE r.name='user')`,
    [req.params.id]
  );
  if (!changed) throw new AppError(404, 'Active resident session not found.');
  disconnectSessions(null, { only: req.params.id });
  await recordAdminAction({
    adminId: req.user.id,
    actionType: 'Revoke session',
    targetType: 'user_sessions',
    targetId: req.params.id,
  });
  return sendSuccess(res, 200, 'Session revoked.');
}
