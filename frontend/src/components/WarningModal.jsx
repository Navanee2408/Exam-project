import React from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';

export default function WarningModal({ warning, onAcknowledge }) {
  if (!warning) return null;

  const isFinal = Boolean(warning.isFinal);

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-3 sm:p-4">
      <div
        className={`bg-white border-2 rounded-lg shadow-elevated max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden ${
          isFinal ? 'border-tce-maroon' : 'border-amber-500'
        }`}
        role="alertdialog"
        aria-modal="true"
      >
        <div
          className={`px-5 py-3.5 border-b flex items-center gap-2.5 ${
            isFinal
              ? 'bg-tce-maroon-tint border-red-200'
              : 'bg-amber-50 border-amber-200'
          }`}
        >
          <AlertTriangle
            className={`w-5 h-5 shrink-0 ${isFinal ? 'text-tce-maroon' : 'text-amber-600'}`}
          />
          <div>
            <h3
              className={`text-sm font-heading font-bold ${
                isFinal ? 'text-tce-maroon' : 'text-amber-900'
              }`}
            >
              {warning.title || `Warning ${warning.warningNumber}/${warning.maxWarnings || 5}`}
            </h3>
            <p className={`text-[11px] ${isFinal ? 'text-tce-maroon' : 'text-amber-700'}`}>
              Tab switching is strictly limited to {warning.maxWarnings || 5} occurrences
            </p>
          </div>
        </div>

        <div className="px-5 py-4 space-y-3">
          <p className="text-sm font-medium text-tce-charcoal leading-relaxed">
            {warning.message}
          </p>

          <div className="flex items-start gap-2 bg-tce-surface border border-tce-border rounded p-2.5 text-[11px] text-tce-muted">
            <ShieldAlert className="w-4 h-4 text-tce-blue shrink-0 mt-0.5" />
            <span>
              Leaving the examination screen more than {warning.maxWarnings || 5} times will
              automatically terminate your attempt.
            </span>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3 bg-tce-surface border-t border-tce-border flex justify-end">
          <button
            type="button"
            onClick={onAcknowledge}
            className="w-full sm:w-auto min-h-[40px] px-4 py-1.5 text-xs font-semibold bg-tce-maroon hover:bg-tce-maroon-dark text-white rounded"
          >
            Acknowledge &amp; Return to Exam
          </button>
        </div>
      </div>
    </div>
  );
}
