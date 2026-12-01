import React from 'react';
import { Clock, User, ShieldCheck, CheckCircle2 } from 'lucide-react';

export const ActivityFeed = ({ title, items = [], type = 'generic', emptyMessage = 'No recent activity recorded.' }) => {
  const getStatusBadge = (status) => {
    switch (status) {
      case 'active':
      case 'approved':
      case 'evaluated':
        return 'bg-emerald-50 text-semantic-success border-emerald-200';
      case 'pending':
        return 'bg-amber-50 text-semantic-warning border-amber-200';
      case 'rejected':
      case 'suspended':
        return 'bg-red-50 text-semantic-danger border-red-200';
      default:
        return 'bg-gray-100 text-gray-600 border-gray-200';
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="bg-brand-surface rounded-2xl p-6 border border-purple-100 shadow-xs flex flex-col h-full">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base font-bold text-brand-primary">{title}</h3>
        <span className="text-xs text-gray-400 font-medium">{items.length} items</span>
      </div>

      <div className="flex-1 overflow-y-auto space-y-3">
        {items.length === 0 ? (
          <div className="text-center py-8 text-xs text-gray-400">
            {emptyMessage}
          </div>
        ) : (
          items.map((item, idx) => {
            if (type === 'registrations') {
              return (
                <div
                  key={item.id || idx}
                  className="flex items-center justify-between p-3 rounded-xl bg-purple-50/40 border border-purple-50"
                >
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 rounded-full bg-brand-primary/10 flex items-center justify-center text-brand-primary text-xs font-bold">
                      {item.name ? item.name[0].toUpperCase() : 'U'}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-brand-text">{item.name}</div>
                      <div className="text-[11px] text-gray-400">{item.email}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border capitalize ${getStatusBadge(
                        item.status
                      )}`}
                    >
                      {item.status}
                    </span>
                    <div className="text-[10px] text-gray-400 mt-1">{formatDate(item.created_at)}</div>
                  </div>
                </div>
              );
            }

            if (type === 'verifications') {
              return (
                <div
                  key={item.id || idx}
                  className="flex items-center justify-between p-3 rounded-xl bg-purple-50/40 border border-purple-50"
                >
                  <div className="flex items-center space-x-3">
                    <ShieldCheck className="w-5 h-5 text-brand-secondary shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-brand-text">
                        {item.student_name || `Student #${item.student_id}`}
                      </div>
                      <div className="text-[11px] text-gray-400">{item.student_email}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border capitalize ${getStatusBadge(
                        item.status
                      )}`}
                    >
                      {item.status}
                    </span>
                    <div className="text-[10px] text-gray-400 mt-1">{formatDate(item.updated_at)}</div>
                  </div>
                </div>
              );
            }

            if (type === 'submissions') {
              return (
                <div
                  key={item.id || item.attempt_id || idx}
                  className="flex items-center justify-between p-3 rounded-xl bg-purple-50/40 border border-purple-50"
                >
                  <div className="flex items-center space-x-3">
                    <CheckCircle2 className="w-5 h-5 text-semantic-success shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-brand-text">{item.exam_title}</div>
                      <div className="text-[11px] text-gray-400">
                        Candidate: {item.student_name}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border capitalize ${getStatusBadge(
                        item.status
                      )}`}
                    >
                      {item.status}
                    </span>
                    <div className="text-[10px] text-gray-400 mt-1">
                      {formatDate(item.submitted_at)}
                    </div>
                  </div>
                </div>
              );
            }

            return null;
          })
        )}
      </div>
    </div>
  );
};

export default ActivityFeed;
