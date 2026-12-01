import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, XCircle } from 'lucide-react';
import ActivityTimeline from '../../components/ActivityTimeline';
import StatusBadge from '../../components/StatusBadge';
import ConfirmationModal from '../../components/ConfirmationModal';
import { useExamPortal } from '../../context/ExamPortalContext';
import { formatDateTime } from '../../utils/dateUtils';

export default function StudentActivityDetails() {
  const { attemptId } = useParams();
  const {
    attempts,
    exams,
    getExamQuestionsOrdered,
    approveReattempt,
    rejectReattempt,
  } = useExamPortal();

  const attempt = attempts.find((a) => a.id === attemptId);
  const exam = useMemo(
    () => (attempt ? exams.find((e) => e.id === attempt.examId) : null),
    [attempts, exams, attempt]
  );

  const [confirmModal, setConfirmModal] = useState(null);
  const [reattemptDuration, setReattemptDuration] = useState(exam?.durationMinutes || 45);

  const attemptHistory = useMemo(() => {
    if (!attempt) return [];
    return attempts
      .filter((a) => a.studentId === attempt.studentId && a.examId === attempt.examId)
      .sort((a, b) => b.attemptNumber - a.attemptNumber);
  }, [attempts, attempt]);

  const examQuestions = useMemo(
    () => (attempt ? getExamQuestionsOrdered(attempt.examId) : []),
    [attempt, getExamQuestionsOrdered]
  );

  if (!attempt) {
    return (
      <div className="bg-white border border-tce-border rounded-md p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-tce-charcoal">Attempt Record Not Found</p>
        <Link
          to="/admin/monitoring"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-tce-blue hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Live Exam Monitoring
        </Link>
      </div>
    );
  }

  const answeredCount = Object.keys(attempt.savedAnswers || {}).filter((k) =>
    Boolean(attempt.savedAnswers[k])
  ).length;
  const totalQ = examQuestions.length || attempt.totalQuestions || 0;
  const unansweredCount = Math.max(0, totalQ - answeredCount);

  const handleConfirm = () => {
    if (confirmModal === 'approve') {
      approveReattempt(attempt.id, reattemptDuration);
    } else if (confirmModal === 'reject') {
      rejectReattempt(attempt.id);
    }
    setConfirmModal(null);
  };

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

      {/* Student + Exam Info & Metrics */}
      <div className="bg-white border border-tce-border rounded-md shadow-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-tce-border">
          <div>
            <h2 className="text-base font-heading font-bold text-tce-charcoal">
              {attempt.studentName}{' '}
              <span className="font-mono text-tce-maroon text-sm">
                ({attempt.registerNumber})
              </span>
            </h2>
            <p className="text-xs text-tce-muted mt-0.5">
              {attempt.email} • Attempt #{attempt.attemptNumber}
            </p>
          </div>
          <div className="text-right text-xs">
            <p className="font-semibold text-tce-blue">{attempt.examName}</p>
            <p className="text-tce-muted">
              Started: {formatDateTime(attempt.startedAt)} • Last Activity:{' '}
              {formatDateTime(attempt.lastActivity)}
            </p>
          </div>
        </div>

        {/* Detailed Monitoring Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
          <div className="bg-tce-surface border border-tce-border rounded p-2.5">
            <span className="text-[10px] text-tce-muted block uppercase">Progress</span>
            <span className="text-sm font-heading font-bold text-tce-charcoal">
              Q{attempt.currentQuestionIndex || 1} / {totalQ}
            </span>
          </div>
          <div className="bg-tce-surface border border-tce-border rounded p-2.5">
            <span className="text-[10px] text-tce-muted block uppercase">Answered</span>
            <span className="text-sm font-heading font-bold text-tce-green">{answeredCount}</span>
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
              {attempt.tabSwitchCount} / {exam?.maxTabSwitches || 5}
            </span>
          </div>
          <div className="bg-tce-surface border border-tce-border rounded p-2.5">
            <span className="text-[10px] text-tce-muted block uppercase">FS Exits</span>
            <span className="text-sm font-heading font-bold text-tce-blue">
              {attempt.fullscreenExitCount}
            </span>
          </div>
          <div className="bg-tce-surface border border-tce-border rounded p-2.5">
            <span className="text-[10px] text-tce-muted block uppercase">Attempt Status</span>
            <span className="text-xs font-heading font-bold text-tce-charcoal">
              {attempt.status}
            </span>
          </div>
        </div>

        {/* Termination Banner + APPROVE RETRY / REJECT RETRY */}
        {attempt.status === 'Terminated' && (
          <div className="p-3.5 rounded bg-tce-maroon-tint border border-red-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-tce-maroon">
              <p className="font-bold">Termination Reason: {attempt.terminationReason}</p>
              <p className="text-[11px]">
                Terminated at: {formatDateTime(attempt.terminationTime)}
              </p>
            </div>

            {attempt.reattemptStatus !== 'Approved' && attempt.reattemptStatus !== 'Used' && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setReattemptDuration(exam?.durationMinutes || 45);
                    setConfirmModal('approve');
                  }}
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

      {/* Activity Timeline + Saved Answers + Attempt History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white border border-tce-border rounded-md shadow-card p-5">
          <h3 className="text-xs font-heading font-bold text-tce-charcoal uppercase tracking-wide mb-3">
            Activity Timeline (Attempt #{attempt.attemptNumber})
          </h3>
          <ActivityTimeline events={attempt.events} />
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-tce-border rounded-md shadow-card p-4 space-y-2.5">
            <h3 className="text-xs font-heading font-bold text-tce-charcoal uppercase tracking-wide">
              Saved Answers Snapshot
            </h3>
            {examQuestions.length === 0 ? (
              <p className="text-xs text-tce-muted">No question items linked.</p>
            ) : (
              <div className="divide-y divide-tce-border text-xs max-h-60 overflow-y-auto">
                {examQuestions.map((q, idx) => {
                  const chosen = attempt.savedAnswers?.[q.id];
                  return (
                    <div key={q.id} className="py-2 flex items-start justify-between gap-2">
                      <span className="text-tce-charcoal truncate">
                        <strong>Q{idx + 1}.</strong> {q.questionText}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[11px] shrink-0 ${
                          chosen
                            ? 'bg-tce-blue-tint text-tce-blue font-bold'
                            : 'bg-gray-100 text-tce-muted'
                        }`}
                      >
                        {chosen || '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white border border-tce-border rounded-md shadow-card p-4 space-y-2.5">
            <h3 className="text-xs font-heading font-bold text-tce-charcoal uppercase tracking-wide">
              Attempt &amp; Reattempt History ({attemptHistory.length})
            </h3>
            <div className="divide-y divide-tce-border text-xs">
              {attemptHistory.map((h) => (
                <Link
                  key={h.id}
                  to={`/admin/monitoring/${h.id}`}
                  className="py-2 flex items-center justify-between gap-2 hover:bg-tce-surface/50 px-1 rounded"
                >
                  <div>
                    <p className="font-semibold text-tce-charcoal">Attempt #{h.attemptNumber}</p>
                    <p className="text-[11px] text-tce-muted">
                      Switches: {h.tabSwitchCount} • {formatDateTime(h.startedAt)}
                    </p>
                  </div>
                  <StatusBadge status={h.status} />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>

      <ConfirmationModal
        isOpen={Boolean(confirmModal)}
        title={confirmModal === 'approve' ? 'Approve Student Retry?' : 'Reject Student Retry?'}
        message={
          confirmModal === 'approve'
            ? `Approve a fresh attempt for ${attempt.studentName} (${attempt.registerNumber})? Previous attempt remains TERMINATED and preserved.`
            : `Reject retry request for ${attempt.studentName}?`
        }
        details={
          confirmModal === 'approve' ? (
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="dur-input" className="font-medium text-tce-charcoal">
                Fresh Attempt Duration (minutes):
              </label>
              <input
                id="dur-input"
                type="number"
                min="5"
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
