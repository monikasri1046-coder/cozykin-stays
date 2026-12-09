// Frontend authentication service for Cozykin Stays.
// Supports backend API integration (JWT via HTTP-only cookies) when VITE_API_URL is configured,
// and falls back to clearly separated development/testing demo accounts otherwise.

import {
  getLoginProtectionState,
  recordFailedLoginAttempt,
  clearLoginAttempts,
  registerDeviceSession,
  markCurrentDeviceLoggedOut,
  checkUserAccountAccessStatus,
} from './securityPrivacyService';

const SESSION_KEY = 'cozykin_auth_session';
const API_BASE_URL = import.meta.env.VITE_API_URL || '';

export const ROLE_ROUTES = {
  user: '/user-dashboard',
  admin: '/admin-dashboard',
  superadmin: '/super-admin-dashboard',
};

export function getDashboardPathByRole(role) {
  return ROLE_ROUTES[role] || '/login';
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function isValidIndianMobile(value) {
  return /^[6-9]\d{9}$/.test(value.trim());
}

export function validateIdentifier(value) {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Email Address or Mobile Number is required.';
  }
  if (isValidEmail(trimmed) || isValidIndianMobile(trimmed)) {
    return '';
  }
  return 'Enter a valid email address or 10-digit Indian mobile number.';
}

// Development/testing demo accounts (passwords are never stored in browser storage).
// In production, authentication and bcrypt password verification happen on the backend.
const DEMO_ACCOUNTS = [
  {
    id: 'usr-101',
    name: 'Aarav Sharma',
    email: 'user@cozykin.com',
    mobile: '9876543210',
    password: 'User@1234',
    role: 'user',
    category: 'Working Professional',
    city: 'Bengaluru',
  },
  {
    id: 'adm-201',
    name: 'Priya Nair',
    email: 'admin@cozykin.com',
    mobile: '9876543211',
    password: 'Admin@1234',
    role: 'admin',
    category: 'Platform Administrator',
    city: 'Bengaluru',
  },
  {
    id: 'sup-301',
    name: 'Vikram Mehta',
    email: 'superadmin@cozykin.com',
    mobile: '9876543212',
    password: 'Super@1234',
    role: 'superadmin',
    category: 'Super Administrator',
    city: 'Mumbai',
  },
];

function persistSession(user, rememberMe) {
  const payload = JSON.stringify({
    user,
    rememberMe: Boolean(rememberMe),
    authenticatedAt: new Date().toISOString(),
  });

  // Clear both storages first so there is only one active session source
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);

  if (rememberMe) {
    localStorage.setItem(SESSION_KEY, payload);
  } else {
    sessionStorage.setItem(SESSION_KEY, payload);
  }
}

export function getStoredSession() {
  try {
    const raw =
      localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.user || !parsed.user.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearStoredSession() {
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
}

async function loginWithBackend(identifier, password) {
  const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include', // Expects secure HTTP-only JWT cookie from backend
    body: JSON.stringify({ identifier: identifier.trim(), password }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.message || 'Invalid credentials. Please try again.');
  }

  const user = payload.data?.user || payload.user;
  if (!user || !user.role) {
    throw new Error('Authentication response did not include an assigned user role.');
  }

  return user;
}

function loginWithDemoAccounts(identifier, password) {
  const normalized = identifier.trim().toLowerCase();
  const matched = DEMO_ACCOUNTS.find(
    (acc) =>
      (acc.email.toLowerCase() === normalized || acc.mobile === normalized) &&
      acc.password === password
  );

  if (!matched) {
    throw new Error('Invalid email/mobile number or password.');
  }

  // Return sanitized user object without password
  const { password: _ignored, ...safeUser } = matched;
  return safeUser;
}

export async function loginUser({ identifier, password, rememberMe }) {
  const lockState = getLoginProtectionState(identifier);
  if (lockState.locked) {
    throw new Error(
      `Too many failed login attempts. Account temporarily locked. Please try again in ${lockState.remainingMinutes} minute(s).`
    );
  }

  let user;
  try {
    user = API_BASE_URL
      ? await loginWithBackend(identifier, password)
      : loginWithDemoAccounts(identifier, password);
  } catch (err) {
    const nextState = recordFailedLoginAttempt(identifier, err?.message || 'Invalid credentials');
    if (nextState.locked) {
      throw new Error(
        `Too many failed login attempts. Account temporarily locked for ${nextState.remainingMinutes} minutes.`
      );
    }
    throw new Error(
      `${err?.message || 'Invalid credentials.'} (${nextState.remainingAttempts} attempt(s) remaining before temporary lockout)`
    );
  }

  const access = checkUserAccountAccessStatus(user);
  if (!access.allowed) {
    throw new Error(`Account ${access.status}: ${access.reason}`);
  }

  clearLoginAttempts(identifier);
  registerDeviceSession(user);
  persistSession(user, rememberMe);
  return user;
}

export async function logoutUser() {
  const currentSession = getStoredSession();
  if (currentSession?.user?.id) {
    markCurrentDeviceLoggedOut(currentSession.user.id);
  }
  if (API_BASE_URL) {
    try {
      await fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // Proceed to clear client session even if network call fails
    }
  }
  clearStoredSession();
}

export async function requestPasswordReset(identifier) {
  if (API_BASE_URL) {
    const response = await fetch(`${API_BASE_URL}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: identifier.trim() }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || 'Unable to process password recovery request.');
    }
    return data.message;
  }

  return 'If an account matches this email or mobile number, password recovery instructions (OTP / reset link) will be sent once connected to the backend.';
}
