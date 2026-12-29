// OTP Verification Service for Cozykin Stays
// Integrates with backend OTP APIs when VITE_API_URL is configured.
// Falls back to a clearly labeled Development Testing Mode when no backend/provider is configured.

import { API_BASE_URL } from './apiClient';
const PENDING_REG_KEY = 'cozykin_pending_registration';
const OTP_STATE_KEY = 'cozykin_otp_challenge_state';
const COMPLETED_REG_KEY = 'cozykin_completed_registration';

export const OTP_EXPIRY_SECONDS = 300; // 5 minutes
export const RESEND_COOLDOWN_SECONDS = 30; // 30 seconds
export const MAX_OTP_ATTEMPTS = 5;

export function isBackendConfigured() {
  return Boolean(API_BASE_URL);
}

export function maskEmail(email) {
  if (!email || !email.includes('@')) return '';
  const [local, domain] = email.split('@');
  if (local.length <= 3) {
    return `${local[0] || ''}***@${domain}`;
  }
  return `${local.slice(0, 3)}${'*'.repeat(Math.min(4, local.length - 2))}@${domain}`;
}

export function maskMobile(mobile) {
  const digits = String(mobile || '').replace(/\D/g, '');
  if (digits.length < 4) return '******';
  return `${'*'.repeat(Math.max(6, digits.length - 4))}${digits.slice(-4)}`;
}

export function savePendingRegistration(registrationData) {
  // Store only non-sensitive pending registration details (never store plain-text password)
  const payload = {
    fullName: registrationData.fullName.trim(),
    dob: registrationData.dob,
    email: registrationData.email.trim(),
    mobile: registrationData.mobile.trim(),
    userCategory: registrationData.userCategory,
    occupationDetails: registrationData.occupationDetails.trim(),
    gender: registrationData.gender,
    termsAccepted: Boolean(registrationData.termsAccepted),
    privacyAccepted: Boolean(registrationData.privacyAccepted),
    createdAt: Date.now(),
  };
  sessionStorage.setItem(PENDING_REG_KEY, JSON.stringify(payload));
  sessionStorage.removeItem(OTP_STATE_KEY);
  sessionStorage.removeItem(COMPLETED_REG_KEY);
  return payload;
}

