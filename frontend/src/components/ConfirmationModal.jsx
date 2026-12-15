import React from 'react';
import { AlertCircle, X } from 'lucide-react';

export default function ConfirmationModal({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'maroon',
  onConfirm,
  onCancel,
  details = null,
}) {
  if (!isOpen) return null;

  const confirmBtnClass =
    variant === 'blue'
      ? 'bg-tce-blue hover:bg-tce-blue-dark text-white'
      : 'bg-tce-maroon hover:bg-tce-maroon-dark text-white';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-4 no-print">
      <div
        className="bg-white border border-tce-border rounded-lg shadow-elevated max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-tce-border bg-tce-surface">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-tce-maroon" />
            <h3 className="text-sm font-heading font-semibold text-tce-charcoal">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-tce-muted hover:text-tce-charcoal"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3">
          <p className="text-sm text-tce-charcoal leading-relaxed">{message}</p>
          {details && (
            <div className="bg-tce-surface border border-tce-border rounded px-3 py-2 text-xs text-tce-muted">
              {details}
            </div>
          )}
        </div>

        <div className="px-4 sm:px-5 py-3 bg-tce-surface border-t border-tce-border flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="w-full sm:w-auto min-h-[38px] px-3.5 py-1.5 text-xs font-medium text-tce-charcoal bg-white border border-tce-border rounded hover:bg-gray-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`w-full sm:w-auto min-h-[38px] px-4 py-1.5 text-xs font-medium rounded transition-colors ${confirmBtnClass}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
