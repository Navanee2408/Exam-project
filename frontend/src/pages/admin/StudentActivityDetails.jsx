import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import ActivityTimeline from '../../components/ActivityTimeline';
import StatusBadge from '../../components/StatusBadge';
import ConfirmationModal from '../../components/ConfirmationModal';
import { useToast } from '../../context/ToastContext';
import { adminService } from '../../services/adminService';
import { formatDateTime } from '../../utils/dateUtils';

export default function StudentActivityDetails() {
  const { attemptId } = useParams();
  const { addToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(null);
  const [history, setHistory] = useState([]);

  const [confirmModal, setConfirmModal] = useState(null);
  const [reattemptDuration, setReattemptDuration] = useState(45);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminService.getAttemptDetails(attemptId);
      setAttempt(data.attempt || null);
      setHistory(data.history || []);
      if (data.attempt?.reattemptDurationMinutes) {
        setReattemptDuration(data.attempt.reattemptDurationMinutes);
      }
    } catch (err) {
      setError(
        err?.response?.data?.message || err?.message || 'Unable to load attempt details.'
      );
    } finally {
      setLoading(false);
    }
  }, [attemptId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleConfirm = async () => {
    if (!attempt) return;
    try {
      if (confirmModal === 'approve') {
        await adminService.approveReattempt(attempt.id, Number(reattemptDuration));
        addToast({
          title: 'Retry Approved',
          message: `Approved reattempt for ${attempt.studentName}.`,
          type: 'success',
        });
      } else if (confirmModal === 'reject') {
        await adminService.rejectReattempt(attempt.id);
        addToast({
          title: 'Retry Rejected',
          message: `Rejected reattempt for ${attempt.studentName}.`,
          type: 'info',
        });
      }
      setConfirmModal(null);
      await loadDetail();
    } catch (err) {
      addToast({
        title: 'Action Failed',
        message: err?.response?.data?.message || err?.message || 'Unable to update retry status.',
        type: 'error',
      });
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-tce-border rounded-md p-10 text-center text-xs text-tce-muted">
        <Loader2 className="w-4 h-4 animate-spin inline mr-2 text-tce-blue" />
        Loading attempt record...
      </div>
    );
  }

  if (error || !attempt) {
    return (
      <div className="bg-white border border-tce-border rounded-md p-8 text-center space-y-3">
        <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-tce-maroon">
          <AlertCircle className="w-4 h-4" />
          <span>{error || 'Attempt Record Not Found'}</span>
        </div>
        <div>
          <Link
            to="/admin/monitoring"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-tce-blue hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Live Exam Monitoring
          </Link>
        </div>
      </div>
    );
  }

  const unansweredCount = Math.max(
    0,
    (attempt.totalQuestionCount || 0) - (attempt.answeredQuestionCount || 0)
  );

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/admin/monitoring"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-tce-blue hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Live Exam Monitoring
        </Link>

        <div className="flex items-center gap-2">
          <StatusBadge status={attempt.status} showDot />
          {attempt.status === 'Terminated' && (
            <StatusBadge
              status={
                attempt.reattemptStatus === 'Approved'
                  ? 'REATTEMPT APPROVED'
                  : attempt.reattemptStatus === 'Rejected'
                  ? 'REATTEMPT REJECTED'
                  : attempt.reattemptStatus || 'Pending'
              }
            />
          )}
        </div>
      </div>

      <div className="bg-white border border-tce-border rounded-md shadow-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-tce-border">
          <div>
            <h2 className="text-base font-heading font-bold text-tce-charcoal">
              {attempt.studentName}{' '}
              {attempt.registerNumber && (
                <span className="font-mono text-tce-maroon text-sm">
                  ({attempt.registerNumber})
                </span>
              )}
            </h2>
            <p className="text-xs text-tce-muted mt-0.5">
              {attempt.studentEmail} • Attempt #{attempt.attemptNumber}
            </p>
          </div>
          <div className="text-right text-xs">
            <p className="font-semibold text-tce-blue">{attempt.examName}</p>
            <p className="text-tce-muted">
              Started: {attempt.startedAt ? formatDateTime(attempt.startedAt) : '—'} • Last Activity:{' '}
              {attempt.lastActivityAt ? formatDateTime(attempt.lastActivityAt) : '—'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
          <div className="bg-tce-surface border border-tce-border rounded p-2.5">
            <span className="text-[10px] text-tce-muted block uppercase">Total Questions</span>
            <span className="text-sm font-heading font-bold text-tce-charcoal">
              {attempt.totalQuestionCount}
            </span>
          </div>
          <div className="bg-tce-surface border border-tce-border rounded p-2.5">
            <span className="text-[10px] text-tce-muted block uppercase">Answered</span>
            <span className="text-sm font-heading font-bold text-tce-green">
              {attempt.answeredQuestionCount}
            </span>
          </div>
          <div className="bg-tce-surface border border-tce-border rounded p-2.5">
            <span className="text-[10px] text-tce-muted block uppercase">Unanswered</span>
            <span className="text-sm font-heading font-bold text-tce-charcoal">
              {unansweredCount}
            </span>
          </div>
          <div className="bg-tce-surface border border-tce-border rounded p-2.5">
            <span className="text-[10px] text-tce-muted block uppercase">Tab Switches</span>
            <span className="text-sm font-heading font-bold text-tce-maroon">
              {attempt.tabSwitchCount}
            </span>
          </div>
          <div className="bg-tce-surface border border-tce-border rounded p-2.5">
            <span className="text-[10px] text-tce-muted block uppercase">FS Exits</span>
            <span className="text-sm font-heading font-bold text-tce-blue">
              {attempt.fullscreenExitCount}
            </span>
          </div>
          <div className="bg-tce-surface border border-tce-border rounded p-2.5">
            <span className="text-[10px] text-tce-muted block uppercase">Submitted At</span>
            <span className="text-[11px] font-heading font-bold text-tce-charcoal">
              {attempt.submittedAt ? formatDateTime(attempt.submittedAt) : '—'}
            </span>
          </div>
        </div>

        {attempt.status === 'Terminated' && (
          <div className="p-3.5 rounded bg-tce-maroon-tint border border-red-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-tce-maroon">
              <p className="font-bold">
                Termination Reason: {attempt.terminationReason || 'Exceeded tab switching limit'}
              </p>
              <p className="text-[11px]">
                Terminated at:{' '}
                {attempt.terminatedAt ? formatDateTime(attempt.terminatedAt) : '—'}
              </p>
            </div>

            {attempt.reattemptStatus !== 'Approved' && attempt.reattemptStatus !== 'Used' && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmModal('approve')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-tce-green hover:bg-emerald-800 text-white"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  APPROVE RETRY
                </button>
                {attempt.reattemptStatus !== 'Rejected' && (
                  <button
                    type="button"
                    onClick={() => setConfirmModal('reject')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-tce-maroon hover:bg-tce-maroon-dark text-white"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    REJECT RETRY
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white border border-tce-border rounded-md shadow-card p-5">
          <h3 className="text-xs font-heading font-bold text-tce-charcoal uppercase tracking-wide mb-3">
            Activity Timeline (Attempt #{attempt.attemptNumber})
          </h3>
          <ActivityTimeline events={attempt.events || []} />
        </div>

        <div className="lg:col-span-5 bg-white border border-tce-border rounded-md shadow-card p-4 space-y-2.5 self-start">
          <h3 className="text-xs font-heading font-bold text-tce-charcoal uppercase tracking-wide">
            Attempt History ({history.length})
          </h3>
          <div className="space-y-2 text-xs">
            {history.map((h) => (
              <div
                key={h.id}
                className={`p-2.5 rounded border flex items-center justify-between ${
                  h.id === attempt.id
                    ? 'border-tce-blue bg-tce-blue-tint/40'
                    : 'border-tce-border bg-tce-surface/50'
                }`}
              >
                <div>
                  <span className="font-semibold">Attempt #{h.attemptNumber}</span>
                  <span className="block text-[11px] text-tce-muted">
                    Switches: {h.tabSwitchCount}
                  </span>
                </div>
                <StatusBadge status={h.status} />
              </div>
            ))}
          </div>
        </div>
      </div>

      <ConfirmationModal
        isOpen={Boolean(confirmModal)}
        title={confirmModal === 'approve' ? 'Approve Retry Permission?' : 'Reject Retry Permission?'}
        message={
          confirmModal === 'approve'
            ? `Grant ${attempt.studentName} permission to re-enter ${attempt.examName}?`
            : `Reject retry permission for ${attempt.studentName}?`
        }
        details={
          confirmModal === 'approve' ? (
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="detail-reattempt-dur" className="font-medium text-tce-charcoal">
                Fresh Attempt Duration (minutes):
              </label>
              <input
                id="detail-reattempt-dur"
                type="number"
                min="5"
                max="240"
                value={reattemptDuration}
                onChange={(e) => setReattemptDuration(e.target.value)}
                className="w-20 px-2 py-1 border border-tce-border rounded bg-white text-tce-charcoal font-mono"
              />
            </div>
          ) : null
        }
        confirmLabel={confirmModal === 'approve' ? 'APPROVE RETRY' : 'REJECT RETRY'}
        variant={confirmModal === 'approve' ? 'blue' : 'maroon'}
        onCancel={() => setConfirmModal(null)}
        onConfirm={handleConfirm}
      />
    </div>
  );
}
