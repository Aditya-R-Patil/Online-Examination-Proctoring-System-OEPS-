import React from 'react';
import { Clock, Award, User, ArrowRight, Play } from 'lucide-react';

export const ExamCard = ({ exam, type = 'upcoming', onEnter }) => {
  const formatTimeWindow = (start, end) => {
    if (!start) return '';
    const startDate = new Date(start);
    const endDate = end ? new Date(end) : null;
    return `${startDate.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric'
    })} • ${startDate.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    })}${endDate ? ` - ${endDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`;
  };

  return (
    <div
      className={`rounded-2xl p-5 border transition ${
        type === 'ongoing'
          ? 'bg-brand-surface border-brand-secondary shadow-md ring-1 ring-brand-secondary/20'
          : 'bg-brand-surface border-purple-100 shadow-xs hover:border-purple-200'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-50 text-brand-secondary border border-purple-100">
              {exam.subject}
            </span>
            {type === 'ongoing' && (
              <span className="inline-flex items-center space-x-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-semantic-success border border-emerald-200 animate-pulse">
                <span className="w-1.5 h-1.5 rounded-full bg-semantic-success"></span>
                <span>Active Window</span>
              </span>
            )}
          </div>
          <h4 className="text-base font-bold text-brand-primary mt-2">{exam.title}</h4>
        </div>

        {type === 'ongoing' && (
          <button
            onClick={() => onEnter && onEnter(exam)}
            className="inline-flex items-center space-x-1.5 px-4 py-2 bg-brand-secondary hover:bg-opacity-95 text-white text-xs font-bold rounded-xl shadow-sm transition shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Enter Exam</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-4 pt-4 border-t border-purple-50 text-xs text-gray-500">
        <div className="flex items-center space-x-1.5">
          <Clock className="w-4 h-4 text-gray-400 shrink-0" />
          <span>{exam.duration_minutes} Minutes</span>
        </div>
        <div className="flex items-center space-x-1.5">
          <Award className="w-4 h-4 text-gray-400 shrink-0" />
          <span>Pass: {exam.passing_marks} / {exam.total_marks}</span>
        </div>
        {exam.teacher_name && (
          <div className="flex items-center space-x-1.5 col-span-2 sm:col-span-1">
            <User className="w-4 h-4 text-gray-400 shrink-0" />
            <span className="truncate">Faculty: {exam.teacher_name}</span>
          </div>
        )}
      </div>

      <div className="mt-3 text-[11px] text-gray-400 font-medium">
        Schedule: {formatTimeWindow(exam.start_time, exam.end_time)}
      </div>
    </div>
  );
};

export default ExamCard;
