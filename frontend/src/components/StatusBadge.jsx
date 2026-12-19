import React from 'react';

const STATUS_STYLES = {
  // Exam Lifecycle Statuses
  Draft: 'bg-amber-50 text-amber-800 border-amber-200',
  Published: 'bg-tce-blue-tint text-tce-blue border-blue-200',
  Live: 'bg-emerald-50 text-tce-green border-emerald-300 font-semibold',
  Completed: 'bg-gray-100 text-gray-700 border-gray-300',
  Cancelled: 'bg-tce-maroon-tint text-tce-maroon border-red-200',

  // Student Card Statuses
  'WAITING FOR EXAMINATION': 'bg-tce-blue-tint text-tce-blue border-blue-200',
  'EXAM LIVE': 'bg-emerald-50 text-tce-green border-emerald-300 font-semibold',
  'EXAM CLOSED': 'bg-gray-100 text-gray-700 border-gray-300',

  // Monitoring / Attempt Statuses (Exact required colors)
  Active: 'bg-emerald-50 text-tce-green border-emerald-200',
  ACTIVE: 'bg-emerald-50 text-tce-green border-emerald-200',
  Warning: 'bg-yellow-50 text-yellow-800 border-yellow-300',
  WARNING: 'bg-yellow-50 text-yellow-800 border-yellow-300',
  'Final Warning': 'bg-orange-50 text-orange-800 border-orange-300 font-semibold',
  'FINAL WARNING': 'bg-orange-50 text-orange-800 border-orange-300 font-semibold',
  Terminated: 'bg-tce-maroon-tint text-tce-maroon border-red-300 font-semibold',
  TERMINATED: 'bg-tce-maroon-tint text-tce-maroon border-red-300 font-semibold',
  Submitted: 'bg-tce-blue-tint text-tce-blue border-blue-200',
  SUBMITTED: 'bg-tce-blue-tint text-tce-blue border-blue-200',
  Disconnected: 'bg-gray-100 text-gray-600 border-gray-300',
  DISCONNECTED: 'bg-gray-100 text-gray-600 border-gray-300',
  'Reattempt Approved': 'bg-tce-purple-tint text-tce-purple border-purple-300 font-semibold',
  'REATTEMPT APPROVED': 'bg-tce-purple-tint text-tce-purple border-purple-300 font-semibold',

  // Reattempt Statuses
  Approved: 'bg-tce-purple-tint text-tce-purple border-purple-300 font-semibold',
  Rejected: 'bg-tce-maroon-tint text-tce-maroon border-red-200',
  'REATTEMPT REJECTED': 'bg-tce-maroon-tint text-tce-maroon border-red-200 font-semibold',
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  Used: 'bg-gray-100 text-gray-600 border-gray-200',
  None: 'bg-gray-100 text-gray-600 border-gray-200',

  // Result Statuses
  Pass: 'bg-emerald-50 text-tce-green border-emerald-200',
  PASS: 'bg-emerald-50 text-tce-green border-emerald-200',
  Fail: 'bg-tce-maroon-tint text-tce-maroon border-red-200',
  FAIL: 'bg-tce-maroon-tint text-tce-maroon border-red-200',
  'Results Published': 'bg-emerald-50 text-tce-green border-emerald-200 font-semibold',
  'Results Hidden': 'bg-amber-50 text-amber-800 border-amber-200',
  'Awaiting Results': 'bg-tce-blue-tint text-tce-blue border-blue-200',
  'Not Evaluated': 'bg-gray-100 text-gray-600 border-gray-200',
};

const DOT_COLORS = {
  Live: 'bg-tce-green',
  'EXAM LIVE': 'bg-tce-green',
  Active: 'bg-tce-green',
  ACTIVE: 'bg-tce-green',
  Warning: 'bg-yellow-500',
  WARNING: 'bg-yellow-500',
  'Final Warning': 'bg-orange-500',
  'FINAL WARNING': 'bg-orange-500',
  Terminated: 'bg-tce-maroon',
  TERMINATED: 'bg-tce-maroon',
  Submitted: 'bg-tce-blue',
  SUBMITTED: 'bg-tce-blue',
  Disconnected: 'bg-gray-500',
  DISCONNECTED: 'bg-gray-500',
  'Reattempt Approved': 'bg-tce-purple',
  'REATTEMPT APPROVED': 'bg-tce-purple',
};

export default function StatusBadge({ status, showDot = false, className = '' }) {
  const style = STATUS_STYLES[status] || 'bg-gray-100 text-gray-700 border-gray-200';
  const dot = DOT_COLORS[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium rounded border whitespace-nowrap ${style} ${className}`}
    >
      {showDot && dot && <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />}
      {status}
    </span>
  );
}
