import React, { useState, useEffect } from 'react';
import { rejectVerification } from '../../services/adminService';
import { X, AlertTriangle, Send, RefreshCw } from 'lucide-react';

const COMMON_REASONS = [
  'College ID card is blurred, incomplete, or unreadable.',
  'ID has expired or does not display an active academic year.',
  'Document name does not match the registered candidate name.',
  'Uploaded document is not an official institutional ID card.'
];

/**
 * RejectVerificationModal
 * Modal allowing Administrator to provide an explicit reason and reject a pending student ID.
 */
const RejectVerificationModal = ({
  isOpen,
  onClose,
  studentId,
  studentName,
  studentEmail,
  onSuccess
}) => {
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setError(null);
      setLoading(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const trimmed = reason.trim();
  const isValidLength = trimmed.length >= 5 && trimmed.length <= 500;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isValidLength || loading) return;

    setLoading(true);
    setError(null);

    try {
      await rejectVerification(studentId, trimmed);
      onSuccess?.(studentId, trimmed);
      onClose();
    } catch (err) {
      if (err.response?.status === 409) {
        setError(
          err.response.data?.message ||
            'This verification record has already been reviewed or modified by another administrator.'
        );
      } else {
        setError(
          err.response?.data?.message ||
            'Failed to submit verification rejection. Please check your network and retry.'
        );
      }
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
      aria-labelledby="reject-modal-title"
    >
      <div
        className="bg-brand-surface rounded-2xl shadow-2xl border border-purple-100 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-semantic-danger px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <AlertTriangle className="w-5 h-5 text-white" />
            <h3 id="reject-modal-title" className="text-base font-bold">
              Reject Student Verification
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-white/20 rounded-lg text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="bg-purple-50/60 rounded-xl p-3 border border-purple-100 text-xs">
            <p className="text-gray-500 font-medium">Candidate to be rejected:</p>
            <p className="text-sm font-bold text-brand-primary mt-0.5">
              {studentName} <span className="font-normal text-gray-500">({studentEmail})</span>
            </p>
            <p className="text-xs text-gray-400 mt-0.5">Student ID: #{studentId}</p>
          </div>

          <div>
            <label
              htmlFor="rejection-reason"
              className="block text-xs font-bold text-brand-text mb-1"
            >
              Rejection Reason <span className="text-semantic-danger">*</span>
            </label>
            <p className="text-xs text-gray-500 mb-2">
              This message will be shown to the student so they can correct and re-upload their document.
            </p>

            {/* Quick Reason Suggestions */}
            <div className="space-y-1.5 mb-3">
              <span className="text-[11px] font-semibold text-gray-400">Quick suggestions:</span>
              <div className="flex flex-wrap gap-1.5">
                {COMMON_REASONS.map((preset, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setReason(preset)}
                    className="text-[11px] bg-purple-50 hover:bg-purple-100 text-brand-secondary border border-purple-100 rounded-lg px-2 py-1 text-left transition cursor-pointer"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              id="rejection-reason"
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain clearly why this ID card cannot be verified..."
              className="w-full text-xs text-brand-text bg-white border border-purple-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-brand-secondary resize-none"
              maxLength={500}
            />

            <div className="flex items-center justify-between text-[11px] text-gray-400 mt-1">
              <span>Minimum 5 characters required</span>
              <span
                className={
                  trimmed.length < 5
                    ? 'text-gray-400'
                    : trimmed.length > 500
                    ? 'text-semantic-danger font-bold'
                    : 'text-brand-secondary font-semibold'
                }
              >
                {trimmed.length} / 500
              </span>
            </div>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-semantic-danger flex items-start space-x-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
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
              type="submit"
              disabled={!isValidLength || loading}
              className="inline-flex items-center space-x-2 px-5 py-2.5 bg-semantic-danger hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-sm"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Reject Verification</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default RejectVerificationModal;
