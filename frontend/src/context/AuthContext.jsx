import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authService } from '../services/authService';

const STORAGE_KEY = 'tce_exam_session_v1';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      if (session) {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        if (session.token) {
          sessionStorage.setItem('tce_exam_auth_token', session.token);
        }
      } else {
        sessionStorage.removeItem(STORAGE_KEY);
        sessionStorage.removeItem('tce_exam_auth_token');
      }
    } catch {
      // ignore storage errors
    }
  }, [session]);

  const loginStudent = useCallback(async (email, studentsList) => {
    setLoading(true);
    try {
      const res = await authService.loginStudentWithGoogle({ email, studentsList });
      setSession(res);
      return res;
    } finally {
      setLoading(false);
    }
  }, []);

  const loginAdmin = useCallback(async (email, password) => {
    setLoading(true);
    try {
      const res = await authService.loginAdmin({ email, password });
      setSession(res);
      return res;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    setSession(null);
  }, []);

  const value = {
    session,
    user: session?.user || null,
    role: session?.role || null,
    isAuthenticated: Boolean(session?.user && session?.role),
    loading,
    loginStudent,
    loginAdmin,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
