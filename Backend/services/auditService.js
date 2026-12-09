import { query } from '../config/database.js';

export async function recordAuditLog({
  actorId = null,
  actorRole = null,
  action,
  target = null,
  details = null,
  ipAddress = null,
}) {
  try {
    await query(
      `INSERT INTO audit_logs (actor_id, actor_role, action, target, details, ip_address)
       VALUES (:1, :2, :3, :4, :5, :6)`,
      [actorId, actorRole, action, target, details, ipAddress]
    );
  } catch (err) {
    console.error('Audit log insert failed:', err.message);
  }
}

export async function recordAdminAction({
  adminId,
  actionType,
  targetType,
  targetId,
  details = null,
}) {
  try {
    await query(
      `INSERT INTO admin_actions (admin_id, action_type, target_type, target_id, details)
       VALUES (:1, :2, :3, :4, :5)`,
      [adminId, actionType, targetType, targetId, details]
    );
  } catch (err) {
    console.error('Admin action insert failed:', err.message);
  }
}
