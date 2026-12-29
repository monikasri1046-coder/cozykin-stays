import {
  startVerification,
  checkVerification,
  sendTwilioOtp,
  requestCallApproval,
} from '../services/twilio.js';
import { disconnectSessions } from '../services/realtimeService.js';
import { hashPassword, verifyPassword, validatePassword } from '../utils/password.js';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { query, withTransaction, executeWrite } from '../config/database.js';
import { env } from '../config/environment.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import {
  normalizeEmail,
  normalizeIndianMobile,
  sha256,
  generateNumericOtp,
  maskEmail,
  maskMobile,
} from '../utils/encryption.js';
import { sendEmail, isEmailConfigured } from '../services/emailService.js';
import { createNotification } from '../services/notificationService.js';
import { recordAuditLog } from '../services/auditService.js';

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MINUTES = 15;
const OTP_EXPIRY_MINUTES = 5;
const MAX_OTP_ATTEMPTS = 5;

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2).max(150),
    dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid YYYY-MM-DD date of birth required'),
    email: z.string().trim().email(),
    mobile: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/, 'Valid 10-digit Indian mobile number required'),
    password: z
      .string()
      .min(8)
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/,
        'Password must include upper, lower, digit, and special character'
      ),
    confirmPassword: z.string(),
    userCategory: z
      .enum(['Student', 'Employee', 'Fresh Graduate', 'Self-Employed', 'Other'])
      .default('Student'),
    occupationDetails: z.string().trim().max(255).optional().default(''),
    gender: z.enum(['Male', 'Female', 'Other', 'Prefer not to say']).default('Prefer not to say'),
    termsAccepted: z.boolean().refine((v) => v === true, 'Terms and Conditions must be accepted'),
    privacyAccepted: z.boolean().refine((v) => v === true, 'Privacy Policy must be accepted'),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({
  identifier: z.string().trim().min(3),
  password: z.string().min(1),
  rememberMe: z.boolean().optional().default(false),
  deviceName: z.string().optional().default('Web Browser'),
  browser: z.string().optional().default('Unknown Browser'),
});

export const otpSendSchema = z.object({
  target: z.string().trim().min(3),
  purpose: z
    .enum(['registration', 'password_reset', 'email_change', 'mobile_change'])
    .default('registration'),
});

export const otpVerifySchema = z.object({
  target: z.string().trim().min(3),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, '6-digit numeric OTP required'),
  purpose: z
    .enum(['registration', 'password_reset', 'email_change', 'mobile_change'])
    .default('registration'),
});

function calculateAge(dobStr) {
  const [year, month, day] = dobStr.split('-').map(Number);
  const dob = new Date(year, month - 1, day);
  if (dob.getFullYear() !== year || dob.getMonth() !== month - 1 || dob.getDate() !== day)
    return -1;
  const today = new Date();
  const beforeBirthday =
    today.getMonth() < month - 1 || (today.getMonth() === month - 1 && today.getDate() < day);
  return today.getFullYear() - year - Number(beforeBirthday);
}

function issueTokens(user, sessionId, rememberMe) {
  const accessToken = jwt.sign({ sub: user.id, role: user.role, sessionId }, env.jwt.accessSecret, {
    expiresIn: env.jwt.accessExpiresIn,
  });
  const refreshToken = jwt.sign(
    { sub: user.id, sessionId, type: 'refresh', rememberMe, jti: uuidv4() },
    env.jwt.refreshSecret,
    { expiresIn: env.jwt.refreshExpiresIn }
  );
  return { accessToken, refreshToken };
}

function setAuthCookies(res, accessToken, refreshToken, rememberMe) {
  const lifetime = (token) => Math.max(0, jwt.decode(token).exp * 1000 - Date.now());
  res.cookie('cozykin_access_token', accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    ...(rememberMe ? { maxAge: lifetime(accessToken) } : {}),
  });
  res.cookie('cozykin_refresh_token', refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    ...(rememberMe ? { maxAge: lifetime(refreshToken) } : {}),
  });
}

