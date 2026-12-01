import React, { useState, useEffect } from 'react';
import { deleteStudent } from '../../services/adminService';
import { Trash2, AlertOctagon, X, RefreshCw } from 'lucide-react';

/**
 * DeleteConfirmationModal
 * Enforces explicit administrator confirmation before permanently deleting
 * a student account and physically destroying their stored private documents.
 */
const DeleteConfirmationModal = ({
  isOpen,
  onClose,
  studentId,
  studentName,
  studentEmail,
  onSuccess
}) => {
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setConfirmed(false);
      setError(null);
      setLoading(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDelete = async () => {
    if (!confirmed || loading) return;

    setLoading(true);
    setError(null);

    try {
      await deleteStudent(studentId);
      onSuccess?.(studentId);
      onClose();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Failed to permanently delete student account. Please retry.'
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
      aria-labelledby="delete-modal-title"
    >
      <div
        className="bg-brand-surface rounded-2xl shadow-2xl border border-red-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-semantic-danger px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <AlertOctagon className="w-6 h-6 text-white shrink-0" />
            <div>
              <h3 id="delete-modal-title" className="text-base font-bold">
                Permanently Delete Student Account
              </h3>
              <p className="text-xs text-red-100">Permanent Physical & Database Deletion</p>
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
          <div className="bg-red-50/80 rounded-xl p-4 border border-red-200 text-xs">
            <p className="text-red-900 font-semibold mb-1">Target Account:</p>
            <p className="text-sm font-bold text-red-950">
              {studentName} <span className="font-normal text-red-700">({studentEmail})</span>
            </p>
            <p className="text-xs text-red-600 mt-0.5">Student ID: #{studentId}</p>
          </div>

          <div className="text-xs text-gray-700 space-y-2">
            <p className="font-bold text-semantic-danger">
              Warning: This operation is permanent and cannot be reversed.
            </p>
            <p>Executing this action will immediately:</p>
            <ul className="list-disc pl-5 space-y-1 text-gray-600">
              <li>Permanently delete the candidate's account and login credentials.</li>
              <li>Revoke all active sessions and authentication tokens.</li>
              <li>
                <strong>Physically remove and destroy all uploaded College ID files</strong> from the server disk.
              </li>
              <li>Purge all historical verification review entries for this candidate.</li>
            </ul>
          </div>

          {/* Explicit Confirmation Checkbox */}
          <div className="pt-2">
            <label className="flex items-start space-x-2.5 cursor-pointer select-none bg-purple-50/70 p-3 rounded-xl border border-purple-200">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded text-semantic-danger border-gray-300 focus:ring-semantic-danger cursor-pointer"
              />
              <span className="text-xs font-semibold text-brand-text">
                I understand that this candidate account and all associated private documents will be permanently and irreversibly destroyed.
              </span>
            </label>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-semantic-danger flex items-center space-x-2">
              <AlertOctagon className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end space-x-3 pt-3">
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
              onClick={handleDelete}
              disabled={!confirmed || loading}
              className="inline-flex items-center space-x-2 px-5 py-2.5 bg-semantic-danger hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-sm"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Deleting...</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Permanently Delete Student</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DeleteConfirmationModal;
