/**
 * Cozykin Stays — Privacy, Anti-Fake Security & Data Protection Service (Part 5)
 * Implements login protection, rate limiting, temporary lockouts, suspicious login detection,
 * device session management, duplicate user/identity detection, account blocking & appeals,
 * DPDP Act 2023 / Rules 2025 consent & data deletion workflows, and private media validation.
 * Works seamlessly in frontend localStorage mode and provides clean VITE_API_URL hooks.
 */

import { dispatchNotification } from './notificationService';
import { appendAuditLog, getManagedUsers, updateManagedUser } from './adminControlService';

const API_BASE_URL = import.meta.env?.VITE_API_URL || '';

const KEYS = {
  LOGIN_ATTEMPTS: 'cozykin_sec_login_attempts',
  DEVICE_SESSIONS: 'cozykin_sec_device_sessions',
  SECURITY_INCIDENTS: 'cozykin_sec_incidents',
  DUPLICATE_ALERTS: 'cozykin_sec_duplicate_alerts',
  IDENTITY_HASHES: 'cozykin_sec_identity_hashes',
  APPEALS: 'cozykin_sec_appeals',
  CONSENTS: 'cozykin_sec_consents',
  DATA_REQUESTS: 'cozykin_sec_data_requests',
  DPDP_CONFIG: 'cozykin_sec_dpdp_config',
  OTP_FAILURES: 'cozykin_sec_otp_failures',
  CURRENT_DEVICE_ID: 'cozykin_sec_current_device_id',
};

export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
export const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

function safeRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

/* -------------------------------------------------------------------------- */
/* Normalization & Duplicate Detection                                        */
/* -------------------------------------------------------------------------- */

export function normalizeEmail(email) {
  if (!email || typeof email !== 'string') return '';
  const trimmed = email.trim().toLowerCase();
  const [local, domain] = trimmed.split('@');
  if (!local || !domain) return trimmed;
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    const plusIdx = local.indexOf('+');
    const base = (plusIdx >= 0 ? local.slice(0, plusIdx) : local).replace(/\./g, '');
    return `${base}@gmail.com`;
  }
  return `${local}@${domain}`;
}

export function normalizeIndianMobile(mobile) {
  if (!mobile || typeof mobile !== 'string') return '';
  const digits = mobile.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits.slice(-10);
}

export function checkDuplicateUser({ email, mobile, excludeUserId = null }) {
  const normEmail = normalizeEmail(email);
  const normMobile = normalizeIndianMobile(mobile);
  const users = getManagedUsers();

  let duplicateEmail = false;
  let duplicateMobile = false;

  for (const u of users) {
    if (excludeUserId && u.id === excludeUserId) continue;
    if (normEmail && normalizeEmail(u.email) === normEmail) {
      duplicateEmail = true;
    }
    if (
      normMobile &&
      normMobile.length === 10 &&
      normalizeIndianMobile(u.mobile || u.phone) === normMobile
    ) {
      duplicateMobile = true;
    }
  }

  // Also check pending registration if present
  try {
    const pendingRaw = localStorage.getItem('cozykin_pending_registration');
    if (pendingRaw) {
      const p = JSON.parse(pendingRaw);
      if (!excludeUserId || p.id !== excludeUserId) {
        if (normEmail && normalizeEmail(p.email) === normEmail) duplicateEmail = true;
        if (
          normMobile &&
          normMobile.length === 10 &&
          normalizeIndianMobile(p.mobile) === normMobile
        )
          duplicateMobile = true;
      }
    }
  } catch {
    // ignore
  }

  if (duplicateEmail || duplicateMobile) {
    const alerts = safeRead(KEYS.DUPLICATE_ALERTS, []);
    alerts.unshift({
      id: `DUP-${Date.now()}`,
      type:
        duplicateEmail && duplicateMobile
          ? 'Email & Mobile'
          : duplicateEmail
            ? 'Email Address'
            : 'Mobile Number',
      maskedIdentifier: duplicateEmail ? maskEmailForLog(email) : maskMobileForLog(mobile),
      detectedAt: new Date().toISOString(),
      status: 'Blocked at Registration',
    });
    safeWrite(KEYS.DUPLICATE_ALERTS, alerts.slice(0, 100));
  }

  return {
    hasDuplicate: duplicateEmail || duplicateMobile,
    duplicateEmail,
    duplicateMobile,
    message:
      duplicateEmail && duplicateMobile
        ? 'An account with this email address and mobile number already exists.'
        : duplicateEmail
          ? 'An account with this email address is already registered.'
          : duplicateMobile
            ? 'An account with this mobile number is already registered.'
            : '',
  };
}