export async function register(req, res) {
  const body = req.validatedBody;
  const age = calculateAge(body.dob);
  if (age < 18 || age > 40) {
    throw new AppError(
      400,
      'Age eligibility requirement: residents must be between 18 and 40 years old.'
    );
  }

  const normEmail = normalizeEmail(body.email);
  const normMobile = normalizeIndianMobile(body.mobile);

  const existing = await query(
    'SELECT id, normalized_email, normalized_mobile FROM users WHERE normalized_email = :1 OR normalized_mobile = :2 FETCH FIRST 1 ROWS ONLY',
    [normEmail, normMobile]
  );
  if (existing.length > 0) {
    const dup = existing[0];
    if (dup.normalized_email === normEmail) {
      throw new AppError(409, 'An account with this email address already exists.');
    }
    throw new AppError(409, 'An account with this mobile number already exists.');
  }

  const passwordHash = await hashPassword(body.password);
  const userId = `USR-${uuidv4().slice(0, 8).toUpperCase()}`;

  await withTransaction(async (conn) => {
    await conn.execute(
      `INSERT INTO users
        (id, role_id, full_name, dob, email, normalized_email, mobile, normalized_mobile, password_hash,
         user_category, occupation_details, gender, account_status, verification_status)
       VALUES (:1, (SELECT id FROM roles WHERE name = 'user'), :2, TO_DATE(:3, 'YYYY-MM-DD'), :4, :5, :6, :7, :8, :9, :10, :11, 'PendingVerification', 'Pending')`,
      [
        userId,
        body.fullName,
        body.dob,
        body.email.trim(),
        normEmail,
        body.mobile.trim(),
        normMobile,
        passwordHash,
        body.userCategory,
        body.occupationDetails,
        body.gender,
      ]
    );

    await conn.execute(
      `INSERT INTO user_consents (user_id, purpose_id, policy_version, granted, granted_at)
       VALUES (:1, 'core_platform', 'DPDP-v2025.1', 1, CURRENT_TIMESTAMP)`,
      [userId]
    );
    await conn.execute(
      `INSERT INTO user_consents (user_id, purpose_id, policy_version, granted, granted_at)
       VALUES (:1, 'identity_verification', 'DPDP-v2025.1', 1, CURRENT_TIMESTAMP)`,
      [userId]
    );
  });

  await recordAuditLog({
    actorId: userId,
    actorRole: 'user',
    action: 'User Registered',
    target: userId,
    ipAddress: req.ip,
  });

  return sendSuccess(res, 201, 'Registration created. Please verify your email and mobile OTP.', {
    userId,
    emailMasked: maskEmail(body.email),
    mobileMasked: maskMobile(body.mobile),
  });
}

const callApprovalEnabled = () =>
  process.env.SMS_PROVIDER === 'verify' && process.env.ENABLE_TWILIO_CALL_APPROVAL === 'true';

export const approveMobileSchema = z.object({
  target: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Valid 10-digit Indian mobile number required'),
});

export async function approveMobileByCall(req, res) {
  if (!callApprovalEnabled()) throw new AppError(404, 'Phone approval is not available.');
  const mobile = normalizeIndianMobile(req.validatedBody.target);
  // Only call numbers from a sign-up in progress, so this cannot be used to ring anyone else.
  const [user] = await query(
    `SELECT id FROM users WHERE normalized_mobile = :1 AND mobile_verified = 0
     AND account_status = 'PendingVerification' FETCH FIRST 1 ROWS ONLY`,
    [mobile]
  );
  if (!user) throw new AppError(404, 'No pending registration uses this mobile number.');
  try {
    const code = await requestCallApproval('+91' + mobile);
    return sendSuccess(res, 200, 'Twilio is calling this number.', { code });
  } catch (error) {
    console.warn('Twilio approval call failed', error.httpStatus, error.providerCode);
    if (error.providerCode === 21450)
      return sendSuccess(res, 200, 'This number is already approved.', { alreadyApproved: true });
    throw new AppError(
      503,
      'The approval call could not be started. The Twilio trial may have reached its limit of approved numbers.'
    );
  }
}

