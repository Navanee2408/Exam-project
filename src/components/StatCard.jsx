import React from 'react';

const ACCENT_MAP = {
  maroon: 'border-t-tce-maroon text-tce-maroon bg-tce-maroon-tint',
  blue: 'border-t-tce-blue text-tce-blue bg-tce-blue-tint',
  green: 'border-t-tce-green text-tce-green bg-tce-green-tint',
  purple: 'border-t-tce-purple text-tce-purple bg-tce-purple-tint',
  amber: 'border-t-amber-600 text-amber-700 bg-amber-50',
  gray: 'border-t-gray-500 text-gray-700 bg-gray-100',
};

export default function StatCard({ title, value, subtitle, icon: Icon, accent = 'blue' }) {
  const accentStyle = ACCENT_MAP[accent] || ACCENT_MAP.blue;
  const [borderTop, iconText, iconBg] = accentStyle.split(' ');

  return (
    <div
      className={`bg-white border border-tce-border border-t-[3px] ${borderTop} rounded-md shadow-card px-3.5 py-3 flex items-center justify-between gap-3`}
    >
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-tce-muted truncate">
          {title}
        </p>
        <p className="text-xl font-heading font-bold text-tce-charcoal mt-0.5 leading-tight">
          {value}
        </p>
        {subtitle && <p className="text-[11px] text-tce-muted mt-0.5 truncate">{subtitle}</p>}
      </div>
      {Icon && (
        <div className={`w-9 h-9 rounded-md ${iconBg} flex items-center justify-center shrink-0`}>
          <Icon className={`w-4.5 h-4.5 ${iconText}`} />
        </div>
      )}
    </div>
  );
}