function maskEmailForLog(email) {
  if (!email || !email.includes('@')) return '***';
  const [l, d] = email.split('@');
  return `${l.slice(0, 2)}***@${d}`;
}

function maskMobileForLog(mobile) {
  const digits = normalizeIndianMobile(mobile);
  return digits.length >= 4 ? `******${digits.slice(-4)}` : '******';
}

export async function hashIdentityReference(docType, docNumber) {
  const raw = `${(docType || '').toUpperCase()}:${(docNumber || '').replace(/\s+/g, '').toUpperCase()}`;
  if (window?.crypto?.subtle) {
    const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `hash_${raw.length}_${raw.slice(-4)}`;
}

export async function checkAndRegisterIdentityDuplicate({ userId, docType, docNumber }) {
  if (!docType || !docNumber) return { isDuplicate: false };
  const refHash = await hashIdentityReference(docType, docNumber);
  const records = safeRead(KEYS.IDENTITY_HASHES, []);
  const existing = records.find((r) => r.refHash === refHash && r.userId !== userId);
  if (existing) {
    const alerts = safeRead(KEYS.DUPLICATE_ALERTS, []);
    alerts.unshift({
      id: `DUP-ID-${Date.now()}`,
      type: 'Identity Document',
      maskedIdentifier: `${docType} (hashed ref ${refHash.slice(0, 8)}...)`,
      userId,
      detectedAt: new Date().toISOString(),
      status: 'Flagged for Review',
    });
    safeWrite(KEYS.DUPLICATE_ALERTS, alerts.slice(0, 100));
    recordSecurityIncident({
      userId,
      riskLevel: 'High Risk',
      category: 'Duplicate Identity Document',
      description: `Duplicate ${docType} submission attempted by user ${userId}.`,
    });
    return {
      isDuplicate: true,
      message:
        'This identity document is already linked to another Cozykin Stays account. Please contact support or submit an appeal.',
    };
  }
  const filtered = records.filter((r) => r.userId !== userId);
  filtered.push({ userId, docType, refHash, registeredAt: new Date().toISOString() });
  safeWrite(KEYS.IDENTITY_HASHES, filtered);
  return { isDuplicate: false };
}

/* -------------------------------------------------------------------------- */
/* Login Rate Limiting, Lockout & Suspicious Login Detection                  */
/* -------------------------------------------------------------------------- */

export function getLoginProtectionState(identifier) {
  const key = (identifier || '').trim().toLowerCase();
  if (!key)
    return { locked: false, attempts: 0, remainingAttempts: MAX_LOGIN_ATTEMPTS, unlockAt: null };
  const map = safeRead(KEYS.LOGIN_ATTEMPTS, {});
  const entry = map[key];
  if (!entry)
    return { locked: false, attempts: 0, remainingAttempts: MAX_LOGIN_ATTEMPTS, unlockAt: null };

  const now = Date.now();
  if (entry.lockUntil && now < entry.lockUntil) {
    return {
      locked: true,
      attempts: entry.count,
      remainingAttempts: 0,
      unlockAt: entry.lockUntil,
      remainingMinutes: Math.ceil((entry.lockUntil - now) / 60000),
    };
  }

  // Expired window or lockout
  if (
    entry.lastAttempt &&
    now - entry.lastAttempt > RATE_LIMIT_WINDOW_MS &&
    (!entry.lockUntil || now >= entry.lockUntil)
  ) {
    return { locked: false, attempts: 0, remainingAttempts: MAX_LOGIN_ATTEMPTS, unlockAt: null };
  }

  return {
    locked: false,
    attempts: entry.count || 0,
    remainingAttempts: Math.max(0, MAX_LOGIN_ATTEMPTS - (entry.count || 0)),
    unlockAt: null,
  };
}

export function recordFailedLoginAttempt(identifier, reason = 'Invalid credentials') {
  const key = (identifier || '').trim().toLowerCase();
  if (!key) return getLoginProtectionState(identifier);
  const map = safeRead(KEYS.LOGIN_ATTEMPTS, {});
  const now = Date.now();
  const prev =
    map[key] && now - map[key].lastAttempt <= RATE_LIMIT_WINDOW_MS
      ? map[key]
      : { count: 0, history: [] };

  const count = (prev.count || 0) + 1;
  const lockUntil = count >= MAX_LOGIN_ATTEMPTS ? now + LOCKOUT_DURATION_MS : null;
  const history = [
    ...(prev.history || []).slice(-19),
    { at: new Date(now).toISOString(), reason, device: getClientDeviceMeta().deviceName },
  ];

  map[key] = { count, lastAttempt: now, lockUntil, history };
  safeWrite(KEYS.LOGIN_ATTEMPTS, map);

  const riskLevel =
    count >= MAX_LOGIN_ATTEMPTS ? 'High Risk' : count >= 3 ? 'Medium Risk' : 'Low Risk';
  recordSecurityIncident({
    identifier: key.includes('@') ? maskEmailForLog(key) : maskMobileForLog(key),
    riskLevel,
    category: lockUntil ? 'Temporary Account Lockout' : 'Failed Login Attempt',
    description: `${reason} (Attempt ${count}/${MAX_LOGIN_ATTEMPTS}) from ${getClientDeviceMeta().browser}`,
  });

  if (lockUntil) {
    dispatchNotification({
      type: 'SECURITY_ALERT',
      targetRole: 'admin',
      variables: {
        title: 'Account Temporarily Locked (Brute-Force Protection)',
        message: `Multiple failed login attempts locked ${key.includes('@') ? maskEmailForLog(key) : maskMobileForLog(key)} for 15 minutes.`,
      },
      actionTab: 'security-management',
    });
  }

  return getLoginProtectionState(identifier);
}

export function clearLoginAttempts(identifier) {
  const key = (identifier || '').trim().toLowerCase();
  if (!key) return;
  const map = safeRead(KEYS.LOGIN_ATTEMPTS, {});
  delete map[key];
  safeWrite(KEYS.LOGIN_ATTEMPTS, map);
}

export function getAllLoginAttemptReports() {
  const map = safeRead(KEYS.LOGIN_ATTEMPTS, {});
  return Object.entries(map).map(([identifier, entry]) => ({
    identifier: identifier.includes('@')
      ? maskEmailForLog(identifier)
      : maskMobileForLog(identifier),
    rawKey: identifier,
    count: entry.count || 0,
    lastAttempt: entry.lastAttempt ? new Date(entry.lastAttempt).toISOString() : null,
    locked: Boolean(entry.lockUntil && Date.now() < entry.lockUntil),
    lockUntil: entry.lockUntil ? new Date(entry.lockUntil).toISOString() : null,
    history: entry.history || [],
  }));
}

export function recordOtpFailure({ channel, identifier, reason }) {
  const list = safeRead(KEYS.OTP_FAILURES, []);
  list.unshift({
    id: `OTPF-${Date.now()}`,
    channel: channel || 'email',
    identifier: identifier
      ? identifier.includes('@')
        ? maskEmailForLog(identifier)
        : maskMobileForLog(identifier)
      : '***',
    reason: reason || 'Invalid OTP',
    at: new Date().toISOString(),
  });
  safeWrite(KEYS.OTP_FAILURES, list.slice(0, 100));
}

export function getOtpFailureReports() {
  return safeRead(KEYS.OTP_FAILURES, []);
}

/* -------------------------------------------------------------------------- */
/* Device & Session Management                                                */
/* -------------------------------------------------------------------------- */

export function getOrCreateCurrentDeviceId() {
  let id = localStorage.getItem(KEYS.CURRENT_DEVICE_ID);
  if (!id) {
    id = `DEV-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
    localStorage.setItem(KEYS.CURRENT_DEVICE_ID, id);
  }
  return id;
}

export function getClientDeviceMeta() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  let browser = 'Unknown Browser';
  if (ua.includes('Edg/')) browser = 'Microsoft Edge';
  else if (ua.includes('Chrome/')) browser = 'Google Chrome';
  else if (ua.includes('Firefox/')) browser = 'Mozilla Firefox';
  else if (ua.includes('Safari/') && !ua.includes('Chrome/')) browser = 'Apple Safari';

  let os = 'Desktop Device';
  if (ua.includes('Windows')) os = 'Windows PC';
  else if (ua.includes('Mac OS')) os = 'MacBook / macOS';
  else if (ua.includes('Android')) os = 'Android Phone';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS Device';
  else if (ua.includes('Linux')) os = 'Linux Workstation';

  return {
    deviceId: getOrCreateCurrentDeviceId(),
    deviceName: os,
    browser,
    locationHint: 'Local / Verified Network',
  };
}

export function registerDeviceSession(user) {
  if (!user?.id) return null;
  const meta = getClientDeviceMeta();
  const sessions = safeRead(KEYS.DEVICE_SESSIONS, []);
  const existingForUser = sessions.filter((s) => s.userId === user.id);
  const knownDevice = existingForUser.some((s) => s.deviceId === meta.deviceId);
  const now = new Date().toISOString();

  // Mark current device active (replace or add)
  const updated = sessions.filter((s) => !(s.userId === user.id && s.deviceId === meta.deviceId));
  const sessionRecord = {
    sessionId: `SES-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    deviceId: meta.deviceId,
    deviceName: meta.deviceName,
    browser: meta.browser,
    loginDate: now,
    lastActiveDate: now,
    status: 'Active',
  };
  updated.unshift(sessionRecord);
  safeWrite(KEYS.DEVICE_SESSIONS, updated.slice(0, 150));

  if (!knownDevice && existingForUser.length > 0) {
    recordSecurityIncident({
      userId: user.id,
      userName: user.name,
      riskLevel: 'Medium Risk',
      category: 'New Device Login',
      description: `New login from ${meta.deviceName} (${meta.browser})`,
    });
    dispatchNotification({
      type: 'SECURITY_ALERT',
      targetRole: 'user',
      targetUserId: user.id,
      variables: {
        title: 'New Device Login Detected',
        message: `Your account was accessed from ${meta.deviceName} (${meta.browser}). If this wasn't you, revoke the session in Settings.`,
      },
      actionTab: 'settings',
    });
  }

  return sessionRecord;
}

export function getUserDeviceSessions(userId) {
  const currentDeviceId = getOrCreateCurrentDeviceId();
  return safeRead(KEYS.DEVICE_SESSIONS, [])
    .filter((s) => !userId || s.userId === userId)
    .map((s) => ({
      ...s,
      isCurrentDevice: s.deviceId === currentDeviceId && s.status === 'Active',
    }));
}

export function getAllDeviceSessions() {
  const currentDeviceId = getOrCreateCurrentDeviceId();
  return safeRead(KEYS.DEVICE_SESSIONS, []).map((s) => ({
    ...s,
    isCurrentDevice: s.deviceId === currentDeviceId && s.status === 'Active',
  }));
}

export function revokeDeviceSession(sessionId) {
  const sessions = safeRead(KEYS.DEVICE_SESSIONS, []).map((s) =>
    s.sessionId === sessionId
      ? { ...s, status: 'Logged Out', lastActiveDate: new Date().toISOString() }
      : s
  );
  safeWrite(KEYS.DEVICE_SESSIONS, sessions);
  return sessions;
}

export function revokeOtherDeviceSessions(userId) {
  const currentDeviceId = getOrCreateCurrentDeviceId();
  const now = new Date().toISOString();
  const sessions = safeRead(KEYS.DEVICE_SESSIONS, []).map((s) =>
    s.userId === userId && s.deviceId !== currentDeviceId && s.status === 'Active'
      ? { ...s, status: 'Logged Out', lastActiveDate: now }
      : s
  );
  safeWrite(KEYS.DEVICE_SESSIONS, sessions);
  return sessions;
}

export function markCurrentDeviceLoggedOut(userId) {
  if (!userId) return;
  const currentDeviceId = getOrCreateCurrentDeviceId();
  const now = new Date().toISOString();
  const sessions = safeRead(KEYS.DEVICE_SESSIONS, []).map((s) =>
    s.userId === userId && s.deviceId === currentDeviceId && s.status === 'Active'
      ? { ...s, status: 'Logged Out', lastActiveDate: now }
      : s
  );
  safeWrite(KEYS.DEVICE_SESSIONS, sessions);
}

/* -------------------------------------------------------------------------- */
/* Security Incidents, Account Blocking & User Appeals                        */
/* -------------------------------------------------------------------------- */

export function recordSecurityIncident({
  userId = null,
  userName = '',
  identifier = '',
  riskLevel = 'Low Risk',
  category,
  description,
}) {
  const incidents = safeRead(KEYS.SECURITY_INCIDENTS, []);
  const item = {
    id: `INC-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    userId,
    userName,
    identifier,
    riskLevel,
    category: category || 'Security Event',
    description,
    status: 'Open',
    createdAt: new Date().toISOString(),
  };
  incidents.unshift(item);
  safeWrite(KEYS.SECURITY_INCIDENTS, incidents.slice(0, 200));
  return item;
}

export function getSecurityIncidents() {
  return safeRead(KEYS.SECURITY_INCIDENTS, []);
}

export function resolveSecurityIncident(incidentId, adminName = 'Admin') {
  const incidents = safeRead(KEYS.SECURITY_INCIDENTS, []).map((inc) =>
    inc.id === incidentId
      ? { ...inc, status: 'Resolved', resolvedBy: adminName, resolvedAt: new Date().toISOString() }
      : inc
  );
  safeWrite(KEYS.SECURITY_INCIDENTS, incidents);
  return incidents;
}

export function checkUserAccountAccessStatus(user) {
  if (!user) return { allowed: true, status: 'Active' };
  const managed = getManagedUsers().find(
    (u) =>
      u.id === user.id ||
      (u.email && user.email && normalizeEmail(u.email) === normalizeEmail(user.email))
  );
  if (!managed) return { allowed: true, status: 'Active' };
  const status = (managed.accountStatus || managed.status || 'Active').toLowerCase();
  if (status === 'blocked' || status === 'permanently blocked') {
    return {
      allowed: false,
      status: 'Blocked',
      reason:
        managed.blockReason ||
        'Your account has been blocked due to a security or policy violation. You may submit an appeal.',
    };
  }
  if (status === 'suspended' || status === 'temporarily suspended') {
    return {
      allowed: false,
      status: 'Suspended',
      reason:
        managed.blockReason ||
        'Your account is temporarily suspended pending security review. You may submit an appeal.',
    };
  }
  return { allowed: true, status: 'Active' };
}

export function setAccountSecurityStatus({ userId, status, reason, adminName = 'Admin' }) {
  updateManagedUser(userId, {
    accountStatus: status,
    status,
    blockReason: reason || '',
    statusUpdatedAt: new Date().toISOString(),
    statusUpdatedBy: adminName,
  });
  appendAuditLog({
    actor: adminName,
    action: `Account ${status}`,
    target: userId,
    details: reason || `Status updated to ${status}`,
  });
  recordSecurityIncident({
    userId,
    riskLevel:
      status === 'Blocked' ? 'High Risk' : status === 'Suspended' ? 'Medium Risk' : 'Low Risk',
    category: `Account ${status}`,
    description: reason || `Account status changed to ${status} by ${adminName}`,
  });
  dispatchNotification({
    type: 'SECURITY_ALERT',
    targetRole: 'user',
    targetUserId: userId,
    variables: {
      title: `Account Status Update: ${status}`,
      message:
        status === 'Active'
          ? 'Your Cozykin Stays account has been reactivated.'
          : `Your account has been ${status.toLowerCase()}. Reason: ${reason || 'Security review'}. You can submit an appeal from your dashboard or support.`,
    },
    actionTab: 'settings',
  });
}

export function getAppeals(userId = null) {
  const all = safeRead(KEYS.APPEALS, []);
  return userId ? all.filter((a) => a.userId === userId) : all;
}

export function submitAccountAppeal({ userId, userName, email, reason, details }) {
  const appeals = safeRead(KEYS.APPEALS, []);
  const item = {
    id: `APL-${Date.now()}`,
    userId,
    userName: userName || 'Registered User',
    email: email || '',
    reason,
    details,
    status: 'Pending Review',
    submittedAt: new Date().toISOString(),
  };
  appeals.unshift(item);
  safeWrite(KEYS.APPEALS, appeals);
  dispatchNotification({
    type: 'SECURITY_ALERT',
    targetRole: 'admin',
    variables: {
      title: 'New Account Appeal Submitted',
      message: `${item.userName} submitted an appeal (${item.id}).`,
    },
    actionTab: 'security-management',
  });
  return item;
}

export function reviewAccountAppeal({ appealId, decision, adminNotes, adminName = 'Admin' }) {
  const appeals = safeRead(KEYS.APPEALS, []);
  let targetAppeal = null;
  const updated = appeals.map((a) => {
    if (a.id === appealId) {
      targetAppeal = {
        ...a,
        status: decision, // 'Approved' | 'Rejected'
        adminNotes: adminNotes || '',
        reviewedBy: adminName,
        reviewedAt: new Date().toISOString(),
      };
      return targetAppeal;
    }
    return a;
  });
  safeWrite(KEYS.APPEALS, updated);

  if (targetAppeal) {
    if (decision === 'Approved') {
      setAccountSecurityStatus({
        userId: targetAppeal.userId,
        status: 'Active',
        reason: `Appeal ${appealId} approved: ${adminNotes || 'Verified genuine user'}`,
        adminName,
      });
    } else {
      dispatchNotification({
        type: 'SECURITY_ALERT',
        targetRole: 'user',
        targetUserId: targetAppeal.userId,
        variables: {
          title: 'Account Appeal Decision: Rejected',
          message: `Your appeal (${appealId}) was rejected. Note: ${adminNotes || 'Policy violation confirmed.'}`,
        },
        actionTab: 'settings',
      });
    }
  }
  return updated;
}

/* -------------------------------------------------------------------------- */
/* DPDP Act 2023 / Rules 2025 Privacy, Consent & Data Deletion                */
/* -------------------------------------------------------------------------- */

export const CONSENT_PURPOSES = [
  {
    id: 'core_platform',
    title: 'Account & Accommodation Core Processing',
    purpose: 'Account creation, booking management, roommate matching, and safety communication.',
    required: true,
    version: 'DPDP-v2025.1',
  },
  {
    id: 'identity_verification',
    title: 'Identity & Face Liveness Verification',
    purpose:
      'Preventing fake accounts and verifying tenant identity via authorized verification workflows.',
    required: true,
    version: 'DPDP-v2025.1',
  },
  {
    id: 'optional_recommendations',
    title: 'Personalized Roommate & Stay Recommendations',
    purpose: 'Optional enhanced preference insights and non-essential accommodation alerts.',
    required: false,
    version: 'DPDP-v2025.1',
  },
];

export function getUserConsentRecords(userId) {
  const all = safeRead(KEYS.CONSENTS, {});
  if (all[userId]) return all[userId];
  // Default: required consents granted on registration, optional consents strictly false (never pre-selected)
  return CONSENT_PURPOSES.map((p) => ({
    purposeId: p.id,
    title: p.title,
    purpose: p.purpose,
    required: p.required,
    version: p.version,
    granted: p.required,
    timestamp: new Date().toISOString(),
    withdrawnAt: null,
  }));
}

export function saveUserConsent({ userId, purposeId, granted }) {
  const all = safeRead(KEYS.CONSENTS, {});
  const current = getUserConsentRecords(userId);
  const now = new Date().toISOString();
  const updated = current.map((c) => {
    if (c.purposeId !== purposeId) return c;
    if (c.required && !granted) return c; // Required for active service; user can request account deletion instead
    return {
      ...c,
      granted,
      timestamp: granted ? now : c.timestamp,
      withdrawnAt: granted ? null : now,
    };
  });
  all[userId] = updated;
  safeWrite(KEYS.CONSENTS, all);
  return updated;
}

export function getDataRequests(userId = null) {
  const list = safeRead(KEYS.DATA_REQUESTS, []);
  return userId ? list.filter((r) => r.userId === userId) : list;
}

export function submitDataRequest({ userId, userName, type, details }) {
  // type: 'Data Access' | 'Data Correction' | 'Account & Data Deletion'
  const list = safeRead(KEYS.DATA_REQUESTS, []);
  const item = {
    id: `DPDP-${Date.now()}`,
    userId,
    userName: userName || 'User',
    type,
    details: details || '',
    status: type === 'Data Access' ? 'Ready for Download' : 'Pending Compliance Review',
    retentionNote:
      type === 'Account & Data Deletion'
        ? 'Personal profile & media will be anonymized/erased; statutory booking, payment & audit records are retained only as required by law.'
        : '',
    submittedAt: new Date().toISOString(),
  };
  list.unshift(item);
  safeWrite(KEYS.DATA_REQUESTS, list);
  dispatchNotification({
    type: 'SECURITY_ALERT',
    targetRole: 'admin',
    variables: {
      title: `DPDP ${type} Request`,
      message: `${item.userName} submitted a ${type} request (${item.id}).`,
    },
    actionTab: 'security-management',
  });
  return item;
}

export function getDpdpComplianceConfig() {
  return safeRead(KEYS.DPDP_CONFIG, {
    policyVersion: 'DPDP-v2025.1',
    dataRetentionDays: 365,
    financialAuditRetentionYears: 7,
    aadhaarMaskingEnabled: true,
    privateSignedMediaMode: true,
    maxLockoutAttempts: MAX_LOGIN_ATTEMPTS,
    lockoutMinutes: 15,
    otpExpiryMinutes: 5,
  });
}

export function updateDpdpComplianceConfig(patch, actor = 'Super Admin') {
  const next = {
    ...getDpdpComplianceConfig(),
    ...patch,
    updatedAt: new Date().toISOString(),
    updatedBy: actor,
  };
  safeWrite(KEYS.DPDP_CONFIG, next);
  appendAuditLog({
    actor,
    action: 'Updated DPDP & Security Configuration',
    target: 'System Security Policy',
    details: JSON.stringify(patch),
  });
  return next;
}

/* -------------------------------------------------------------------------- */
/* Private Image Storage & File Validation Helpers                            */
/* -------------------------------------------------------------------------- */

export function validatePrivateMediaUpload(
  file,
  { allowedTypes = ['image/jpeg', 'image/png', 'image/jpg'], maxSizeMb = 5 } = {}
) {
  if (!file) return { valid: false, error: 'No file selected.' };
  if (!allowedTypes.includes(file.type)) {
    return {
      valid: false,
      error: `Unsupported file type (${file.type || 'unknown'}). Allowed: JPG, JPEG, PNG.`,
    };
  }
  const maxBytes = maxSizeMb * 1024 * 1024;
  if (file.size > maxBytes) {
    return { valid: false, error: `File size exceeds ${maxSizeMb} MB limit.` };
  }
  return {
    valid: true,
    storagePolicy: 'Private Encrypted Bucket (Authenticated Signed Access Only — No Public URL)',
  };
}

export async function fetchSecuritySummaryFromApi() {
  if (!API_BASE_URL) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/security/overview`, { credentials: 'include' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}