export function mobileVerificationError(error) {
  console.warn('Twilio Verify failed', error.httpStatus, error.providerCode);
  if (error.providerCode === 21608 && callApprovalEnabled())
    return new AppError(
      403,
      'This number needs a one-time approval before it can receive codes. On the website, choose "Approve by phone call".',
      { approveByCall: true }
    );
  if (error.providerCode === 21608)
    return new AppError(
      403,
      'This number needs approval in Twilio. Contact the app administrator to verify it before retrying.'
    );
  if (error.httpStatus === 429 || error.providerCode === 60203)
    return new AppError(429, 'Too many verification requests. Please wait before trying again.');
  if (error.providerCode === 60200)
    return new AppError(400, 'Invalid verification details. Check the mobile number or code.');
  return new AppError(503, 'Mobile verification unavailable. Please try again later.');
}

async function createAndSendOtp({ channel, target, purpose, userId = null }) {
  if (
    channel === 'email'
      ? !z.string().email().max(191).safeParse(target).success
      : !/^(?:\+91)?[6-9]\d{9}$/.test(target)
  )
    throw new AppError(400, 'Invalid contact.');
  const normalizedTarget =
    channel === 'email' ? normalizeEmail(target) : normalizeIndianMobile(target);
  const otp = generateNumericOtp(6);
  const useVerify = channel === 'mobile' && process.env.SMS_PROVIDER === 'verify';
  let otpHash = sha256(otp);
  if (useVerify) {
    try {
      otpHash = await startVerification('+91' + normalizedTarget);
    } catch (error) {
      throw mobileVerificationError(error);
    }
  }

  await query(
    `UPDATE otp_verifications SET invalidated = 1
     WHERE target_identifier = :1 AND channel = :2 AND purpose = :3 AND verified_at IS NULL`,
    [normalizedTarget, channel, purpose]
  );

  await query(
    `INSERT INTO otp_verifications (user_id, channel, target_identifier, purpose, otp_hash, expires_at)
     VALUES (:1, :2, :3, :4, :5, CURRENT_TIMESTAMP + NUMTODSINTERVAL(:6, 'MINUTE'))`,
    [userId, channel, normalizedTarget, purpose, otpHash, OTP_EXPIRY_MINUTES]
  );

  let deliveryStatus = { delivered: false, reason: '' };
  if (channel === 'email') {
    try {
      deliveryStatus = await sendEmail({
        to: target,
        subject: 'Cozykin Stays – Your 6-Digit Verification OTP',
        text: `Your Cozykin Stays OTP is ${otp}. It is valid for ${OTP_EXPIRY_MINUTES} minutes. Never share this code.`,
      });
    } catch {
      deliveryStatus = { delivered: false, reason: 'Email delivery is unavailable.' };
    }
  } else {
    deliveryStatus = { delivered: false, reason: 'SMS delivery is unavailable.' };
    if (useVerify) deliveryStatus.delivered = true;
    else if (process.env.SMS_PROVIDER === 'twilio') {
      try {
        deliveryStatus.delivered = await sendTwilioOtp('+91' + normalizedTarget, otp);
      } catch {
        /* Invalidated below without leaking credentials. */
      }
    } else if (
      (!process.env.SMS_PROVIDER || process.env.SMS_PROVIDER === 'relay') &&
      process.env.SMS_ENDPOINT?.startsWith('https://') &&
      process.env.SMS_TOKEN
    ) {
      try {
        const response = await fetch(process.env.SMS_ENDPOINT, {
          method: 'POST',
          signal: AbortSignal.timeout(10000),
          headers: {
            Authorization: 'Bearer ' + process.env.SMS_TOKEN,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ to: '+91' + normalizedTarget, otp, purpose }),
        });
        deliveryStatus.delivered = response.ok && (await response.json()).delivered === true;
      } catch {
        /* Report delivery failure without exposing provider or OTP details. */
      }
    }
  }

  if (!deliveryStatus.delivered) {
    await query(
      `UPDATE otp_verifications SET invalidated=1
      WHERE target_identifier=:1 AND channel=:2 AND purpose=:3 AND otp_hash=:4`,
      [normalizedTarget, channel, purpose, otpHash]
    );
  }
  return { deliveryStatus, expiresInSeconds: OTP_EXPIRY_MINUTES * 60 };
}

