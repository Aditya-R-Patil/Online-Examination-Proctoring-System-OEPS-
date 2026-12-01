import React, { useState, useEffect } from 'react';
import { updateExamSchedule } from '../../services/teacherService';
import {
  X,
  Calendar,
  Clock,
  AlertCircle,
  CheckCircle,
  RefreshCw,
  Info
} from 'lucide-react';

export const EditScheduleModal = ({ isOpen, exam, onClose, onScheduleUpdated }) => {
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (exam) {
      setError(null);
      // Format to YYYY-MM-DDTHH:mm for datetime-local inputs
      if (exam.start_time) {
        const d = new Date(exam.start_time);
        setStartTime(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
      } else {
        setStartTime(new Date().toISOString().slice(0, 16));
      }

      if (exam.end_time) {
        const d = new Date(exam.end_time);
        setEndTime(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
      } else {
        const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
        setEndTime(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
      }

      setDurationMinutes(exam.duration_minutes || 60);
    }
  }, [exam]);

  if (!isOpen || !exam) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!startTime || !endTime || !durationMinutes) {
      setError('Please provide start time, end time, and duration.');
      return;
    }

    const start = new Date(startTime);
    const end = new Date(endTime);
    const duration = parseInt(durationMinutes, 10);

    if (start >= end) {
      setError('Exam start time must be earlier than the end time.');
      return;
    }

    if (duration < 1) {
      setError('Duration must be at least 1 minute.');
      return;
    }

    const windowMinutes = Math.floor((end.getTime() - start.getTime()) / (60 * 1000));
    if (duration > windowMinutes) {
      setError(`Duration (${duration} mins) cannot exceed the scheduled availability window (${windowMinutes} mins).`);
      return;
    }

    setLoading(true);
    try {
      const res = await updateExamSchedule(exam.id, {
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        duration_minutes: duration
      });

      if (onScheduleUpdated) {
        onScheduleUpdated(res.message || 'Schedule updated successfully.');
      }
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update schedule.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-purple-50 text-[#241044] rounded-2xl">
              <Calendar className="w-5 h-5 text-[#7655D9]" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-800">Edit Exam Schedule & Duration</h2>
              <p className="text-xs text-slate-400 truncate max-w-xs">{exam.title}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="p-3 bg-purple-50/60 rounded-xl border border-purple-100 text-[11px] text-[#241044] flex items-start space-x-2">
            <Info className="w-4 h-4 text-[#7655D9] shrink-0 mt-0.5" />
            <div>
              Active candidate attempts are protected. You cannot decrease duration below the elapsed time of students currently taking the exam.
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Start Date & Time
              </label>
              <input
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#7655D9]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                End Date & Time
              </label>
              <input
                type="datetime-local"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#7655D9]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Duration (Minutes)
            </label>
            <div className="relative">
              <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="number"
                min="1"
                max="1440"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                required
                className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#7655D9]"
                placeholder="e.g. 60"
              />
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Candidates will have up to this duration to complete questions once started within the schedule window.
            </p>
          </div>

          {/* Footer Controls */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-end space-x-2">
            <button
              type="button"
              disabled={loading}
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 bg-[#241044] hover:bg-[#1a0c33] text-white text-xs font-bold rounded-xl transition shadow flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving Schedule...</span>
                </>
              ) : (
                <>
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>Update Schedule</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditScheduleModal;
