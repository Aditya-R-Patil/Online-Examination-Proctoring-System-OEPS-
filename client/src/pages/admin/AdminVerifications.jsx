import React, { useState, useEffect, useCallback, useTransition } from 'react';
import {
  getVerifications,
  approveVerification
} from '../../services/adminService';
import DocumentViewerModal from '../../components/admin/DocumentViewerModal';
import RejectVerificationModal from '../../components/admin/RejectVerificationModal';
import DeleteConfirmationModal from '../../components/admin/DeleteConfirmationModal';
import {
  ShieldCheck,
  Search,
  RefreshCw,
  Eye,
  Check,
  XCircle,
  Trash2,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  FileText,
  AlertCircle,
  Calendar,
  X
} from 'lucide-react';

const STATUS_OPTIONS = [
  { value: '', label: 'All Verifications' },
  { value: 'pending', label: 'Pending Review' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' }
];

export const AdminVerifications = () => {
  const [, startTransition] = useTransition();

  // Data & Pagination
  const [verifications, setVerifications] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notification, setNotification] = useState(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [dateError, setDateError] = useState(null);

  // Per-row in-flight action state
  const [processingId, setProcessingId] = useState(null);

  // Modals state
  const [viewerModal, setViewerModal] = useState({
    isOpen: false,
    studentId: null,
    studentName: '',
    mimeType: ''
  });

  const [rejectModal, setRejectModal] = useState({
    isOpen: false,
    studentId: null,
    studentName: '',
    studentEmail: ''
  });

  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    studentId: null,
    studentName: '',
    studentEmail: ''
  });

  // Debounce search query changes (400ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPagination((prev) => ({ ...prev, page: 1 }));
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Date handlers with validation
  const handleDateFromChange = (e) => {
    const val = e.target.value;
    setDateFrom(val);
    if (dateTo && val && dateTo < val) {
      setDateError('Date To cannot be earlier than Date From.');
    } else {
      setDateError(null);
      setPagination((prev) => ({ ...prev, page: 1 }));
    }
  };

  const handleDateToChange = (e) => {
    const val = e.target.value;
    setDateTo(val);
    if (dateFrom && val && val < dateFrom) {
      setDateError('Date To cannot be earlier than Date From.');
    } else {
      setDateError(null);
      setPagination((prev) => ({ ...prev, page: 1 }));
    }
  };

  const handleClearDates = () => {
    setDateFrom('');
    setDateTo('');
    setDateError(null);
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  // Fetch verifications from backend
  const fetchList = useCallback(
    async (pageOverride) => {
      setLoading(true);
      setError(null);
      const currentPage = pageOverride || pagination.page;

      try {
        const params = {
          page: currentPage,
          limit: pagination.limit
        };

        if (statusFilter) {
          params.status = statusFilter;
        }

        if (debouncedSearch) {
          // Send as name or email search
          if (debouncedSearch.includes('@')) {
            params.email = debouncedSearch;
          } else {
            params.name = debouncedSearch;
          }
        }

        // Attach date filters if valid
        if (dateFrom && (!dateTo || dateTo >= dateFrom)) {
          params.date_from = dateFrom;
        }
        if (dateTo && (!dateFrom || dateTo >= dateFrom)) {
          params.date_to = dateTo;
        }

        const data = await getVerifications(params);
        setVerifications(data.verifications || []);
        if (data.pagination) {
          setPagination(data.pagination);
        }
      } catch (err) {
        setError(
          err.response?.data?.message || 'Failed to fetch student verification list. Please retry.'
        );
      } finally {
        setLoading(false);
      }
    },
    [pagination.page, pagination.limit, statusFilter, debouncedSearch, dateFrom, dateTo]
  );

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  // Clear notification banner after 6 seconds
  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 6000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  // Handler: Open Document Viewer
  const handleOpenViewer = (item) => {
    setViewerModal({
      isOpen: true,
      studentId: item.student_id,
      studentName: item.student_name,
      mimeType: item.id_card_mime
    });
  };

  // Handler: Approve Verification
  const handleApprove = async (item) => {
    setProcessingId(item.student_id);
    setError(null);
    try {
      await approveVerification(item.student_id);
      setNotification({
        type: 'success',
        message: `Candidate ${item.student_name} (#${item.student_id}) approved successfully! Student account is now active.`
      });
      fetchList();
    } catch (err) {
      if (err.response?.status === 409) {
        setError(
          err.response.data?.message ||
            'Record conflict: Status was updated by another administrator. List reloaded.'
        );
        fetchList();
      } else {
        setError(err.response?.data?.message || 'Failed to approve student verification.');
      }
    } finally {
      setProcessingId(null);
    }
  };

  // Handler: Open Reject Modal
  const handleOpenReject = (item) => {
    setRejectModal({
      isOpen: true,
      studentId: item.student_id,
      studentName: item.student_name,
      studentEmail: item.student_email
    });
  };

  // Handler: Open Delete Modal
  const handleOpenDelete = (item) => {
    setDeleteModal({
      isOpen: true,
      studentId: item.student_id,
      studentName: item.student_name,
      studentEmail: item.student_email
    });
  };

  // Page change
  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pagination.totalPages && newPage !== pagination.page) {
      startTransition(() => {
        setPagination((prev) => ({ ...prev, page: newPage }));
      });
    }
  };

  // Helper for MIME type badge
  const renderMimeBadge = (mime) => {
    if (mime === 'application/pdf') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-red-50 text-semantic-danger border border-red-200">
          PDF
        </span>
      );
    }
    if (mime === 'image/jpeg') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-purple-50 text-brand-secondary border border-purple-200">
          JPG
        </span>
      );
    }
    if (mime === 'image/png') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
          PNG
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-gray-100 text-gray-700 border border-gray-200">
        FILE
      </span>
    );
  };

  // Helper for status badge
  const renderStatusBadge = (status, rejectionReason) => {
    if (status === 'approved') {
      return (
        <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-bold bg-green-50 text-semantic-success border border-green-200">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Approved</span>
        </span>
      );
    }
    if (status === 'rejected') {
      return (
        <div className="inline-flex flex-col items-start">
          <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-bold bg-red-50 text-semantic-danger border border-red-200">
            <XCircle className="w-3.5 h-3.5" />
            <span>Rejected</span>
          </span>
          {rejectionReason && (
            <span
              className="text-[11px] text-gray-500 max-w-[200px] truncate mt-0.5"
              title={rejectionReason}
            >
              &ldquo;{rejectionReason}&rdquo;
            </span>
          )}
        </div>
      );
    }
    return (
      <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-semantic-warning border border-amber-200">
        <Clock className="w-3.5 h-3.5 animate-pulse" />
        <span>Pending Review</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-brand-surface rounded-2xl p-6 lg:p-8 border border-purple-100 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-semibold bg-purple-50 text-brand-secondary border border-purple-100 mb-2">
            <ShieldCheck className="w-3.5 h-3.5 text-brand-secondary" />
            <span>Identity Governance</span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-bold text-brand-primary tracking-tight">
            Student College ID Verifications
          </h1>
          <p className="text-sm text-gray-500 mt-1 max-w-2xl">
            Review submitted student identity cards, inspect documents in-memory via secure authenticated streams, and approve or reject accounts.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={() => fetchList()}
            disabled={loading}
            className="inline-flex items-center space-x-2 px-4 py-2.5 bg-brand-bg hover:bg-purple-100 text-brand-text rounded-xl text-xs font-semibold border border-purple-200 transition disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {notification && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-center justify-between animate-in fade-in ${
            notification.type === 'success'
              ? 'bg-green-50 border-green-200 text-semantic-success'
              : 'bg-red-50 border-red-200 text-semantic-danger'
          }`}
        >
          <div className="flex items-center space-x-2">
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0" />
            )}
            <span className="font-medium">{notification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="text-xs font-bold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-semantic-danger flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchList()}
            className="font-bold underline text-xs cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filter, Search & Date Controls Bar */}
      <div className="bg-brand-surface rounded-2xl p-4 border border-purple-100 shadow-xs space-y-3">
        {/* Top Controls: Status Filter Tabs & Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Status Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_OPTIONS.map((opt) => {
              const isActive = statusFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setStatusFilter(opt.value);
                    setPagination((prev) => ({ ...prev, page: 1 }));
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    isActive
                      ? 'bg-brand-secondary text-white shadow-xs'
                      : 'bg-purple-50 hover:bg-purple-100 text-brand-text border border-purple-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Search Input */}
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name or email..."
              className="w-full pl-9 pr-3 py-2 text-xs text-brand-text bg-purple-50/50 border border-purple-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-secondary"
            />
          </div>
        </div>

        {/* Date Filter Row */}
        <div className="pt-2.5 border-t border-purple-100/70 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-gray-500 font-semibold flex items-center space-x-1">
              <Calendar className="w-3.5 h-3.5 text-brand-secondary" />
              <span>Date Submitted:</span>
            </span>

            {/* Date From */}
            <div className="flex items-center space-x-1.5 bg-purple-50/60 px-2.5 py-1.5 rounded-xl border border-purple-200">
              <label htmlFor="date-from" className="text-[11px] font-bold text-gray-500">
                From:
              </label>
              <input
                id="date-from"
                type="date"
                value={dateFrom}
                max={dateTo || undefined}
                onChange={handleDateFromChange}
                className="bg-transparent text-xs text-brand-text focus:outline-none cursor-pointer"
              />
            </div>

            {/* Date To */}
            <div className="flex items-center space-x-1.5 bg-purple-50/60 px-2.5 py-1.5 rounded-xl border border-purple-200">
              <label htmlFor="date-to" className="text-[11px] font-bold text-gray-500">
                To:
              </label>
              <input
                id="date-to"
                type="date"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={handleDateToChange}
                className="bg-transparent text-xs text-brand-text focus:outline-none cursor-pointer"
              />
            </div>

            {/* Clear Dates Button */}
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={handleClearDates}
                className="inline-flex items-center space-x-1 px-2.5 py-1.5 text-[11px] font-bold text-semantic-danger hover:bg-red-50 rounded-xl border border-red-200 transition cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Clear Dates</span>
              </button>
            )}
          </div>

          {dateError && (
            <div className="text-[11px] font-bold text-semantic-danger flex items-center space-x-1">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{dateError}</span>
            </div>
          )}
        </div>
      </div>

      {/* Main Verification Table */}
      <div className="bg-brand-surface rounded-2xl border border-purple-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-purple-50/70 border-b border-purple-100 text-xs font-bold text-gray-500 uppercase tracking-wider">
                <th className="py-3.5 px-6">Candidate</th>
                <th className="py-3.5 px-4">File Type</th>
                <th className="py-3.5 px-4">Submitted Date</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-purple-100 text-xs">
              {loading && verifications.length === 0 ? (
                // Skeleton loading state
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-4 px-6">
                      <div className="h-4 bg-purple-100 rounded w-40 mb-1"></div>
                      <div className="h-3 bg-purple-50 rounded w-28"></div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 bg-purple-100 rounded w-12"></div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 bg-purple-100 rounded w-24"></div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-6 bg-purple-100 rounded-full w-20"></div>
                    </td>
                    <td className="py-4 px-6 text-right">
                      <div className="h-8 bg-purple-100 rounded-xl w-32 ml-auto"></div>
                    </td>
                  </tr>
                ))
              ) : verifications.length === 0 ? (
                // Empty state
                <tr>
                  <td colSpan={5} className="py-16 text-center text-gray-500">
                    <FileText className="w-12 h-12 text-purple-200 mx-auto mb-3" />
                    <p className="text-sm font-bold text-brand-primary">
                      No Student Verifications Found
                    </p>
                    <p className="text-xs text-gray-400 mt-1">
                      {statusFilter || debouncedSearch || dateFrom || dateTo
                        ? 'Try clearing the search query, date range, or status filter to see other records.'
                        : 'There are currently no student College ID submissions in the queue.'}
                    </p>
                  </td>
                </tr>
              ) : (
                // Table rows
                verifications.map((item) => {
                  const isProcessing = processingId === item.student_id;
                  const isPending = item.status === 'pending';

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-purple-50/40 transition-colors duration-150"
                    >
                      {/* Candidate Column */}
                      <td className="py-4 px-6">
                        <div className="flex items-center space-x-3">
                          <div className="w-8 h-8 rounded-full bg-purple-100 text-brand-secondary font-bold flex items-center justify-center shrink-0 text-xs">
                            {item.student_name ? item.student_name.charAt(0).toUpperCase() : 'S'}
                          </div>
                          <div>
                            <p className="font-bold text-brand-primary text-xs">
                              {item.student_name}
                            </p>
                            <p className="text-gray-500 text-[11px]">{item.student_email}</p>
                            <span className="text-[10px] text-gray-400">
                              Student ID: #{item.student_id}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* File Type */}
                      <td className="py-4 px-4">{renderMimeBadge(item.id_card_mime)}</td>

                      {/* Date */}
                      <td className="py-4 px-4 text-gray-600">
                        {item.created_at
                          ? new Date(item.created_at).toLocaleDateString(undefined, {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })
                          : '—'}
                      </td>

                      {/* Status */}
                      <td className="py-4 px-4">
                        {renderStatusBadge(item.status, item.rejection_reason)}
                      </td>

                      {/* Actions Column */}
                      <td className="py-4 px-6 text-right">
                        <div className="flex items-center justify-end space-x-1.5">
                          {/* Inspect Document */}
                          <button
                            type="button"
                            onClick={() => handleOpenViewer(item)}
                            title="Inspect College ID Document"
                            className="inline-flex items-center space-x-1 px-3 py-1.5 bg-brand-bg hover:bg-purple-100 text-brand-secondary font-bold rounded-lg border border-purple-200 transition cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Inspect ID</span>
                          </button>

                          {/* Approve (Only for Pending) */}
                          {isPending && (
                            <button
                              type="button"
                              onClick={() => handleApprove(item)}
                              disabled={isProcessing}
                              title="Approve Candidate"
                              className="inline-flex items-center space-x-1 px-3 py-1.5 bg-green-50 hover:bg-green-100 text-semantic-success font-bold rounded-lg border border-green-200 transition cursor-pointer disabled:opacity-50"
                            >
                              {isProcessing ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>Approve</span>
                            </button>
                          )}

                          {/* Reject (Only for Pending) */}
                          {isPending && (
                            <button
                              type="button"
                              onClick={() => handleOpenReject(item)}
                              disabled={isProcessing}
                              title="Reject Verification"
                              className="inline-flex items-center space-x-1 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-semantic-danger font-bold rounded-lg border border-red-200 transition cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          )}

                          {/* Delete Student Account & Physical Files */}
                          <button
                            type="button"
                            onClick={() => handleOpenDelete(item)}
                            title="Permanently Delete Student Account"
                            className="p-1.5 hover:bg-red-50 text-gray-400 hover:text-semantic-danger rounded-lg transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="bg-purple-50/30 px-6 py-3.5 border-t border-purple-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500">
          <div>
            <span>
              Showing{' '}
              <strong className="text-brand-primary">
                {pagination.total > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0}
              </strong>{' '}
              to{' '}
              <strong className="text-brand-primary">
                {Math.min(pagination.page * pagination.limit, pagination.total)}
              </strong>{' '}
              of <strong className="text-brand-primary">{pagination.total}</strong> verifications
            </span>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => handlePageChange(pagination.page - 1)}
              disabled={pagination.page <= 1 || loading}
              className="p-2 rounded-lg border border-purple-200 bg-white hover:bg-purple-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
              aria-label="Previous Page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 py-1 font-semibold text-brand-primary">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              onClick={() => handlePageChange(pagination.page + 1)}
              disabled={pagination.page >= pagination.totalPages || loading}
              className="p-2 rounded-lg border border-purple-200 bg-white hover:bg-purple-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
              aria-label="Next Page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Document Viewer Modal */}
      <DocumentViewerModal
        isOpen={viewerModal.isOpen}
        onClose={() =>
          setViewerModal({ isOpen: false, studentId: null, studentName: '', mimeType: '' })
        }
        studentId={viewerModal.studentId}
        studentName={viewerModal.studentName}
        mimeType={viewerModal.mimeType}
      />

      {/* Reject Verification Modal */}
      <RejectVerificationModal
        isOpen={rejectModal.isOpen}
        onClose={() =>
          setRejectModal({ isOpen: false, studentId: null, studentName: '', studentEmail: '' })
        }
        studentId={rejectModal.studentId}
        studentName={rejectModal.studentName}
        studentEmail={rejectModal.studentEmail}
        onSuccess={(sid) => {
          setNotification({
            type: 'success',
            message: `Verification for candidate #${sid} was rejected with reason recorded.`
          });
          fetchList();
        }}
      />

      {/* Delete Confirmation Modal */}
      <DeleteConfirmationModal
        isOpen={deleteModal.isOpen}
        onClose={() =>
          setDeleteModal({ isOpen: false, studentId: null, studentName: '', studentEmail: '' })
        }
        studentId={deleteModal.studentId}
        studentName={deleteModal.studentName}
        studentEmail={deleteModal.studentEmail}
        onSuccess={(sid) => {
          setNotification({
            type: 'success',
            message: `Student #${sid} and all associated private documents were permanently deleted.`
          });
          fetchList();
        }}
      />
    </div>
  );
};

export default AdminVerifications;
