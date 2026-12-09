import React, { createContext, useContext, useState } from 'react';
import {
  getStoredSession,
  loginUser,
  logoutUser,
  getDashboardPathByRole,
} from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => getStoredSession());

  const login = async ({ identifier, password, rememberMe }) => {
    const user = await loginUser({ identifier, password, rememberMe });
    setSession({
      user,
      rememberMe: Boolean(rememberMe),
      authenticatedAt: new Date().toISOString(),
    });
    return user;
  };

  const logout = async () => {
    await logoutUser();
    setSession(null);
  };

  const value = {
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
