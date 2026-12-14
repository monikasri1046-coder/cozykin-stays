import jwt from 'jsonwebtoken';
import { env } from '../config/environment.js';
import { query } from '../config/database.js';
import { sendError } from '../utils/apiResponse.js';

export async function authenticate(req, res, next) {
  try {
    const cookieToken = req.cookies?.cozykin_access_token;
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
    const token = cookieToken || bearerToken;

    if (!token) {
      return sendError(res, 401, 'Authentication required. Please log in.');
    }

    const decoded = jwt.verify(token, env.jwt.accessSecret);
    const rows = await query(
      `SELECT u.id, u.full_name, u.email, u.mobile, u.email_verified, u.mobile_verified,
              u.verification_status, u.account_status, u.admin_permissions_json,
              r.name AS role
       FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE u.id = :1 FETCH FIRST 1 ROWS ONLY`,
      [decoded.sub]
    );

    if (rows.length === 0) {
      return sendError(res, 401, 'Account not found.');
    }

    const user = rows[0];
    if (['Suspended', 'Blocked', 'Deleted'].includes(user.account_status)) {
      return sendError(res, 403, `Account is ${user.account_status}. Access denied.`);
    }

    if (decoded.sessionId) {
      const sessions = await query(
        `SELECT id, is_active, expires_at FROM user_sessions WHERE id = :1 AND user_id = :2 FETCH FIRST 1 ROWS ONLY`,
        [decoded.sessionId, user.id]
      );
      if (
        sessions.length === 0 ||
        !sessions[0].is_active ||
        new Date(sessions[0].expires_at) < new Date()
      ) {
        return sendError(res, 401, 'Session has expired or been revoked. Please log in again.');
      }
      query('UPDATE user_sessions SET last_active_at = CURRENT_TIMESTAMP WHERE id = :1', [
        decoded.sessionId,
      ]).catch(() => {});
    }

    let parsedPerms = [];
    if (typeof user.admin_permissions_json === 'string') {
      try {
        parsedPerms = JSON.parse(user.admin_permissions_json);
      } catch {
        parsedPerms = [];
      }
    } else if (Array.isArray(user.admin_permissions_json)) {
      parsedPerms = user.admin_permissions_json;
    }

    req.user = {
      id: user.id,
      name: user.full_name,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      emailVerified: Boolean(user.email_verified),
      mobileVerified: Boolean(user.mobile_verified),
      verificationStatus: user.verification_status,
      accountStatus: user.account_status,
      adminPermissions: parsedPerms,
      sessionId: decoded.sessionId || null,
    };

    next();
  } catch (err) {
    if (err instanceof jwt.JsonWebTokenError)
      return sendError(res, 401, 'Invalid or expired authentication token.');
    return sendError(res, 503, 'Session validation temporarily unavailable.');
  }
}
