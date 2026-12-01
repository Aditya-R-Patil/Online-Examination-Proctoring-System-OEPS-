import React, { useState, useEffect, useCallback, useTransition } from 'react';
import { getTeachers, deleteTeacher } from '../../services/adminService';
import CreateTeacherModal from '../../components/admin/CreateTeacherModal';
import TeacherDetailsModal from '../../components/admin/TeacherDetailsModal';
import TeacherStatusModal from '../../components/admin/TeacherStatusModal';
import {
  Users,
  UserPlus,
  Search,
  RefreshCw,
  Eye,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Trash2
} from 'lucide-react';

const STATUS_OPTIONS = [
  { value: '', label: 'All Faculty' },
  { value: 'active', label: 'Active Faculty' },
  { value: 'suspended', label: 'Suspended' }
];

export const AdminTeachers = () => {
  const [, startTransition] = useTransition();

  // Data & Pagination
  const [teachers, setTeachers] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notification, setNotification] = useState(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [detailsModal, setDetailsModal] = useState({ isOpen: false, teacherId: null });
  const [statusModal, setStatusModal] = useState({ isOpen: false, teacher: null });
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, teacher: null, loading: false });

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPagination((prev) => ({ ...prev, page: 1 }));
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fetch teachers list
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
          params.search = debouncedSearch;
        }

        const data = await getTeachers(params);
        setTeachers(data.teachers || []);
        if (data.pagination) {
          setPagination(data.pagination);
        }
      } catch (err) {
        setError(
          err.response?.data?.message || 'Failed to fetch faculty accounts list. Please retry.'
        );
      } finally {
        setLoading(false);
      }
    },
    [pagination.page, pagination.limit, statusFilter, debouncedSearch]
  );

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  // Auto-clear notification after 6 seconds
  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 6000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  // Page navigation
  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pagination.totalPages && newPage !== pagination.page) {
      startTransition(() => {
        setPagination((prev) => ({ ...prev, page: newPage }));
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteModal.teacher) return;
    setDeleteModal((prev) => ({ ...prev, loading: true }));
    try {
      const res = await deleteTeacher(deleteModal.teacher.id);
      setNotification({
        type: 'success',
        message: res.message || 'Teacher account processed successfully.'
      });
      setDeleteModal({ isOpen: false, teacher: null, loading: false });
      fetchList();
    } catch (err) {
      setNotification({
        type: 'error',
        message: err.response?.data?.message || 'Failed to delete teacher account.'
      });
      setDeleteModal((prev) => ({ ...prev, loading: false }));
    }
  };

  // Status Badge Component
  const renderStatusBadge = (status) => {
    if (status === 'active') {
      return (
        <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-bold bg-green-50 text-semantic-success border border-green-200">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Active</span>
        </span>
      );
    }
    if (status === 'deleted') {
      return (
        <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-300">
          <XCircle className="w-3.5 h-3.5" />
          <span>Deactivated</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-semantic-warning border border-amber-200">
        <XCircle className="w-3.5 h-3.5" />
        <span>Suspended</span>
      </span>
    );
  };

  // Calculated Counts from current view or pagination
  const totalCount = pagination.total || teachers.length;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-brand-surface rounded-2xl p-6 lg:p-8 border border-purple-100 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-semibold bg-purple-50 text-brand-secondary border border-purple-100 mb-2">
            <UserCheck className="w-3.5 h-3.5 text-brand-secondary" />
            <span>Academic Governance</span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-bold text-brand-primary tracking-tight">
            Faculty Accounts Management
          </h1>
          <p className="text-sm text-gray-500 mt-1 max-w-2xl">
            Provision verified instructor profiles, configure account statuses, and supervise active examination authoring privileges.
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
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-brand-secondary hover:bg-opacity-95 text-white rounded-xl text-xs font-bold shadow-sm transition cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>New Faculty</span>
          </button>
        </div>
      </div>

      {/* Notifications Banner */}
      {notification && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-center justify-between animate-in fade-in ${
            notification.type === 'success'
              ? 'bg-green-50 border-green-200 text-semantic-success'
              : 'bg-red-50 border-red-200 text-semantic-danger'
          }`}
        >
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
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

      {/* Error Alert */}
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

      {/* Filter and Search Bar */}
      <div className="bg-brand-surface rounded-2xl p-4 border border-purple-100 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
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
            placeholder="Search by instructor name or email..."
            className="w-full pl-9 pr-3 py-2 text-xs text-brand-text bg-purple-50/50 border border-purple-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-secondary"
          />
        </div>
      </div>

      {/* Main Faculty Table */}
      <div className="bg-brand-surface rounded-2xl border border-purple-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-purple-50/70 border-b border-purple-100 text-xs font-bold text-gray-500 uppercase tracking-wider">
                <th className="py-3.5 px-6">Faculty Member</th>
                <th className="py-3.5 px-4">Account Status</th>
                <th className="py-3.5 px-4">Account Created</th>
                <th className="py-3.5 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-purple-100 text-xs">
              {loading && teachers.length === 0 ? (
                // Skeleton loading rows
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-4 px-6">
                      <div className="h-4 bg-purple-100 rounded w-44 mb-1"></div>
                      <div className="h-3 bg-purple-50 rounded w-32"></div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-6 bg-purple-100 rounded-full w-20"></div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 bg-purple-100 rounded w-28"></div>
                    </td>
                    <td className="py-4 px-6 text-right">
                      <div className="h-8 bg-purple-100 rounded-xl w-36 ml-auto"></div>
                    </td>
                  </tr>
                ))
              ) : teachers.length === 0 ? (
                // Empty state
                <tr>
                  <td colSpan={4} className="py-16 text-center text-gray-500">
                    <Users className="w-12 h-12 text-purple-200 mx-auto mb-3" />
                    <p className="text-sm font-bold text-brand-primary">
                      No Faculty Accounts Found
                    </p>
                    <p className="text-xs text-gray-400 mt-1 max-w-sm mx-auto">
                      {statusFilter || debouncedSearch
                        ? 'Try clearing the search query or status filter to see other instructors.'
                        : 'There are currently no teacher accounts provisioned in the institution.'}
                    </p>
                  </td>
                </tr>
              ) : (
                // Teacher rows
                teachers.map((item) => {
                  const isActive = item.status === 'active';

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-purple-50/40 transition-colors duration-150"
                    >
                      {/* Name & Email */}
                      <td className="py-4 px-6">
                        <div className="flex items-center space-x-3">
                          <div className="w-8 h-8 rounded-full bg-purple-100 text-brand-secondary font-bold flex items-center justify-center shrink-0 text-xs">
                            {item.name ? item.name.charAt(0).toUpperCase() : 'T'}
                          </div>
                          <div>
                            <p className="font-bold text-brand-primary text-xs">{item.name}</p>
                            <p className="text-gray-500 text-[11px]">{item.email}</p>
                            <span className="text-[10px] text-gray-400">
                              Faculty ID: #{item.id}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-4 px-4">{renderStatusBadge(item.status)}</td>

                      {/* Created Date */}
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

                      {/* Actions */}
                      <td className="py-4 px-6 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          {/* View Details */}
                          <button
                            type="button"
                            onClick={() => setDetailsModal({ isOpen: true, teacherId: item.id })}
                            title="View Faculty Profile Details"
                            className="inline-flex items-center space-x-1 px-3 py-1.5 bg-brand-bg hover:bg-purple-100 text-brand-secondary font-bold rounded-lg border border-purple-200 transition cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Details</span>
                          </button>

                          {/* Toggle Status (Suspend / Activate) */}
                          <button
                            type="button"
                            onClick={() => setStatusModal({ isOpen: true, teacher: item })}
                            title={isActive ? 'Suspend Teacher Account' : 'Activate Teacher Account'}
                            className={`inline-flex items-center space-x-1 px-3 py-1.5 font-bold rounded-lg border transition cursor-pointer ${
                              isActive
                                ? 'bg-amber-50 hover:bg-amber-100 text-semantic-warning border-amber-200'
                                : 'bg-green-50 hover:bg-green-100 text-semantic-success border-green-200'
                            }`}
                          >
                            {isActive ? (
                              <>
                                <ShieldAlert className="w-3.5 h-3.5" />
                                <span>Suspend</span>
                              </>
                            ) : (
                              <>
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>Activate</span>
                              </>
                            )}
                          </button>

                          {/* Delete Teacher */}
                          <button
                            type="button"
                            onClick={() => setDeleteModal({ isOpen: true, teacher: item, loading: false })}
                            title="Delete Faculty Account"
                            className="inline-flex items-center space-x-1 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-lg border border-rose-200 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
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
                {totalCount > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0}
              </strong>{' '}
              to{' '}
              <strong className="text-brand-primary">
                {Math.min(pagination.page * pagination.limit, totalCount)}
              </strong>{' '}
              of <strong className="text-brand-primary">{totalCount}</strong> faculty members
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

      {/* Create Teacher Modal */}
      <CreateTeacherModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSuccess={(newTeacher) => {
          setNotification({
            type: 'success',
            message: `Faculty account for "${newTeacher.name}" (${newTeacher.email}) created successfully!`
          });
          fetchList(1);
        }}
      />

      {/* Teacher Details Modal */}
      <TeacherDetailsModal
        isOpen={detailsModal.isOpen}
        onClose={() => setDetailsModal({ isOpen: false, teacherId: null })}
        teacherId={detailsModal.teacherId}
      />

      {/* Teacher Status Modal */}
      <TeacherStatusModal
        isOpen={statusModal.isOpen}
        onClose={() => setStatusModal({ isOpen: false, teacher: null })}
        teacher={statusModal.teacher}
        onSuccess={(teacherId, newStatus) => {
          setNotification({
            type: 'success',
            message: `Faculty member #${teacherId} account status successfully changed to "${newStatus}".`
          });
          fetchList();
        }}
      />

      {/* Delete Teacher Confirmation Modal */}
      {deleteModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-brand-surface rounded-2xl max-w-md w-full border border-purple-100 shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center space-x-3 text-rose-600">
              <div className="p-3 bg-rose-100 rounded-xl">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-brand-primary">Delete Faculty Account</h3>
                <p className="text-xs text-gray-500">Confirm teacher removal or deactivation</p>
              </div>
            </div>

            <div className="p-4 bg-purple-50/50 rounded-xl border border-purple-100 text-xs text-brand-text space-y-2">
              <p>
                Are you sure you want to remove <strong className="text-brand-primary font-bold">{deleteModal.teacher?.name}</strong> (<span className="text-gray-500">{deleteModal.teacher?.email}</span>)?
              </p>
              <p className="text-gray-500 text-[11px] leading-relaxed">
                • If this teacher has created assessments, submissions, or evaluated records, their account will be <strong>safely deactivated</strong> to preserve student historical records without foreign key errors.
                <br />
                • If no linked academic records exist, the account will be permanently deleted.
              </p>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                disabled={deleteModal.loading}
                onClick={() => setDeleteModal({ isOpen: false, teacher: null, loading: false })}
                className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteModal.loading}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition shadow flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
              >
                {deleteModal.loading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Processing...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirm Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminTeachers;