export async function sendEmailOtp(req, res) {
  const { target, purpose } = req.validatedBody;
  const users = await query(
    'SELECT id FROM users WHERE normalized_email = :1 FETCH FIRST 1 ROWS ONLY',
    [normalizeEmail(target)]
  );
  const result = await createAndSendOtp({
    channel: 'email',
    target,
    purpose,
    userId: users[0]?.id || null,
  });

  return sendSuccess(res, 200, 'Email OTP generated.', {
    emailMasked: maskEmail(target),
    expiresInSeconds: result.expiresInSeconds,
    delivered: result.deliveryStatus.delivered,
    providerNotice: result.deliveryStatus.delivered ? undefined : result.deliveryStatus.reason,
  });
}

export async function sendMobileOtp(req, res) {
  const { target, purpose } = req.validatedBody;
  const users = await query(
    'SELECT id FROM users WHERE normalized_mobile = :1 FETCH FIRST 1 ROWS ONLY',
    [normalizeIndianMobile(target)]
  );
  const result = await createAndSendOtp({
    channel: 'mobile',
    target,
    purpose,
    userId: users[0]?.id || null,
  });

  return sendSuccess(res, 200, 'Mobile OTP generated.', {
    mobileMasked: maskMobile(target),
    expiresInSeconds: result.expiresInSeconds,
    delivered: result.deliveryStatus.delivered,
    providerNotice: result.deliveryStatus.delivered ? undefined : result.deliveryStatus.reason,
  });
}

export async function verifyChannelOtp({ channel, target, otp, purpose }) {
  const normalizedTarget =
    channel === 'email' ? normalizeEmail(target) : normalizeIndianMobile(target);
  const rows = await query(
    `SELECT * FROM otp_verifications
     WHERE target_identifier = :1 AND channel = :2 AND purpose = :3 AND invalidated = 0
     ORDER BY id DESC FETCH FIRST 1 ROWS ONLY`,
    [normalizedTarget, channel, purpose]
  );

  if (rows.length === 0) {
    throw new AppError(400, 'No active OTP found. Please request a new OTP.');
  }

  const record = rows[0];
  if (record.verified_at) {
    throw new AppError(400, 'OTP has already been used.');
  }
  if (new Date(record.expires_at) < new Date()) {
    await query('UPDATE otp_verifications SET invalidated = 1 WHERE id = :1', [record.id]);
    throw new AppError(400, 'OTP has expired. Please request a new OTP.');
  }
  if (record.attempts_used >= MAX_OTP_ATTEMPTS) {
    await query('UPDATE otp_verifications SET invalidated = 1 WHERE id = :1', [record.id]);
    throw new AppError(
      429,
      'Maximum OTP verification attempts exceeded. Please request a new OTP.'
    );
  }

  let valid = sha256(otp) === record.otp_hash;
  if (channel === 'mobile' && record.otp_hash.startsWith('VE')) {
    try {
      valid = await checkVerification(record.otp_hash, '+91' + normalizedTarget, otp);
    } catch (error) {
      throw mobileVerificationError(error);
    }
  }
  if (!valid) {
    await query('UPDATE otp_verifications SET attempts_used = attempts_used + 1 WHERE id = :1', [
      record.id,
    ]);
    throw new AppError(400, 'Invalid OTP. Please enter the correct OTP.');
  }

  const consumed = await executeWrite(
    `UPDATE otp_verifications SET verified_at=CURRENT_TIMESTAMP, invalidated=1
    WHERE id=:1 AND invalidated=0 AND verified_at IS NULL AND expires_at>CURRENT_TIMESTAMP AND attempts_used<:2`,
    [record.id, MAX_OTP_ATTEMPTS]
  );
  if (!consumed) throw new AppError(400, 'This verification code is no longer valid.');

  if (purpose === 'registration') {
    if (channel === 'email') {
      await query('UPDATE users SET email_verified = 1 WHERE normalized_email = :1', [
        normalizedTarget,
      ]);
    } else {
      await query('UPDATE users SET mobile_verified = 1 WHERE normalized_mobile = :1', [
        normalizedTarget,
      ]);
    }
  }

  return record;
}

