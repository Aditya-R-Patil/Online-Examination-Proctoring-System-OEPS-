import React, { useState } from 'react';
import { updateTeacherStatus } from '../../services/adminService';
import { X, AlertTriangle, ShieldCheck, ShieldAlert, RefreshCw } from 'lucide-react';

export const TeacherStatusModal = ({ isOpen, onClose, teacher, onSuccess }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen || !teacher) return null;

  const isCurrentActive = teacher.status === 'active';
  const targetStatus = isCurrentActive ? 'suspended' : 'active';

  const handleConfirm = async () => {
    setLoading(true);
    setError(null);
    try {
      await updateTeacherStatus(teacher.id, targetStatus);
      onSuccess?.(teacher.id, targetStatus);
      onClose();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          `Failed to ${isCurrentActive ? 'suspend' : 'activate'} teacher account. Please retry.`
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-primary/60 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
    >
      <div
        className="bg-brand-surface rounded-2xl shadow-2xl border border-purple-100 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`px-6 py-4 text-white flex items-center justify-between ${
            isCurrentActive ? 'bg-semantic-warning' : 'bg-semantic-success'
          }`}
        >
          <div className="flex items-center space-x-2.5">
            {isCurrentActive ? (
              <ShieldAlert className="w-5 h-5 text-white" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-white" />
            )}
            <div>
              <h3 id="status-modal-title" className="text-base font-bold">
                {isCurrentActive ? 'Suspend Faculty Account' : 'Activate Faculty Account'}
              </h3>
              <p className="text-xs text-white/80">Account Privilege State Modification</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-white/20 rounded-lg text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          <div className="bg-purple-50/60 rounded-xl p-3.5 border border-purple-100 text-xs">
            <p className="text-gray-500 font-medium">Instructor Account:</p>
            <p className="text-sm font-bold text-brand-primary mt-0.5">
              {teacher.name} <span className="font-normal text-gray-500">({teacher.email})</span>
            </p>
            <p className="text-xs text-gray-400 mt-0.5">Faculty ID: #{teacher.id}</p>
          </div>

          <div className="text-xs text-gray-700 space-y-2">
            {isCurrentActive ? (
              <>
                <p className="font-bold text-semantic-warning">
                  Are you sure you want to suspend this instructor?
                </p>
                <p className="text-gray-600">Suspending this account will immediately:</p>
                <ul className="list-disc pl-5 space-y-1 text-gray-600">
                  <li>Invalidate the instructor's active login session with HTTP 403.</li>
                  <li>Prevent access to create, edit, or grade proctored examinations.</li>
                  <li>Existing created exams and student submission records will remain safe.</li>
                </ul>
              </>
            ) : (
              <>
                <p className="font-bold text-semantic-success">
                  Restore instructor access privileges?
                </p>
                <p className="text-gray-600">
                  Activating this account will permit the teacher to log in immediately and resume configuring institutional examinations and proctoring controls.
                </p>
              </>
            )}
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-semantic-danger flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end space-x-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-xs font-bold text-gray-600 hover:bg-purple-50 rounded-xl transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={loading}
              className={`inline-flex items-center space-x-2 px-5 py-2.5 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-sm ${
                isCurrentActive
                  ? 'bg-semantic-warning hover:bg-amber-700'
                  : 'bg-semantic-success hover:bg-green-700'
              }`}
            >
              {loading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Updating Status...</span>
                </>
              ) : (
                <span>{isCurrentActive ? 'Suspend Instructor' : 'Activate Account'}</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TeacherStatusModal;
