import React from 'react';
import { Award, Calendar, CheckCircle2, Clock, Lock, ShieldX } from 'lucide-react';
import StatusBadge from './StatusBadge';
import { formatDateShort } from '../utils/dateUtils';

export default function ExamCard({
  exam,
  latestAttempt = null,
  hasResult = false,
  onEnterExam,
  onViewResult,
}) {
  let displayStatus = 'WAITING FOR EXAMINATION';
  let canEnter = false;
  let isTerminatedLocked = false;
  let isRejected = false;
  let isReattemptApproved = false;

  if (exam.status === 'Completed' || exam.status === 'Cancelled') {
    displayStatus = 'EXAM CLOSED';
  } else if (exam.status === 'Published') {
    displayStatus = 'WAITING FOR EXAMINATION';
  } else if (exam.status === 'Live') {
    if (!latestAttempt) {
      displayStatus = 'EXAM LIVE';
      canEnter = true;
    } else if (latestAttempt.status === 'Submitted') {
      displayStatus = 'SUBMITTED';
    } else if (latestAttempt.status === 'Terminated') {
      if (latestAttempt.reattemptStatus === 'Approved') {
        displayStatus = 'REATTEMPT APPROVED';
        canEnter = true;
        isReattemptApproved = true;
      } else if (latestAttempt.reattemptStatus === 'Rejected') {
        displayStatus = 'REATTEMPT REJECTED';
        isRejected = true;
      } else {
        displayStatus = 'TERMINATED';
        isTerminatedLocked = true;
      }
    } else {
      displayStatus = 'EXAM LIVE';
      canEnter = true;
    }
  }

  return (
    <div className="bg-white border border-tce-border rounded-md shadow-card p-4 flex flex-col justify-between gap-3">
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {exam.code && (
              <span className="text-[10px] font-mono font-semibold text-tce-blue bg-tce-blue-tint px-1.5 py-0.5 rounded">
                {exam.code}
              </span>
            )}
            <h3 className="text-sm font-heading font-bold text-tce-charcoal mt-1 leading-snug">
              {exam.title}
            </h3>
          </div>
          <StatusBadge status={displayStatus} showDot={displayStatus === 'EXAM LIVE'} />
        </div>

        <p className="text-xs text-tce-muted font-medium">{exam.subject}</p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-2 pt-1 text-[11px] text-tce-charcoal">
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-tce-blue shrink-0" />
            <span>{formatDateShort(exam.examDate)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-tce-blue shrink-0" />
            <span>{exam.durationMinutes} min</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-tce-maroon shrink-0" />
            <span>{exam.totalMarks} Marks</span>
          </div>
        </div>

        {isReattemptApproved && (
          <div className="px-2.5 py-1.5 rounded bg-tce-purple-tint border border-purple-200 text-[11px] font-medium text-tce-purple">
            Your reattempt has been approved by the administrator.
          </div>
        )}
      </div>

      <div className="pt-2.5 border-t border-tce-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <span className="text-[11px] text-tce-muted">
          {exam.passFailEnabled && exam.passingMarks !== null && exam.passingMarks !== undefined
            ? `Pass: ${exam.passingMarks}/${exam.totalMarks} • Max Switches: ${exam.maxTabSwitches || 5}`
            : `Total: ${exam.totalMarks} Marks • Max Switches: ${exam.maxTabSwitches || 5}`}
        </span>

        {canEnter ? (
          <button
            type="button"
            onClick={() => onEnterExam?.(exam)}
            className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded text-xs font-semibold bg-tce-maroon hover:bg-tce-maroon-dark text-white transition-colors"
          >
            <Lock className="w-3.5 h-3.5" />
            Enter Exam
          </button>
        ) : hasResult && displayStatus === 'SUBMITTED' ? (
          <button
            type="button"
            onClick={() => onViewResult?.(exam)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-tce-blue-tint hover:bg-blue-100 text-tce-blue transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {exam.resultsPublished ? 'View Result' : 'Submission Status'}
          </button>
        ) : isTerminatedLocked || isRejected ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-tce-maroon">
            <ShieldX className="w-3.5 h-3.5" />
            {isRejected ? 'Reattempt Rejected' : 'Contact Admin'}
          </span>
        ) : hasResult ? (
          <button
            type="button"
            onClick={() => onViewResult?.(exam)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-tce-blue-tint hover:bg-blue-100 text-tce-blue transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {exam.resultsPublished ? 'View Result' : 'Submission Status'}
          </button>
        ) : (
          <span className="text-[11px] font-medium text-tce-muted">
            {displayStatus === 'WAITING FOR EXAMINATION' ? 'Awaiting Admin Start' : 'Closed'}
          </span>
        )}
      </div>
    </div>
  );
}
