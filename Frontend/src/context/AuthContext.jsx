import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  getStoredSession,
  loginUser,
  logoutUser,
  getDashboardPathByRole,
} from '../services/authService';

import { apiRequest, isApiEnabled } from '../services/apiClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => (isApiEnabled() ? null : getStoredSession()));
  const [loading, setLoading] = useState(isApiEnabled);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!isApiEnabled()) return;
    let active = true;
    const clear = () => setSession(null);
    window.addEventListener('session-expired', clear);
    apiRequest('/api/users/me')
      .then((profile) => {
        if (active)
          setSession({
            user: {
              ...profile,
              name: profile.full_name,
              verificationStatus: profile.verification_status,
              accountStatus: profile.account_status,
            },
          });
      })
      .catch((err) => {
        if (active && err.status !== 401 && err.status !== 403) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      window.removeEventListener('session-expired', clear);
    };
  }, []);

  const login = async ({ identifier, password, rememberMe }) => {
    const user = isApiEnabled()
      ? (
          await apiRequest('/api/auth/login', {
            method: 'POST',
            body: { identifier: identifier.trim(), password, rememberMe: Boolean(rememberMe) },
          })
        ).user
      : await loginUser({ identifier, password, rememberMe });
    if (isApiEnabled() && user.role === 'admin') {
      user.adminPermissions = (await apiRequest('/api/users/me')).adminPermissions;
    }
    setError('');
    setSession({
      user,
      rememberMe: Boolean(rememberMe),
      authenticatedAt: new Date().toISOString(),
    });
    return user;
  };

  const logout = async () => {
    if (isApiEnabled()) await apiRequest('/api/auth/logout', { method: 'POST' });
    else await logoutUser();
    setSession(null);
  };

  const value = {
    loading,
    error,
    user: session?.user || null,
    isAuthenticated: Boolean(session?.user),
    login,
    logout,
    getDashboardPath: () =>
      session?.user?.role ? getDashboardPathByRole(session.user.role) : '/login',
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
