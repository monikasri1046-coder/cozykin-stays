import { verifyChannelOtp } from './authController.js';
import { v4 as uuidv4 } from 'uuid';
import { query, executeWrite } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { normalizeEmail, normalizeIndianMobile } from '../utils/encryption.js';
import { createNotification } from '../services/notificationService.js';

export async function getProfile(req, res) {
  const rows = await query(
    `SELECT u.id, u.full_name, u.dob, u.email, u.mobile, u.user_category, u.occupation_details,
            u.gender, u.city, u.locality, u.preferred_location, u.profile_photo_path,
            u.email_verified, u.mobile_verified, u.verification_status, u.account_status, u.created_at,
            r.name AS role
     FROM users u
     JOIN roles r ON u.role_id = r.id
     WHERE u.id = :1 FETCH FIRST 1 ROWS ONLY`,
    [req.user.id]
  );
  if (rows.length === 0) throw new AppError(404, 'User profile not found.');
  return sendSuccess(res, 200, 'Profile retrieved.', {
    ...rows[0],
    adminPermissions: req.user.adminPermissions,
  });
}

export async function updateProfile(req, res) {
  const { fullName, userCategory, occupationDetails, gender, city, locality, preferredLocation } =
    req.body;

  if (gender != null && !['Male', 'Female', 'Other', 'Prefer not to say'].includes(gender))
    throw new AppError(400, 'Invalid gender.');
  const updated = await executeWrite(
    `UPDATE users
     SET full_name = COALESCE(:1, full_name),
         user_category = COALESCE(:2, user_category),
         occupation_details = COALESCE(:3, occupation_details),
         gender = COALESCE(:4, gender),
         city = COALESCE(:5, city),
         locality = COALESCE(:6, locality),
         preferred_location = COALESCE(:7, preferred_location)
     WHERE id = :8 AND (:9 IS NULL OR gender IS NULL OR gender='Prefer not to say' OR gender=:10)`,
    [
      fullName || null,
      userCategory || null,
      occupationDetails ?? null,
      gender || null,
      city ?? null,
      locality ?? null,
      preferredLocation ?? null,
      req.user.id,
      gender ?? null,
      gender ?? null,
    ]
  );
  if (!updated)
    throw new AppError(409, 'Gender is locked after selection. Contact support for corrections.');

  return sendSuccess(res, 200, 'Profile updated successfully.');
}

export async function uploadProfilePhoto(req, res) {
  if (!req.file) throw new AppError(400, 'Profile image file is required.');
  const relativePath = `/uploads/public/${req.file.filename}`;
  await query('UPDATE users SET profile_photo_path = :1 WHERE id = :2', [
    relativePath,
    req.user.id,
  ]);
  return sendSuccess(res, 200, 'Profile photo uploaded.', { profilePhotoPath: relativePath });
}

