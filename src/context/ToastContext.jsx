import React, { createContext, useCallback, useContext, useRef, useState } from 'react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const recentKeysRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  /**
   * Adds a toast notification while deduplicating identical messages
   * triggered within a short interval (prevents duplicate alerts).
   */
  const addToast = useCallback(
    ({ title, message, type = 'info', duration = 4500, dedupKey = null }) => {
      const key = dedupKey || `${type}:${title}:${message}`;
      const now = Date.now();
      const lastShown = recentKeysRef.current.get(key);
      if (lastShown && now - lastShown < 1800) {
        return null;
      }
      recentKeysRef.current.set(key, now);

      const id = `toast-${now}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-4), { id, title, message, type }]);

      if (duration > 0) {
        setTimeout(() => {
          dismissToast(id);
        }, duration);
      }
      return id;
    },
    [dismissToast]
  );

  return (
    <ToastContext.Provider value={{ toasts, addToast, dismissToast }}>
      {children}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
