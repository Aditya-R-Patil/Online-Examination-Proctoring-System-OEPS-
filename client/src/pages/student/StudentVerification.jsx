import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { uploadCollegeId, getVerificationStatus } from '../../services/verificationService';
import {
  UploadCloud,
  FileCheck2,
  FileText,
  AlertCircle,
  Clock,
  CheckCircle,
  RefreshCw,
  LogOut,
  X,
  File,
  ShieldAlert,
  ArrowRight
} from 'lucide-react';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.pdf'];

export const StudentVerification = () => {
  const navigate = useNavigate();
  const { user, logout, markStudentActive } = useAuth();

  const [statusData, setStatusData] = useState(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [statusError, setStatusError] = useState(null);

  // Upload & File Selection State
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState(null);
  const [uploadSuccessMessage, setUploadSuccessMessage] = useState(null);

  const fileInputRef = useRef(null);
  const previewUrlRef = useRef(null);

  // Safely update previewUrl and track ref for cleanup
  const updatePreviewUrl = (url) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = url;
    setPreviewUrl(url);
  };

  // Cleanup preview URL on component unmount
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  // Polls/fetches verification status
  const checkStatus = useCallback(async () => {
    setLoadingStatus(true);
    setStatusError(null);
    try {
      const data = await getVerificationStatus();
      setStatusData(data);

      // Transition student once approved
      if (data.status === 'approved') {
        markStudentActive();
        navigate('/student/dashboard', { replace: true });
      }
    } catch (err) {
      setStatusError(
        err.response?.data?.message || 'Failed to retrieve verification status. Please retry.'
      );
    } finally {
      setLoadingStatus(false);
    }
  }, [markStudentActive, navigate]);

  // Set up polling interval with single instance and clean teardown
  useEffect(() => {
    checkStatus();

    const intervalId = setInterval(() => {
      checkStatus();
    }, 10000);

    return () => {
      clearInterval(intervalId);
    };
  }, [checkStatus]);

  // Client-side file validation
  const validateFile = (file) => {
    if (!file) return 'Please select a file to upload.';

    // Check size limit (5 MB)
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return `File size (${(file.size / (1024 * 1024)).toFixed(
        2
      )} MB) exceeds the maximum allowed limit of 5 MB.`;
    }

    // Check extension
    const fileName = file.name || '';
    const ext = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      return 'Unsupported file format. Please upload a JPEG (.jpg, .jpeg), PNG (.png), or PDF (.pdf) file.';
    }

    // Check MIME type
    if (file.type && !ALLOWED_MIME_TYPES.includes(file.type)) {
      return 'Invalid file MIME type. Only JPEG, PNG, and PDF documents are permitted.';
    }

    return null;
  };

  const handleFileSelect = (file) => {
    setUploadError(null);
    setUploadSuccessMessage(null);

    const validationErr = validateFile(file);
    if (validationErr) {
      setUploadError(validationErr);
      setSelectedFile(null);
      updatePreviewUrl(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setSelectedFile(file);

    // Create object URL for preview if image
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      updatePreviewUrl(url);
    } else {
      updatePreviewUrl(null); // PDF represented with icon
    }
  };

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    if (file) handleFileSelect(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelect(file);
  };

  const handleClearSelection = () => {
    setSelectedFile(null);
    updatePreviewUrl(null);
    setUploadError(null);
    setUploadProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError('Please select or drop a valid file before uploading.');
      return;
    }

    const validationErr = validateFile(selectedFile);
    if (validationErr) {
      setUploadError(validationErr);
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setUploadProgress(0);

    try {
      const response = await uploadCollegeId(selectedFile, (progressEvent) => {
        if (progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setUploadProgress(percent);
        }
      });

      setUploadSuccessMessage(
        response.message || 'College ID uploaded successfully. Verification is pending review.'
      );
      handleClearSelection();
      await checkStatus();
    } catch (err) {
      setUploadError(
        err.response?.data?.message ||
          'Upload failed. Please ensure the document is a valid JPEG, PNG, or PDF under 5 MB.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  const renderStatusBanner = () => {
    if (loadingStatus && !statusData) {
      return (
        <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 text-xs text-brand-primary flex items-center space-x-3 mb-6">
          <RefreshCw className="w-4 h-4 text-brand-secondary shrink-0 animate-spin" />
          <span className="font-medium">Retrieving verification status...</span>
        </div>
      );
    }

    if (!statusData) return null;

    if (statusData.status === 'not_uploaded') {
      return (
        <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 text-xs text-brand-primary flex items-start space-x-3 mb-6">
          <FileText className="w-5 h-5 text-brand-secondary shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Identity Verification Required</span>
            <p className="text-gray-600 mt-0.5">
              Please submit a clear image or scan of your institutional student ID card. Your account will be activated once an administrator approves your document.
            </p>
          </div>
        </div>
      );
    }

    if (statusData.status === 'pending') {
      return (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-semantic-warning flex items-start space-x-3 mb-6">
          <Clock className="w-5 h-5 text-semantic-warning shrink-0 mt-0.5 animate-pulse" />
          <div>
            <span className="font-bold">Document Submitted — Verification Pending</span>
            <p className="text-gray-700 mt-0.5">
              Your college ID is currently queued for manual administrator review. This screen automatically polls for review updates every 10 seconds.
            </p>
            {statusData.submitted_at && (
              <div className="text-[11px] text-gray-500 mt-1">
                Submitted at: {new Date(statusData.submitted_at).toLocaleString()}
              </div>
            )}
          </div>
        </div>
      );
    }

    if (statusData.status === 'rejected') {
      return (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-semantic-danger flex items-start space-x-3 mb-6">
          <AlertCircle className="w-5 h-5 text-semantic-danger shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Verification Rejected by Administrator</span>
            <p className="text-gray-700 mt-0.5">
              Your previous submission could not be verified. Please review the feedback below and upload a clear, legible replacement document.
            </p>
            {statusData.rejection_reason && (
              <div className="mt-2 p-2.5 bg-white/80 rounded-lg border border-red-200 text-red-900 font-semibold">
                Reason: {statusData.rejection_reason}
              </div>
            )}
          </div>
        </div>
      );
    }

    if (statusData.status === 'approved') {
      return (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-semantic-success flex items-start space-x-3 mb-6">
          <CheckCircle className="w-5 h-5 text-semantic-success shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Verification Approved!</span>
            <p className="text-gray-700 mt-0.5">
              Your institutional ID has been approved by an administrator. Redirecting to your dashboard...
            </p>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-2xl">
        {/* Header */}
        <div className="text-center mb-6">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-brand-primary flex items-center justify-center text-white font-bold text-2xl shadow-lg border border-purple-200">
            O
          </div>
          <h2 className="mt-4 text-2xl font-bold tracking-tight text-brand-primary">
            Student Identity Verification
          </h2>
          <p className="mt-1 text-xs text-gray-500">
            Institutional Candidate:{' '}
            <span className="font-semibold text-brand-text">
              {user?.name || user?.email}
            </span>
          </p>
        </div>

        {/* Main Card */}
        <div className="bg-brand-surface py-8 px-6 shadow-sm rounded-2xl border border-purple-100 sm:px-10">
          {renderStatusBanner()}

          {statusError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-semantic-danger flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{statusError}</span>
              </div>
              <button
                type="button"
                onClick={checkStatus}
                className="shrink-0 ml-2 px-2.5 py-1 text-xs font-semibold text-brand-primary bg-white rounded border border-red-200 hover:bg-red-50 transition cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {uploadError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-semantic-danger flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}

          {uploadSuccessMessage && (
            <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-semantic-success flex items-center space-x-2">
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>{uploadSuccessMessage}</span>
            </div>
          )}

          {statusData?.status === 'approved' ? (
            <div className="py-8 text-center space-y-4">
              <div className="mx-auto w-16 h-16 rounded-full bg-emerald-100 text-semantic-success flex items-center justify-center">
                <CheckCircle className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-base font-bold text-brand-primary">Student Account Verified</h3>
                <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
                  Your identity document has been approved by the administrator. You now have full access to exams and student services.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  markStudentActive();
                  navigate('/student/dashboard', { replace: true });
                }}
                className="inline-flex items-center space-x-2 py-2.5 px-6 rounded-xl shadow text-sm font-bold text-white bg-brand-secondary hover:bg-opacity-95 transition cursor-pointer"
              >
                <span>Enter Student Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            /* Upload Form */
            <form onSubmit={handleUploadSubmit} className="space-y-6">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-brand-text mb-2">
                  {statusData?.status === 'rejected'
                    ? 'Upload Replacement College ID'
                    : statusData?.status === 'pending'
                    ? 'Re-upload / Update College ID'
                    : 'Upload Student ID Card'}
                </label>

                {/* Drag and Drop Zone */}
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition ${
                    isDragging
                      ? 'border-brand-secondary bg-purple-50/70 scale-[1.01]'
                      : 'border-purple-200 hover:border-brand-secondary bg-brand-bg/40'
                  }`}
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileInputChange}
                    accept=".jpg,.jpeg,.png,.pdf"
                    className="hidden"
                  />

                  <div className="mx-auto w-12 h-12 rounded-xl bg-purple-100 text-brand-secondary flex items-center justify-center mb-3">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <div className="text-sm font-bold text-brand-primary">
                    Click to select a file or drag and drop here
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Accepted formats: JPEG, PNG, or PDF (Strictly max 5 MB)
                  </p>
                </div>
              </div>

              {/* Selected File Preview Box */}
              {selectedFile && (
                <div className="p-4 rounded-xl bg-purple-50/50 border border-purple-200 flex items-center justify-between">
                  <div className="flex items-center space-x-3 overflow-hidden">
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt="ID Preview"
                        className="w-12 h-12 object-cover rounded-lg border border-purple-200 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-purple-100 text-brand-secondary flex items-center justify-center shrink-0">
                        <File className="w-6 h-6" />
                      </div>
                    )}
                    <div className="overflow-hidden">
                      <div className="text-xs font-bold text-brand-text truncate">
                        {selectedFile.name}
                      </div>
                      <div className="text-[11px] text-gray-400">
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB &bull;{' '}
                        {selectedFile.type || 'Document'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleClearSelection}
                    disabled={isUploading}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-semantic-danger hover:bg-red-50 transition"
                    title="Remove selected file"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Upload Progress Bar */}
              {isUploading && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold text-brand-text">
                    <span>Uploading document...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-purple-100 overflow-hidden">
                    <div
                      className="h-full bg-brand-secondary transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    ></div>
                  </div>
                </div>
              )}

              {/* Submit Action */}
              <button
                type="submit"
                disabled={!selectedFile || isUploading}
                className="w-full flex justify-center items-center space-x-2 py-3 px-4 rounded-xl shadow text-sm font-bold text-white bg-brand-secondary hover:bg-opacity-95 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-secondary transition disabled:opacity-50 cursor-pointer"
              >
                {isUploading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Processing &amp; Validating Upload...</span>
                  </>
                ) : (
                  <>
                    <FileCheck2 className="w-4 h-4" />
                    <span>
                      {statusData?.status === 'rejected'
                        ? 'Submit Replacement Document'
                        : statusData?.status === 'pending'
                        ? 'Update Uploaded Document'
                        : 'Submit for Verification'}
                    </span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* Footer Controls */}
          <div className="mt-8 pt-6 border-t border-purple-100 flex items-center justify-between">
            <button
              onClick={checkStatus}
              disabled={loadingStatus}
              className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-semibold text-brand-secondary bg-purple-50 hover:bg-purple-100 rounded-lg border border-purple-200 transition disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
              <span>Check Review Status</span>
            </button>

            <button
              onClick={logout}
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-medium text-gray-600 hover:text-semantic-danger hover:bg-red-50 rounded-lg border border-gray-200 hover:border-red-200 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Security Note */}
        <div className="mt-6 text-center text-xs text-gray-400">
          Strictly protected with binary magic-byte detection, UUIDv4 storage, and failure-safe replacement.
        </div>
      </div>
    </div>
  );
};

export default StudentVerification;
