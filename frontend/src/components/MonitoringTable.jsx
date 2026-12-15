import React from 'react';
import { Eye } from 'lucide-react';
import StatusBadge from './StatusBadge';
import { formatTime12h } from '../utils/dateUtils';

const DISPLAY_MAP = {
  Active: 'ACTIVE',
  Warning: 'WARNING',
  'Final Warning': 'FINAL WARNING',
  Terminated: 'TERMINATED',
  Submitted: 'SUBMITTED',
  Disconnected: 'DISCONNECTED',
  'Reattempt Approved': 'REATTEMPT APPROVED',
};

export default function MonitoringTable({ sessions, onViewDetails }) {
  return (
    <div className="bg-white border border-tce-border rounded-md shadow-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-tce-surface border-b border-tce-border text-[11px] font-heading font-semibold text-tce-muted uppercase tracking-wider">
              <th className="py-2.5 px-2.5">S.No</th>
              <th className="py-2.5 px-2.5">Student Name</th>
              <th className="py-2.5 px-2.5">Register No.</th>
              <th className="py-2.5 px-2.5">College Email</th>
              <th className="py-2.5 px-2.5">Examination Name</th>
              <th className="py-2.5 px-2.5">Started At</th>
              <th className="py-2.5 px-2.5">Answered</th>
              <th className="py-2.5 px-2.5 text-center">Tab Switches</th>
              <th className="py-2.5 px-2.5">Submitted At</th>
              <th className="py-2.5 px-2.5">Last Activity</th>
              <th className="py-2.5 px-2.5">Current Status</th>
              <th className="py-2.5 px-2.5 text-right">View Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-tce-border text-xs">
            {sessions.length === 0 ? (
              <tr>
                <td colSpan={12} className="py-8 text-center text-tce-muted">
                  No students match the selected examination or filters.
                </td>
              </tr>
            ) : (
              sessions.map((s, idx) => {
                const rawStatus =
                  s.status === 'Terminated' && s.reattemptStatus === 'Approved'
                    ? 'Reattempt Approved'
                    : s.status;
                const badgeStatus = DISPLAY_MAP[rawStatus] || rawStatus;
                const answeredCount =
                  typeof s.answeredQuestionCount === 'number'
                    ? s.answeredQuestionCount
                    : Object.keys(s.savedAnswers || {}).filter((k) => Boolean(s.savedAnswers[k]))
                        .length;
                const totalQ = s.totalQuestionCount ?? s.totalQuestions ?? 0;
                const studentEmail = s.studentEmail || s.email || '';
                const lastAct = s.lastActivityAt || s.lastActivity;

                return (
                  <tr
                    key={s.id}
                    onClick={() => onViewDetails(s)}
                    className="hover:bg-tce-surface/70 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-2.5 font-mono text-tce-muted">{idx + 1}</td>
                    <td className="py-2.5 px-2.5 font-semibold text-tce-charcoal whitespace-nowrap">
                      {s.studentName}
                      <span className="block text-[10px] font-normal text-tce-muted">
                        Attempt #{s.attemptNumber}
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5 font-mono font-medium text-tce-blue whitespace-nowrap">
                      {s.registerNumber || '—'}
                    </td>
                    <td className="py-2.5 px-2.5 text-tce-muted max-w-[175px] truncate">
                      {studentEmail}
                    </td>
                    <td className="py-2.5 px-2.5">
                      <p className="text-tce-charcoal font-medium max-w-[180px] truncate" title={s.examName}>
                        {s.examName}
                      </p>
                    </td>
                    <td className="py-2.5 px-2.5 text-tce-muted whitespace-nowrap">
                      {s.startedAt ? formatTime12h(s.startedAt) : '—'}
                    </td>
                    <td className="py-2.5 px-2.5 font-mono whitespace-nowrap text-tce-charcoal">
                      {answeredCount} / {totalQ || '?'}
                    </td>
                    <td className="py-2.5 px-2.5 text-center font-mono font-bold text-tce-charcoal">
                      {s.tabSwitchCount}
                    </td>
                    <td className="py-2.5 px-2.5 text-tce-muted whitespace-nowrap">
                      {s.submittedAt ? formatTime12h(s.submittedAt) : '—'}
                    </td>
                    <td className="py-2.5 px-2.5 text-tce-muted whitespace-nowrap">
                      {lastAct ? formatTime12h(lastAct) : '—'}
                    </td>
                    <td className="py-2.5 px-2.5">
                      <StatusBadge status={badgeStatus} showDot />
                    </td>
                    <td className="py-2.5 px-2.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onViewDetails(s);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium bg-tce-blue-tint text-tce-blue hover:bg-blue-100 whitespace-nowrap"
                      >
                        <Eye className="w-3 h-3" />
                        View
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