export function getPendingRegistration() {
  try {
    const raw = sessionStorage.getItem(PENDING_REG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.email || !parsed?.mobile) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getCompletedRegistration() {
  try {
    const raw = sessionStorage.getItem(COMPLETED_REG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.emailVerified || !parsed?.mobileVerified) return null;
    return parsed;
  } catch {
    return null;
  }
}

function createInitialChannelState() {
  return {
    sent: false,
    otpHash: null,
    expiresAt: null,
    cooldownUntil: null,
    attemptsUsed: 0,
    locked: false,
    verified: false,
    devPreviewCode: null,
  };
}

export function getStoredOtpState() {
  try {
    const raw = sessionStorage.getItem(OTP_STATE_KEY);
    if (!raw) {
      return {
        email: createInitialChannelState(),
        mobile: createInitialChannelState(),
      };
    }
    const parsed = JSON.parse(raw);
    return {
      email: { ...createInitialChannelState(), ...(parsed.email || {}) },
      mobile: { ...createInitialChannelState(), ...(parsed.mobile || {}) },
    };
  } catch {
    return {
      email: createInitialChannelState(),
      mobile: createInitialChannelState(),
    };
  }
}

function saveOtpState(state) {
  sessionStorage.setItem(OTP_STATE_KEY, JSON.stringify(state));
}

async function hashOtp(otp) {
  const encoder = new TextEncoder();
  const data = encoder.encode(String(otp));
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSecureSixDigitOtp() {
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  return String(100000 + (array[0] % 900000));
}

// Asks Twilio to call the number. The owner answers and types the returned code on the keypad.
export async function approveMobileByCall(mobile) {
  const response = await fetch(`${API_BASE_URL}/api/auth/approve-mobile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ target: mobile }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'The approval call could not be started.');
  return data.data;
}

export async function sendOtp(channel, targetValue) {
  const endpoint = channel === 'email' ? '/api/auth/send-email-otp' : '/api/auth/send-mobile-otp';

  if (API_BASE_URL) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: targetValue }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.message || `Failed to send ${channel} OTP.`);
      error.approveByCall = data.details?.approveByCall === true;
      throw error;
    }

    if (data.data?.delivered === false)
      throw new Error(data.data.providerNotice || 'Delivery failed.');
    const current = getStoredOtpState();
    const now = Date.now();
    current[channel] = {
      ...createInitialChannelState(),
      sent: true,
      expiresAt: now + (data.data?.expiresInSeconds ?? OTP_EXPIRY_SECONDS) * 1000,
      cooldownUntil: now + RESEND_COOLDOWN_SECONDS * 1000,
    };
    saveOtpState(current);
    return {
      state: current[channel],
      message: data.message || `A 6-digit OTP has been sent to your ${channel}.`,
    };
  }

  // Development Testing Mode (no email/SMS gateway configured)
  const current = getStoredOtpState();
  const channelState = current[channel];
  const now = Date.now();

  if (channelState.cooldownUntil && now < channelState.cooldownUntil) {
    const waitSec = Math.ceil((channelState.cooldownUntil - now) / 1000);
    throw new Error(`Please wait ${waitSec}s before requesting another OTP.`);
  }

  const otp = generateSecureSixDigitOtp();
  const otpHash = await hashOtp(otp);

  current[channel] = {
    sent: true,
    otpHash,
    expiresAt: now + OTP_EXPIRY_SECONDS * 1000,
    cooldownUntil: now + RESEND_COOLDOWN_SECONDS * 1000,
    attemptsUsed: 0,
    locked: false,
    verified: false,
    devPreviewCode: otp,
  };
  saveOtpState(current);

  return {
    state: current[channel],
    message: `Development test OTP generated for ${channel} (no live email/SMS provider configured).`,
  };
}

export async function verifyOtp(channel, targetValue, enteredOtp) {
  const endpoint =
    channel === 'email' ? '/api/auth/verify-email-otp' : '/api/auth/verify-mobile-otp';

  if (API_BASE_URL) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: targetValue, otp: enteredOtp }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || 'Invalid OTP. Please enter the correct OTP.');
    }

    const current = getStoredOtpState();
    current[channel] = {
      ...current[channel],
      verified: true,
      locked: false,
    };
    saveOtpState(current);
    return {
      verified: true,
      state: current[channel],
      message:
        channel === 'email'
          ? 'Email verified successfully!'
          : 'Mobile number verified successfully!',
    };
  }

  // Development Testing Mode validation
  const current = getStoredOtpState();
  const channelState = current[channel];
  const now = Date.now();

  if (!channelState.sent || !channelState.otpHash) {
    throw new Error('Please request an OTP first.');
  }

  if (channelState.verified) {
    return {
      verified: true,
      state: channelState,
      message:
        channel === 'email'
          ? 'Email verified successfully!'
          : 'Mobile number verified successfully!',
    };
  }

  if (channelState.locked || channelState.attemptsUsed >= MAX_OTP_ATTEMPTS) {
    channelState.locked = true;
    saveOtpState(current);
    throw new Error('Maximum OTP attempts reached. Please request a new OTP.');
  }

  if (!channelState.expiresAt || now > channelState.expiresAt) {
    throw new Error('OTP has expired. Please request a new OTP.');
  }

  const enteredHash = await hashOtp(enteredOtp);
  if (enteredHash !== channelState.otpHash) {
    const nextAttempts = channelState.attemptsUsed + 1;
    const isNowLocked = nextAttempts >= MAX_OTP_ATTEMPTS;
    current[channel] = {
      ...channelState,
      attemptsUsed: nextAttempts,
      locked: isNowLocked,
    };
    saveOtpState(current);

    if (isNowLocked) {
      throw new Error('Maximum OTP attempts reached. Please request a new OTP.');
    }
    const remaining = MAX_OTP_ATTEMPTS - nextAttempts;
    throw new Error(
      `Invalid OTP. Please enter the correct OTP. ${remaining} ${
        remaining === 1 ? 'attempt' : 'attempts'
      } remaining.`
    );
  }

  current[channel] = {
    ...channelState,
    verified: true,
    locked: false,
    devPreviewCode: null,
  };
  saveOtpState(current);

  return {
    verified: true,
    state: current[channel],
    message:
      channel === 'email' ? 'Email verified successfully!' : 'Mobile number verified successfully!',
  };
}

export async function completeRegistration() {
  const pending = getPendingRegistration();
  const otpState = getStoredOtpState();

  if (!pending) {
    throw new Error('No pending registration found. Please register first.');
  }

  if (!otpState.email.verified || !otpState.mobile.verified) {
    throw new Error('Both email and mobile verifications must be completed first.');
  }

  if (API_BASE_URL) {
    const response = await fetch(`${API_BASE_URL}/api/auth/complete-registration`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: pending.email,
        mobile: pending.mobile,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || 'Unable to complete registration.');
    }
  }

  const completed = {
    fullName: pending.fullName,
    email: pending.email,
    mobile: pending.mobile,
    emailVerified: true,
    mobileVerified: true,
    completedAt: new Date().toISOString(),
  };

  sessionStorage.setItem(COMPLETED_REG_KEY, JSON.stringify(completed));
  sessionStorage.removeItem(PENDING_REG_KEY);
  sessionStorage.removeItem(OTP_STATE_KEY);

  return completed;
}
