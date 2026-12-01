import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useToast } from '../context/ToastContext';

const STYLE_MAP = {
  success: {
    border: 'border-l-4 border-l-tce-green',
    icon: CheckCircle2,
    iconColor: 'text-tce-green',
  },
  warning: {
    border: 'border-l-4 border-l-amber-600',
    icon: AlertTriangle,
    iconColor: 'text-amber-600',
  },
  error: {
    border: 'border-l-4 border-l-tce-maroon',
    icon: XCircle,
    iconColor: 'text-tce-maroon',
  },
  info: {
    border: 'border-l-4 border-l-tce-blue',
    icon: Info,
    iconColor: 'text-tce-blue',
  },
};

export default function ToastNotification() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none no-print"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const cfg = STYLE_MAP[toast.type] || STYLE_MAP.info;
        const Icon = cfg.icon;
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto bg-white border border-tce-border ${cfg.border} rounded-md shadow-elevated px-3.5 py-2.5 flex items-start gap-2.5`}
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${cfg.iconColor}`} />
            <div className="flex-1 min-w-0">
              {toast.title && (
                <p className="text-xs font-heading font-semibold text-tce-charcoal leading-tight">
                  {toast.title}
                </p>
              )}
              {toast.message && (
                <p className="text-xs text-tce-muted mt-0.5 leading-snug">{toast.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="text-tce-muted hover:text-tce-charcoal p-0.5"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
