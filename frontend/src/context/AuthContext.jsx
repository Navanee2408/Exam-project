import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authService } from '../services/authService';
import { socketService } from '../services/socketService';

const STORAGE_KEY = 'tce_exam_session_v1';
const TOKEN_STORAGE_KEY = 'tce_exam_auth_token';
const AuthContext = createContext(null);
export { AuthContext };

function isJwtExpired(token) {
  if (!token || typeof token !== 'string') return true;
  const parts = token.split('.');
  if (parts.length !== 3) return true;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    if (typeof payload.exp === 'number') {
      return Date.now() >= payload.exp * 1000;
    }
    return false;
  } catch {
    return true;
  }
}

function loadInitialSession() {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved);
    if (!parsed?.token || isJwtExpired(parsed.token)) {
      sessionStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(loadInitialSession);
  const [loading, setLoading] = useState(false);

  const clearSession = useCallback(() => {
    setSession(null);
    socketService.disconnect();
    try {
      sessionStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      if (session) {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        if (session.token) {
          sessionStorage.setItem(TOKEN_STORAGE_KEY, session.token);
        }
      } else {
        sessionStorage.removeItem(STORAGE_KEY);
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [session]);

  useEffect(() => {
    const handleAuthExpired = () => {
      clearSession();
    };
    window.addEventListener('tce:auth-expired', handleAuthExpired);
    return () => window.removeEventListener('tce:auth-expired', handleAuthExpired);
  }, [clearSession]);

  // Verify active JWT against backend /api/auth/me and connect authenticated Socket.IO client
  useEffect(() => {
    let active = true;
    if (session?.token) {
      socketService.connect(session.token);
      authService
        .fetchCurrentSession()
        .then((data) => {
          if (!active || !data?.user) return;
          setSession((prev) => (prev ? { ...prev, user: data.user } : prev));
        })
        .catch((err) => {
          if (!active) return;
          const status = err?.response?.status;
          if (status === 401 || status === 403) {
            clearSession();
          }
        });
    } else {
      socketService.disconnect();
    }
    return () => {
      active = false;
    };
  }, [session?.token, clearSession]);

  const loginStudent = useCallback(async (idToken) => {
    setLoading(true);
    try {
      const res = await authService.loginStudentWithGoogle({ idToken });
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

  const updateUser = useCallback((updatedUser) => {
    setSession((prev) =>
      prev ? { ...prev, user: { ...prev.user, ...updatedUser } } : prev
    );
  }, []);

  const logout = useCallback(() => {
    authService.logoutSession();
    clearSession();
  }, [clearSession]);

  const value = {
    session,
    user: session?.user || null,
    role: session?.role || null,
    token: session?.token || null,
    isAuthenticated: Boolean(session?.user && session?.role && session?.token),
    loading,
    loginStudent,
    loginAdmin,
    updateUser,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