export async function updateContact(req, res) {
  const { email, mobile, otp } = req.body;
  if (
    Boolean(email) === Boolean(mobile) ||
    !/^\d{6}$/.test(otp) ||
    (mobile && !/^[6-9]\d{9}$/.test(mobile)) ||
    (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  ) {
    throw new AppError(400, 'Provide one new contact and its verification code.');
  }
  const channel = email ? 'email' : 'mobile';
  const target = (email || mobile).trim();
  await verifyChannelOtp({ channel, target, purpose: channel + '_change', otp });
  const normalized = email ? normalizeEmail(target) : normalizeIndianMobile(target);
  await query(
    `UPDATE users SET ${channel}=:1, normalized_${channel}=:2, ${channel}_verified=1 WHERE id=:3`,
    [target, normalized, req.user.id]
  );
  return sendSuccess(res, 200, 'Verified contact updated.');
}

export async function getUserHistory(req, res) {
  const [bookings, matches, payments] = await Promise.all([
    query(
      `SELECT b.*, r.room_number, r.room_name, r.location
       FROM bookings b JOIN rooms r ON b.room_id = r.id
       WHERE b.user_id = :1 ORDER BY b.created_at DESC`,
      [req.user.id]
    ),
    query(
      `SELECT m.*, u1.full_name AS user_one_name, u2.full_name AS user_two_name
       FROM roommate_matches m
       JOIN users u1 ON m.user_one_id = u1.id
       JOIN users u2 ON m.user_two_id = u2.id
       WHERE m.user_one_id = :1 OR m.user_two_id = :2 ORDER BY m.created_at DESC`,
      [req.user.id, req.user.id]
    ),
    query(
      'SELECT id,booking_id,payment_purpose,amount,currency,status,created_at,paid_at FROM payments WHERE user_id = :1 ORDER BY created_at DESC',
      [req.user.id]
    ),
  ]);

  return sendSuccess(res, 200, 'User history retrieved.', { bookings, matches, payments });
}

export async function getConsents(req, res) {
  const rows = await query('SELECT * FROM user_consents WHERE user_id = :1', [req.user.id]);
  return sendSuccess(res, 200, 'Consents retrieved.', rows);
}

export async function updateConsent(req, res) {
  const { purposeId, granted } = req.body;
  if (!purposeId || typeof granted !== 'boolean') {
    throw new AppError(400, 'purposeId and boolean granted are required.');
  }
  if (['core_platform', 'identity_verification'].includes(purposeId) && !granted) {
    throw new AppError(
      400,
      'Core service consents cannot be disabled while account is active. Submit a deletion request instead.'
    );
  }

  const flag = granted ? 1 : 0;
  await query(
    `MERGE INTO user_consents c
     USING (SELECT :1 AS user_id, :2 AS purpose_id FROM DUAL) src
     ON (c.user_id = src.user_id AND c.purpose_id = src.purpose_id)
     WHEN MATCHED THEN
       UPDATE SET granted = :3,
                  granted_at = CASE WHEN :4 = 1 THEN CURRENT_TIMESTAMP ELSE c.granted_at END,
                  withdrawn_at = CASE WHEN :5 = 0 THEN CURRENT_TIMESTAMP ELSE NULL END
     WHEN NOT MATCHED THEN
       INSERT (user_id, purpose_id, policy_version, granted, granted_at, withdrawn_at)
       VALUES (:6, :7, 'DPDP-v2025.1', :8,
               CASE WHEN :9 = 1 THEN CURRENT_TIMESTAMP ELSE NULL END,
               CASE WHEN :10 = 0 THEN CURRENT_TIMESTAMP ELSE NULL END)`,
    [req.user.id, purposeId, flag, flag, flag, req.user.id, purposeId, flag, flag, flag]
  );
  return sendSuccess(res, 200, 'Consent preference updated.');
}

export async function submitDataRequest(req, res) {
  const { requestType, details } = req.body;
  const allowed = ['Data Access', 'Data Correction', 'Account & Data Deletion'];
  if (!allowed.includes(requestType)) throw new AppError(400, 'Invalid DPDP requestType.');

  const id = `DPDP-${uuidv4().slice(0, 8).toUpperCase()}`;
  const status = requestType === 'Data Access' ? 'Ready for Download' : 'Pending Compliance Review';
  await query(
    'INSERT INTO data_requests (id, user_id, request_type, details, status) VALUES (:1, :2, :3, :4, :5)',
    [id, req.user.id, requestType, details || '', status]
  );

  await createNotification({
    targetRole: 'admin',
    category: 'Privacy',
    title: `DPDP ${requestType}`,
    message: `${req.user.name} submitted a ${requestType} request (${id}).`,
    actionTab: 'security-management',
  });

  return sendSuccess(res, 201, `${requestType} submitted.`, { id, status });
}

export async function submitAppeal(req, res) {
  const { reason, details } = req.body;
  if (!reason || !details) throw new AppError(400, 'Appeal reason and details are required.');
  const id = `APL-${uuidv4().slice(0, 8).toUpperCase()}`;
  await query('INSERT INTO appeals (id, user_id, reason, details) VALUES (:1, :2, :3, :4)', [
    id,
    req.user.id,
    reason,
    details,
  ]);
  await createNotification({
    targetRole: 'admin',
    category: 'Security',
    title: 'New Account Appeal',
    message: `${req.user.name} submitted an appeal (${id}).`,
    actionTab: 'security-management',
  });
  return sendSuccess(res, 201, 'Appeal submitted for admin review.', { id });
}

export async function listMeDataRequestsRecords(req, res) {
  const rows = await query(
    `SELECT * FROM data_requests WHERE user_id=:1 ORDER BY created_at DESC`,
    [req.user.id]
  );
  return sendSuccess(res, 200, 'Records retrieved.', rows);
}

export async function listMeAppealsRecords(req, res) {
  const rows = await query(`SELECT * FROM appeals WHERE user_id=:1 ORDER BY created_at DESC`, [
    req.user.id,
  ]);
  return sendSuccess(res, 200, 'Records retrieved.', rows);
}
