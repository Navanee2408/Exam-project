import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CornerDownLeft,
  Maximize,
  Minimize,
  Play,
  RotateCcw,
  ShieldX,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { formatTime12h } from '../utils/dateUtils';

const EVENT_ICON = {
  EXAM_STARTED: { icon: Play, color: 'text-tce-blue bg-tce-blue-tint border-blue-200' },
  REATTEMPT_STARTED: { icon: RotateCcw, color: 'text-tce-green bg-emerald-50 border-emerald-200' },
  REATTEMPT_APPROVED: { icon: CheckCircle2, color: 'text-tce-green bg-emerald-50 border-emerald-200' },
  REATTEMPT_REJECTED: { icon: XCircle, color: 'text-tce-maroon bg-tce-maroon-tint border-red-200' },
  EXAM_SUBMITTED: { icon: CheckCircle2, color: 'text-tce-green bg-emerald-50 border-emerald-200' },
  TAB_SWITCH: { icon: AlertTriangle, color: 'text-amber-700 bg-amber-50 border-amber-200' },
  TAB_VISIBILITY_LOST: { icon: AlertTriangle, color: 'text-amber-700 bg-amber-50 border-amber-200' },
  WINDOW_FOCUS_LOST: { icon: AlertTriangle, color: 'text-orange-700 bg-orange-50 border-orange-200' },
  TAB_SWITCH_TERMINATION: { icon: ShieldX, color: 'text-tce-maroon bg-tce-maroon-tint border-red-300' },
  STUDENT_RETURNED: { icon: CornerDownLeft, color: 'text-tce-green bg-emerald-50 border-emerald-200' },
  FULLSCREEN_ENTERED: { icon: Maximize, color: 'text-tce-blue bg-tce-blue-tint border-blue-200' },
  FULLSCREEN_EXITED: { icon: Minimize, color: 'text-tce-maroon bg-tce-maroon-tint border-red-200' },
  PAGE_HIDE: { icon: WifiOff, color: 'text-gray-600 bg-gray-100 border-gray-300' },
};

export default function ActivityTimeline({ events = [] }) {
  if (events.length === 0) {
    return (
      <p className="text-xs text-tce-muted py-4 text-center">
        No activity events recorded for this attempt.
      </p>
    );
  }

  return (
    <div className="relative pl-5 space-y-2.5 before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-px before:bg-tce-border">
      {events.map((evt) => {
        const cfg = EVENT_ICON[evt.type] || EVENT_ICON.EXAM_STARTED;
        const Icon = cfg.icon;
        return (
          <div key={evt.id} className="relative flex items-start gap-3">
            <div
              className={`-ml-5 w-6 h-6 rounded-full border flex items-center justify-center shrink-0 z-10 ${cfg.color}`}
            >
              <Icon className="w-3 h-3" />
            </div>
            <div className="flex-1 min-w-0 bg-tce-surface/70 border border-tce-border rounded px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-tce-charcoal">{evt.label}</p>
                <p className="text-[10px] font-mono text-tce-muted">{evt.type}</p>
              </div>
              <span className="text-[11px] font-mono font-semibold text-tce-blue shrink-0">
                {formatTime12h(evt.timestamp)}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
