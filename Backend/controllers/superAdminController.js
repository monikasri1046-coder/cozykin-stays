import { hashPassword } from '../utils/password.js';
import { v4 as uuidv4 } from 'uuid';
import { query, executeWrite } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { normalizeEmail, normalizeIndianMobile } from '../utils/encryption.js';
import { recordAuditLog } from '../services/auditService.js';

export async function listAdmins(_req, res) {
  const rows = await query(
    `SELECT u.id, u.full_name, u.email, u.mobile, u.account_status, u.admin_permissions_json, u.created_at, r.name AS role
     FROM users u JOIN roles r ON u.role_id = r.id
     WHERE r.name IN ('admin', 'superadmin')
     ORDER BY u.created_at DESC`
  );
  return sendSuccess(res, 200, 'Admin accounts retrieved.', rows);
}

export async function createAdminAccount(req, res) {
  const { fullName, email, mobile, password, permissions = [] } = req.body;
  if (!fullName || !email || !mobile || !password || password.length < 8) {
    throw new AppError(400, 'fullName, email, mobile, and password (min 8 chars) are required.');
  }

  if (
    !Array.isArray(permissions) ||
    !permissions.length ||
    permissions.some((p) => typeof p !== 'string' || !p.trim())
  ) {
    throw new AppError(400, 'Specify permissions or explicit wildcard access.');
  }
  const normEmail = normalizeEmail(email);
  const normMobile = normalizeIndianMobile(mobile);
  const existing = await query(
    'SELECT id FROM users WHERE normalized_email = :1 OR normalized_mobile = :2 FETCH FIRST 1 ROWS ONLY',
    [normEmail, normMobile]
  );
  if (existing.length > 0) throw new AppError(409, 'Email or mobile already exists.');

  const adminId = `ADM-${uuidv4().slice(0, 8).toUpperCase()}`;
  const hash = await hashPassword(password);

  await query(
    `INSERT INTO users
       (id, role_id, full_name, email, normalized_email, mobile, normalized_mobile, password_hash,
        email_verified, mobile_verified, verification_status, account_status, admin_permissions_json)
     VALUES (:1, (SELECT id FROM roles WHERE name = 'admin'), :2, :3, :4, :5, :6, :7, 1, 1, 'Verified', 'Active', :8)`,
    [
      adminId,
      fullName.trim(),
      email.trim(),
      normEmail,
      mobile.trim(),
      normMobile,
      hash,
      JSON.stringify(permissions),
    ]
  );

  await recordAuditLog({
    actorId: req.user.id,
    actorRole: 'superadmin',
    action: 'Created Admin Account',
    target: adminId,
    details: JSON.stringify(permissions),
    ipAddress: req.ip,
  });

  return sendSuccess(res, 201, 'Admin account created by Super Admin.', { id: adminId });
}

export async function updateAdminAccount(req, res) {
  const { adminId } = req.params;
  const { accountStatus, permissions } = req.body;

  if (
    (accountStatus && !['Active', 'Suspended', 'Blocked'].includes(accountStatus)) ||
    (permissions &&
      (!Array.isArray(permissions) ||
        !permissions.length ||
        permissions.some((p) => typeof p !== 'string' || !p.trim())))
  ) {
    throw new AppError(400, 'Invalid administrator settings.');
  }
  const count = await executeWrite(
    `UPDATE users
     SET account_status = COALESCE(:1, account_status),
         admin_permissions_json = COALESCE(TO_CLOB(:2), admin_permissions_json)
     WHERE id = :3 AND role_id = (SELECT id FROM roles WHERE name = 'admin')`,
    [accountStatus || null, permissions ? JSON.stringify(permissions) : null, adminId]
  );

  if (!count) throw new AppError(404, 'Administrator not found.');
  await recordAuditLog({
    actorId: req.user.id,
    actorRole: 'superadmin',
    action: 'Updated Admin Account',
    target: adminId,
    details: JSON.stringify({ accountStatus, permissions }),
    ipAddress: req.ip,
  });

  return sendSuccess(res, 200, 'Admin account updated.');
}

export async function getAuditLogs(_req, res) {
  const rows = await query(
    'SELECT * FROM audit_logs ORDER BY created_at DESC FETCH FIRST 200 ROWS ONLY'
  );
  return sendSuccess(res, 200, 'Audit logs retrieved.', rows);
}