export async function verifyEmailOtp(req, res) {
  const { target, otp, purpose } = req.validatedBody;
  await verifyChannelOtp({ channel: 'email', target, otp, purpose });
  return sendSuccess(res, 200, 'Email verified successfully!');
}

export async function verifyMobileOtp(req, res) {
  const { target, otp, purpose } = req.validatedBody;
  await verifyChannelOtp({ channel: 'mobile', target, otp, purpose });
  return sendSuccess(res, 200, 'Mobile number verified successfully!');
}

export async function completeRegistration(req, res) {
  const { email } = req.body;
  if (!email) throw new AppError(400, 'Email is required.');
  const normEmail = normalizeEmail(email);
  const users = await query(
    'SELECT id, full_name, email, email_verified, mobile_verified, account_status FROM users WHERE normalized_email = :1 FETCH FIRST 1 ROWS ONLY',
    [normEmail]
  );
  if (users.length === 0) throw new AppError(404, 'Registration record not found.');

  const u = users[0];
  if (u.account_status !== 'PendingVerification')
    throw new AppError(409, 'Registration is not pending.');
  if (!u.email_verified || !u.mobile_verified) {
    throw new AppError(400, 'Both email and mobile OTP verifications must be completed.');
  }

  await query(
    "UPDATE users SET account_status = 'Active' WHERE id = :1 AND account_status='PendingVerification'",
    [u.id]
  );
  await createNotification({
    userId: u.id,
    targetRole: 'user',
    category: 'Account',
    title: 'Registration Completed',
    message: `Welcome to Cozykin Stays, ${u.full_name}! Please complete Identity & Face Verification to unlock all features.`,
    actionTab: 'verification',
    emailTo: isEmailConfigured() ? u.email : null,
  });

  return sendSuccess(res, 200, 'Account activated successfully. You can now log in.');
}

export async function login(req, res) {
  const { identifier, password, rememberMe, deviceName, browser } = req.validatedBody;
  const normEmail = normalizeEmail(identifier);
  const normMobile = normalizeIndianMobile(identifier);

  const users = await query(
    `SELECT u.*, r.name AS role
     FROM users u
     JOIN roles r ON u.role_id = r.id
     WHERE u.normalized_email = :1 OR u.normalized_mobile = :2 FETCH FIRST 1 ROWS ONLY`,
    [normEmail, normMobile]
  );

  if (users.length === 0) {
    throw new AppError(401, 'Invalid email/mobile number or password.');
  }

  const user = users[0];
  if (user.lockout_until && new Date(user.lockout_until) > new Date()) {
    const mins = Math.ceil((new Date(user.lockout_until) - new Date()) / 60000);
    throw new AppError(
      429,
      `Too many failed login attempts. Account locked for ${mins} minute(s).`
    );
  }

  const passwordValid = await verifyPassword(password, user.password_hash);
  if (!passwordValid) {
    const nextAttempts = (user.failed_login_attempts || 0) + 1;
    if (nextAttempts >= MAX_FAILED_LOGINS) {
      await query(
        "UPDATE users SET failed_login_attempts = :1, lockout_until = CURRENT_TIMESTAMP + NUMTODSINTERVAL(:2, 'MINUTE') WHERE id = :3",
        [nextAttempts, LOCKOUT_MINUTES, user.id]
      );
    } else {
      await query(
        'UPDATE users SET failed_login_attempts = :1, lockout_until = NULL WHERE id = :2',
        [nextAttempts, user.id]
      );
    }
    throw new AppError(401, 'Invalid email/mobile number or password.');
  }

  if (user.account_status === 'PendingVerification') {
    throw new AppError(403, 'Please complete Email & Mobile OTP verification before logging in.');
  }
  if (['Suspended', 'Blocked', 'Deleted'].includes(user.account_status)) {
    throw new AppError(
      403,
      `Account is ${user.account_status}: ${user.block_reason || 'Contact support or submit an appeal.'}`
    );
  }

  const sessionId = `SES-${uuidv4().slice(0, 12).toUpperCase()}`;
  const { accessToken, refreshToken } = issueTokens(user, sessionId, rememberMe);

  await withTransaction(async (conn) => {
    const [, updated] = await conn.execute(
      'UPDATE users SET failed_login_attempts = 0, lockout_until = NULL WHERE id = :1 AND password_hash = :2 AND account_status = :3',
      [user.id, user.password_hash, user.account_status]
    );
    if (!updated) throw new AppError(401, 'Account changed. Please sign in again.');
    await conn.execute(
      `INSERT INTO user_sessions (id, user_id, refresh_token_hash, device_name, browser, ip_address, expires_at)
       VALUES (:1, :2, :3, :4, :5, :6, CURRENT_TIMESTAMP + NUMTODSINTERVAL(:7, 'SECOND'))`,
      [
        sessionId,
        user.id,
        sha256(refreshToken),
        deviceName,
        browser,
        req.ip,
        jwt.decode(refreshToken).exp - Math.floor(Date.now() / 1000),
      ]
    );
  });

  setAuthCookies(res, accessToken, refreshToken, rememberMe);

  return sendSuccess(res, 200, 'Login successful.', {
    user: {
      id: user.id,
      name: user.full_name,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      verificationStatus: user.verification_status,
      accountStatus: user.account_status,
    },
    accessToken,
  });
}

