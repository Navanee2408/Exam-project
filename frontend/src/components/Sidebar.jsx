import React from 'react';
import { NavLink } from 'react-router-dom';
import { LogOut, X } from 'lucide-react';
import tceEmblem from '../assets/tce-emblem.png';

export default function Sidebar({
  navItems,
  roleLabel,
  onLogout,
  mobileOpen,
  onCloseMobile,
}) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 max-w-[85vw] lg:w-60 bg-white border-r border-tce-border flex flex-col shrink-0 transition-transform duration-200 lg:translate-x-0 no-print ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="px-4 py-3.5 border-b border-tce-border bg-tce-surface/60 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={tceEmblem}
              alt="Thiagarajar College of Engineering Emblem"
              className="w-9 h-9 object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-heading font-bold text-tce-maroon leading-tight truncate">
                TCE EXAM PORTAL
              </p>
              <p className="text-[10px] font-medium text-tce-blue truncate">{roleLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded text-tce-muted hover:text-tce-charcoal hover:bg-tce-surface"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onCloseMobile}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-2.5 px-3 min-h-[40px] py-2 rounded text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-tce-maroon text-white shadow-sm'
                      : 'text-tce-charcoal hover:bg-tce-blue-tint hover:text-tce-blue'
                  }`
                }
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 text-amber-800">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Prototype Footer + Logout */}
        <div className="p-2.5 border-t border-tce-border space-y-2 bg-tce-surface/50">
          <div className="px-2 py-1.5 rounded bg-white border border-tce-border text-[10px] text-tce-muted leading-snug">
            <span className="font-semibold text-tce-blue">Academic Prototype:</span> Thiagarajar
            College of Engineering, Madurai.
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded text-xs font-medium text-tce-maroon hover:bg-tce-maroon-tint transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
