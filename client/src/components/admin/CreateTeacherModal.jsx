import React, { useState, useEffect } from 'react';
import { createTeacher } from '../../services/adminService';
import {
  X,
  UserPlus,
  Mail,
  User,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RefreshCw
} from 'lucide-react';

const PASSWORD_REQUIREMENTS = [
  { id: 'length', label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { id: 'upper', label: 'At least 1 uppercase letter (A-Z)', test: (p) => /[A-Z]/.test(p) },
  { id: 'lower', label: 'At least 1 lowercase letter (a-z)', test: (p) => /[a-z]/.test(p) },
  { id: 'number', label: 'At least 1 number (0-9)', test: (p) => /\d/.test(p) },
  {
    id: 'special',
    label: 'At least 1 special character (!@#$%^&*...)',
    test: (p) => /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(p)
  }
];

export const CreateTeacherModal = ({ isOpen, onClose, onSuccess }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setError(null);
      setLoading(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isPasswordValid = PASSWORD_REQUIREMENTS.every((req) => req.test(password));
  const isNameValid = name.trim().length >= 2 && name.trim().length <= 100;
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const isConfirmValid = password === confirmPassword && confirmPassword.length > 0;
  const isFormValid = isNameValid && isEmailValid && isPasswordValid && isConfirmValid;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isFormValid || loading) return;

    setLoading(true);
    setError(null);

    try {
      const res = await createTeacher({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password
      });

      onSuccess?.(res.teacher || { name: name.trim(), email: email.trim().toLowerCase() });
      onClose();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Failed to create teacher account. Please check your network and retry.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-primary/60 backdrop-blur-xs transition-opacity duration-200"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-teacher-title"
    >
      <div
        className="bg-brand-surface rounded-2xl shadow-2xl border border-purple-100 w-full max-w-lg flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150 max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-brand-primary px-6 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center border border-white/10">
              <UserPlus className="w-4 h-4 text-brand-accent" />
            </div>
            <div>
              <h3 id="create-teacher-title" className="text-base font-bold text-white tracking-tight">
                Create Faculty Account
              </h3>
              <p className="text-xs text-purple-200">
                Provision a verified teacher with full examination rights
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-semantic-danger flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Full Name */}
          <div>
            <label htmlFor="teacher-name" className="block text-xs font-bold text-brand-text mb-1">
              Faculty Full Name <span className="text-semantic-danger">*</span>
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="teacher-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Dr. Eleanor Vance"
                className="w-full pl-9 pr-3 py-2.5 text-xs text-brand-text bg-purple-50/50 border border-purple-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-secondary"
                maxLength={100}
              />
            </div>
          </div>

          {/* Email Address */}
          <div>
            <label htmlFor="teacher-email" className="block text-xs font-bold text-brand-text mb-1">
              Institutional Email <span className="text-semantic-danger">*</span>
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="teacher-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="faculty@oeps.edu"
                className="w-full pl-9 pr-3 py-2.5 text-xs text-brand-text bg-purple-50/50 border border-purple-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-secondary"
                maxLength={150}
              />
            </div>
          </div>

          {/* Password */}
          <div>
            <label
              htmlFor="teacher-password"
              className="block text-xs font-bold text-brand-text mb-1"
            >
              Temporary Password <span className="text-semantic-danger">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="teacher-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="StrongPassword@123"
                className="w-full pl-9 pr-9 py-2.5 text-xs text-brand-text bg-purple-50/50 border border-purple-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-secondary"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-brand-text transition cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* Password Validation Checklist */}
            <div className="mt-2.5 p-3 rounded-xl bg-purple-50/60 border border-purple-100 space-y-1.5">
              <p className="text-[11px] font-bold text-gray-500 mb-1">Password Requirements:</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
                {PASSWORD_REQUIREMENTS.map((req) => {
                  const passed = req.test(password);
                  return (
                    <div
                      key={req.id}
                      className={`flex items-center space-x-1.5 ${
                        passed ? 'text-semantic-success font-semibold' : 'text-gray-400'
                      }`}
                    >
                      {passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 shrink-0 text-gray-300" />
                      )}
                      <span>{req.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Confirm Password */}
          <div>
            <label
              htmlFor="teacher-confirm"
              className="block text-xs font-bold text-brand-text mb-1"
            >
              Confirm Password <span className="text-semantic-danger">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="teacher-confirm"
                type={showPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-type password"
                className="w-full pl-9 pr-3 py-2.5 text-xs text-brand-text bg-purple-50/50 border border-purple-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-secondary"
              />
            </div>
            {confirmPassword && !isConfirmValid && (
              <p className="text-[11px] text-semantic-danger mt-1 font-semibold">
                Passwords do not match.
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-purple-100">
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
              disabled={!isFormValid || loading}
              className="inline-flex items-center space-x-2 px-5 py-2.5 bg-brand-secondary hover:bg-opacity-95 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-sm"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Provisioning Account...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Create Teacher</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateTeacherModal;