export async function refreshSession(req, res) {
  const token = req.cookies?.cozykin_refresh_token || req.body?.refreshToken;
  if (!token) throw new AppError(401, 'Refresh token required.');

  let decoded;
  try {
    decoded = jwt.verify(token, env.jwt.refreshSecret);
  } catch {
    throw new AppError(401, 'Invalid or expired refresh token.');
  }

  const sessions = await query(
    `SELECT s.*, u.full_name, u.email, u.mobile, u.verification_status, u.account_status, r.name AS role
     FROM user_sessions s
     JOIN users u ON s.user_id = u.id
     JOIN roles r ON u.role_id = r.id
     WHERE s.id = :1 AND s.is_active = 1 AND s.refresh_token_hash = :2 FETCH FIRST 1 ROWS ONLY`,
    [decoded.sessionId, sha256(token)]
  );

  if (sessions.length === 0 || new Date(sessions[0].expires_at) < new Date()) {
    throw new AppError(401, 'Session expired or revoked.');
  }

  const row = sessions[0];
  if (row.account_status !== 'Active') throw new AppError(403, 'Account unavailable.');
  const rememberMe = decoded.rememberMe === true;
  const { accessToken, refreshToken } = issueTokens(
    { id: row.user_id, role: row.role },
    row.id,
    rememberMe
  );
  const rotated = await executeWrite(
    'UPDATE user_sessions SET refresh_token_hash=:1, last_active_at=CURRENT_TIMESTAMP WHERE id=:2 AND is_active=1 AND refresh_token_hash=:3',
    [sha256(refreshToken), row.id, sha256(token)]
  );
  if (!rotated) throw new AppError(401, 'Session expired or revoked.');
  setAuthCookies(res, accessToken, refreshToken, rememberMe);

  return sendSuccess(res, 200, 'Session refreshed.', { accessToken });
}

export async function logout(req, res) {
  if (req.user?.sessionId) {
    await query(
      'UPDATE user_sessions SET is_active = 0, revoked_at = CURRENT_TIMESTAMP WHERE id = :1',
      [req.user.sessionId]
    );
  }
  disconnectSessions(req.user.id, { only: req.user.sessionId });
  res.clearCookie('cozykin_access_token');
  res.clearCookie('cozykin_refresh_token');
  return sendSuccess(res, 200, 'Logged out successfully.');
}

