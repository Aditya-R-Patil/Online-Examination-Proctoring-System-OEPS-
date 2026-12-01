import React from 'react';

export const StatCard = ({
  title,
  value,
  icon: Icon,
  subtitle,
  badgeText,
  badgeType = 'default'
}) => {
  const badgeClasses = {
    success: 'bg-emerald-50 text-semantic-success border-emerald-200',
    warning: 'bg-amber-50 text-semantic-warning border-amber-200',
    danger: 'bg-red-50 text-semantic-danger border-red-200',
    info: 'bg-purple-50 text-brand-secondary border-purple-200',
    default: 'bg-gray-100 text-gray-600 border-gray-200'
  }[badgeType] || 'bg-gray-100 text-gray-600 border-gray-200';

  return (
    <div className="bg-brand-surface rounded-2xl p-6 border border-purple-100 shadow-xs hover:shadow-sm transition">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
          {title}
        </span>
        {Icon && (
          <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-brand-secondary">
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>

      <div className="flex items-baseline space-x-2">
        <span className="text-3xl font-extrabold text-brand-primary tracking-tight">
          {value !== undefined && value !== null ? value : 0}
        </span>
        {badgeText && (
          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${badgeClasses}`}
          >
            {badgeText}
          </span>
        )}
      </div>

      {subtitle && (
        <p className="text-xs text-gray-400 mt-2 font-medium">
          {subtitle}
        </p>
      )}
    </div>
  );
};

export default StatCard;
