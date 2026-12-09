import { sendError } from '../utils/apiResponse.js';

export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 401, 'Authentication required.');
    }
    if (!allowedRoles.includes(req.user.role)) {
      return sendError(res, 403, 'Forbidden: insufficient role privileges.');
    }
    next();
  };
}

export function requirePermission(permissionKey) {
  return (req, res, next) => {
    if (!req.user) return sendError(res, 401, 'Authentication required.');
    if (req.user.role === 'superadmin') return next();
    if (req.user.role !== 'admin') {
      return sendError(res, 403, 'Forbidden: administrator access required.');
    }
    const perms = Array.isArray(req.user.adminPermissions) ? req.user.adminPermissions : [];
    if (perms.length === 0 || perms.includes('*') || perms.includes(permissionKey)) {
      return next();
    }
    return sendError(res, 403, `Forbidden: missing '${permissionKey}' permission.`);
  };
}

export function requireVerifiedUser(req, res, next) {
  if (!req.user) return sendError(res, 401, 'Authentication required.');
  if (req.user.role === 'admin' || req.user.role === 'superadmin') return next();
  if (!req.user.emailVerified || !req.user.mobileVerified) {
    return sendError(res, 403, 'Email and mobile OTP verification required.');
  }
  if (req.user.verificationStatus !== 'Verified') {
    return sendError(
      res,
      403,
      `Identity verification required. Current status: ${req.user.verificationStatus}.`
    );
  }
  next();
}