export async function forgotPassword(req, res) {
  const { identifier } = req.body;
  if (!identifier) throw new AppError(400, 'Email or mobile number is required.');
  const users = await query(
    'SELECT id, email FROM users WHERE normalized_email = :1 OR normalized_mobile = :2 FETCH FIRST 1 ROWS ONLY',
    [normalizeEmail(identifier), normalizeIndianMobile(identifier)]
  );
  if (users.length > 0) {
    await createAndSendOtp({
      channel: 'email',
      target: users[0].email,
      purpose: 'password_reset',
      userId: users[0].id,
    });
  }
  return sendSuccess(
    res,
    200,
    'If an account matches that identifier, a password reset OTP has been sent.'
  );
}

export async function resetPassword(req, res) {
  const { email, otp, newPassword } = req.body;
  if (!email || !otp || !newPassword || newPassword.length < 8) {
    throw new AppError(400, 'Valid email, 6-digit OTP, and password (min 8 chars) are required.');
  }
  validatePassword(newPassword);
  await verifyChannelOtp({ channel: 'email', target: email, otp, purpose: 'password_reset' });
  const hash = await hashPassword(newPassword);
  await query(
    'UPDATE users SET password_hash = :1, failed_login_attempts = 0, lockout_until = NULL WHERE normalized_email = :2',
    [hash, normalizeEmail(email)]
  );
  await query(
    'UPDATE user_sessions SET is_active=0, revoked_at=CURRENT_TIMESTAMP WHERE user_id=(SELECT id FROM users WHERE normalized_email=:1)',
    [normalizeEmail(email)]
  );
  const [resetUser] = await query('SELECT id FROM users WHERE normalized_email=:1', [
    normalizeEmail(email),
  ]);
  if (resetUser) disconnectSessions(resetUser.id);
  return sendSuccess(res, 200, 'Password reset successfully. Please log in.');
}

export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword || newPassword.length < 8) {
    throw new AppError(400, 'Current password and new password (min 8 chars) are required.');
  }
  const rows = await query(
    'SELECT password_hash FROM users WHERE id = :1 FETCH FIRST 1 ROWS ONLY',
    [req.user.id]
  );
  const valid = await verifyPassword(currentPassword, rows[0]?.password_hash);
  if (!valid) throw new AppError(401, 'Current password is incorrect.');

  const hash = await hashPassword(newPassword);
  await withTransaction(async (conn) => {
    const [, changed] = await conn.execute(
      'UPDATE users SET password_hash=:1 WHERE id=:2 AND password_hash=:3',
      [hash, req.user.id, rows[0].password_hash]
    );
    if (!changed) throw new AppError(409, 'Password already changed. Please sign in again.');
    await conn.execute(
      'UPDATE user_sessions SET is_active=0, revoked_at=CURRENT_TIMESTAMP WHERE user_id=:1 AND is_active=1 AND id<>:2',
      [req.user.id, req.user.sessionId || 'no-current-session']
    );
  });
  disconnectSessions(req.user.id, { except: req.user.sessionId });
  return sendSuccess(res, 200, 'Password updated successfully.');
}

export async function listSessions(req, res) {
  const sessions = await query(
    `SELECT id, device_name, browser, ip_address, is_active, last_active_at, created_at
     FROM user_sessions WHERE user_id = :1 ORDER BY created_at DESC FETCH FIRST 30 ROWS ONLY`,
    [req.user.id]
  );
  return sendSuccess(res, 200, 'Device sessions retrieved.', {
    currentSessionId: req.user.sessionId,
    sessions,
  });
}

export async function revokeSession(req, res) {
  const { sessionId } = req.params;
  await query(
    'UPDATE user_sessions SET is_active = 0, revoked_at = CURRENT_TIMESTAMP WHERE id = :1 AND user_id = :2',
    [sessionId, req.user.id]
  );
  disconnectSessions(req.user.id, { only: sessionId });
  return sendSuccess(res, 200, 'Device session revoked.');
}

export async function revokeOtherSessions(req, res) {
  if (!req.user.sessionId) throw new AppError(401, 'Session required.');
  await query(
    'UPDATE user_sessions SET is_active=0, revoked_at=CURRENT_TIMESTAMP WHERE user_id=:1 AND id<>:2',
    [req.user.id, req.user.sessionId]
  );
  disconnectSessions(req.user.id, { except: req.user.sessionId });
  return sendSuccess(res, 200, 'Other sessions closed.');
}
