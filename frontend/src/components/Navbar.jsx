import React, { useState } from 'react';
import { Bell, Menu, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatTime12h } from '../utils/dateUtils';

export default function Navbar({
  pageTitle,
  pageSubtitle,
  onOpenMobileSidebar,
  alerts = [],
  onMarkAllRead,
}) {
  const { user, role } = useAuth();
  const [showAlerts, setShowAlerts] = useState(false);
  const unreadCount = alerts.filter((a) => !a.read).length;

  return (
    <header className="min-h-[3.5rem] bg-white border-b border-tce-border px-3 sm:px-4 lg:px-6 py-2 flex items-center justify-between gap-2 sm:gap-4 shrink-0 no-print">
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="lg:hidden p-2 rounded border border-tce-border text-tce-charcoal hover:bg-gray-50 shrink-0"
          aria-label="Open menu"
        >
          <Menu className="w-4 h-4" />
        </button>
        <div className="min-w-0">
          <h1 className="text-sm lg:text-base font-heading font-bold text-tce-charcoal truncate">
            {pageTitle}
          </h1>
          {pageSubtitle && (
            <p className="text-[11px] text-tce-muted truncate hidden sm:block">{pageSubtitle}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-tce-surface border border-tce-border text-[11px] text-tce-muted">
          <ShieldCheck className="w-3.5 h-3.5 text-tce-blue" />
          Authenticated Session
        </span>

        {role === 'ADMIN' && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowAlerts((v) => !v)}
              className="relative p-2 rounded border border-tce-border hover:bg-tce-surface text-tce-charcoal"
              aria-label="Monitoring notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-tce-maroon text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {showAlerts && (
              <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-80 max-w-xs bg-white border border-tce-border rounded-md shadow-elevated z-50 overflow-hidden">
                <div className="px-3.5 py-2.5 bg-tce-surface border-b border-tce-border flex items-center justify-between">
                  <span className="text-xs font-heading font-semibold text-tce-charcoal">
                    Monitoring Notifications
                  </span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={onMarkAllRead}
                      className="text-[11px] font-medium text-tce-blue hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-64 overflow-y-auto divide-y divide-tce-border">
                  {alerts.length === 0 ? (
                    <p className="px-3.5 py-4 text-xs text-tce-muted text-center">
                      No recent notifications.
                    </p>
                  ) : (
                    alerts.slice(0, 8).map((alert) => (
                      <div
                        key={alert.id}
                        className={`px-3.5 py-2.5 text-xs ${
                          alert.read ? 'bg-white' : 'bg-tce-blue-tint/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-tce-charcoal">{alert.title}</span>
                          <span className="text-[10px] text-tce-muted shrink-0">
                            {formatTime12h(alert.timestamp)}
                          </span>
                        </div>
                        <p className="text-[11px] text-tce-muted mt-0.5 leading-snug">
                          {alert.message}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center gap-2 pl-2 border-l border-tce-border">
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user?.name || 'User avatar'}
              className="w-8 h-8 rounded-full object-cover border border-tce-border"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-tce-blue text-white text-xs font-heading font-bold flex items-center justify-center">
              {user?.avatarInitials || user?.name?.slice(0, 2).toUpperCase() || 'TC'}
            </div>
          )}
          <div className="hidden sm:block text-left leading-tight">
            <p className="text-xs font-semibold text-tce-charcoal max-w-[140px] truncate">
              {user?.name}
            </p>
            <p className="text-[10px] text-tce-muted max-w-[140px] truncate">
              {role === 'ADMIN'
                ? user?.designation || 'Administrator'
                : user?.registerNumber || 'Reg. No. Not Provided'}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
