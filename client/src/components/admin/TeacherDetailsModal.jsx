import React, { useState, useEffect } from 'react';
import { getTeacherDetails } from '../../services/adminService';
import {
  X,
  UserCheck,
  Mail,
  Calendar,
  BookOpen,
  Users,
  Clock,
  ShieldCheck,
  AlertCircle,
  RefreshCw
} from 'lucide-react';

export const TeacherDetailsModal = ({ isOpen, onClose, teacherId }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOpen && teacherId) {
      setLoading(true);
      setError(null);
      getTeacherDetails(teacherId)
        .then((res) => {
          setData(res.teacher);
          setLoading(false);
        })
        .catch((err) => {
          setError(
            err.response?.data?.message || 'Failed to load teacher account details. Please retry.'
          );
          setLoading(false);
        });
    } else {
      setData(null);
      setError(null);
    }
  }, [isOpen, teacherId]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-primary/60 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="teacher-details-title"
    >
      <div
        className="bg-brand-surface rounded-2xl shadow-2xl border border-purple-100 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-brand-primary px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center border border-white/10">
              <UserCheck className="w-4 h-4 text-brand-accent" />
            </div>
            <div>
              <h3 id="teacher-details-title" className="text-base font-bold text-white tracking-tight">
                Faculty Profile Details
              </h3>
              <p className="text-xs text-purple-200">
                Institutional Instructor Record &bull; ID: #{teacherId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-white/15 rounded-lg text-purple-200 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6">
          {loading && (
            <div className="py-12 flex flex-col items-center justify-center space-y-3">
              <RefreshCw className="w-7 h-7 text-brand-secondary animate-spin" />
              <p className="text-xs font-semibold text-gray-500">Loading faculty profile...</p>
            </div>
          )}

          {error && !loading && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-semantic-danger flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setError(null);
                  getTeacherDetails(teacherId)
                    .then((res) => {
                      setData(res.teacher);
                      setLoading(false);
                    })
                    .catch((err) => {
                      setError(err.response?.data?.message || 'Failed to retry.');
                      setLoading(false);
                    });
                }}
                className="font-bold underline cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {!loading && !error && data && (
            <div className="space-y-4">
              {/* Profile Card Header */}
              <div className="flex items-center space-x-3.5 p-3.5 bg-purple-50/60 rounded-xl border border-purple-100">
                <div className="w-12 h-12 rounded-full bg-brand-secondary text-white font-bold text-lg flex items-center justify-center shadow-xs">
                  {data.name ? data.name.charAt(0).toUpperCase() : 'T'}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-brand-primary">{data.name}</h4>
                  <div className="flex items-center space-x-1.5 text-xs text-gray-500 mt-0.5">
                    <Mail className="w-3.5 h-3.5" />
                    <span>{data.email}</span>
                  </div>
                  <div className="mt-1 flex items-center space-x-2">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        data.status === 'active'
                          ? 'bg-green-50 text-semantic-success border border-green-200'
                          : 'bg-red-50 text-semantic-danger border border-red-200'
                      }`}
                    >
                      {data.status === 'active' ? '● Active Faculty' : '● Suspended'}
                    </span>
                    <span className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">
                      Role: {data.role}
                    </span>
                  </div>
                </div>
              </div>

              {/* Statistics Metrics Cards */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-purple-50/40 p-3.5 rounded-xl border border-purple-100 text-center">
                  <BookOpen className="w-5 h-5 text-brand-secondary mx-auto mb-1" />
                  <div className="text-lg font-bold text-brand-primary">
                    {data.total_exams ?? 0}
                  </div>
                  <p className="text-[11px] text-gray-500 font-medium">Exams Authored</p>
                </div>
                <div className="bg-purple-50/40 p-3.5 rounded-xl border border-purple-100 text-center">
                  <Users className="w-5 h-5 text-brand-secondary mx-auto mb-1" />
                  <div className="text-lg font-bold text-brand-primary">
                    {data.total_students ?? 0}
                  </div>
                  <p className="text-[11px] text-gray-500 font-medium">Students Tested</p>
                </div>
              </div>

              {/* Account Metadata List */}
              <div className="bg-white rounded-xl border border-purple-100 divide-y divide-purple-50 text-xs">
                <div className="flex items-center justify-between p-3">
                  <span className="text-gray-500 flex items-center space-x-1.5">
                    <Calendar className="w-3.5 h-3.5 text-gray-400" />
                    <span>Account Created</span>
                  </span>
                  <span className="font-semibold text-brand-primary">
                    {data.created_at ? new Date(data.created_at).toLocaleString() : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3">
                  <span className="text-gray-500 flex items-center space-x-1.5">
                    <Clock className="w-3.5 h-3.5 text-gray-400" />
                    <span>Last Updated</span>
                  </span>
                  <span className="font-semibold text-brand-primary">
                    {data.updated_at ? new Date(data.updated_at).toLocaleString() : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3">
                  <span className="text-gray-500 flex items-center space-x-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-gray-400" />
                    <span>Security Verification</span>
                  </span>
                  <span className="font-semibold text-semantic-success">
                    RBAC Enforced (Admin Scoped)
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Footer Action */}
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-purple-100 hover:bg-purple-200 text-brand-text font-bold text-xs rounded-xl transition cursor-pointer"
            >
              Close Details
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TeacherDetailsModal;
