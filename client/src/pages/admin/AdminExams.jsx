import React, { useState, useEffect } from 'react';
import { getAdminExams, deleteAdminExam, getAdminExamProctoringLogs } from '../../services/adminService';
import ProctoringLogsModal from '../../components/common/ProctoringLogsModal';
import LiveProctoringModal from '../../components/common/LiveProctoringModal';
import {
  BookOpen,
  Search,
  RefreshCw,
  Clock,
  Award,
  Users,
  HelpCircle,
  FileCheck,
  AlertCircle,
  CheckCircle,
  ShieldAlert,
  Radio,
  Trash2
} from 'lucide-react';

export const AdminExams = () => {
  const [exams, setExams] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notification, setNotification] = useState(null);
  const [selectedExamForLogs, setSelectedExamForLogs] = useState(null);
  const [selectedExamForLive, setSelectedExamForLive] = useState(null);
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, exam: null, loading: false });

  const handleDeleteExam = async () => {
    if (!deleteModal.exam) return;
    const targetExamId = deleteModal.exam.id;
    setDeleteModal((prev) => ({ ...prev, loading: true }));
    try {
      const res = await deleteAdminExam(targetExamId);
      // Immediately remove from local state so UI updates instantly
      setExams((prev) => prev.filter((e) => e.id !== targetExamId));
      setNotification(res.message || 'Exam processed successfully.');
      setTimeout(() => setNotification(null), 4000);
      setDeleteModal({ isOpen: false, exam: null, loading: false });
      await loadExams();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete exam.');
      setDeleteModal((prev) => ({ ...prev, loading: false }));
    }
  };

  useEffect(() => {
    loadExams();
  }, []);

  const loadExams = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAdminExams();
      // Exclude archived and deleted exams from active list
      const activeExams = (data.exams || []).filter(
        (e) => e.status !== 'archived' && e.status !== 'deleted'
      );
      setExams(activeExams);
    } catch (err) {
      console.error('Failed to load institutional exams:', err);
      setError('Unable to load institutional examinations.');
    } finally {
      setLoading(false);
    }
  };

  const filteredExams = exams.filter(
    (e) =>
      e.title.toLowerCase().includes(search.toLowerCase()) ||
      e.subject.toLowerCase().includes(search.toLowerCase()) ||
      (e.teacher_name && e.teacher_name.toLowerCase().includes(search.toLowerCase()))
  );

  const getStatusBadge = (status) => {
    switch (status) {
      case 'active':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">Active</span>;
      case 'scheduled':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800">Scheduled</span>;
      case 'completed':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-200 text-slate-700">Completed</span>;
      case 'archived':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-800">Archived</span>;
      case 'draft':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">Draft</span>;
      default:
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-800">{status}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
        <div className="flex items-center space-x-3">
          <div className="p-3 bg-purple-50 text-[#241044] rounded-2xl">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-800 tracking-tight">Institutional Examinations</h1>
            <p className="text-sm text-slate-500">Cross-departmental exam supervision and audit trail</p>
          </div>
        </div>
        <button
          onClick={loadExams}
          disabled={loading}
          className="p-2.5 text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition border border-slate-200 self-start sm:self-auto"
          title="Refresh"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {notification && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-2xl flex items-center space-x-2">
          <CheckCircle className="w-4 h-4 flex-shrink-0" />
          <span>{notification}</span>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-800 text-sm rounded-2xl flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Search Input */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search exams by title, subject, or instructor..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#7655D9] transition"
          />
        </div>
      </div>

      {/* Exam Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#7655D9]" />
            <p className="text-sm">Loading examinations...</p>
          </div>
        ) : filteredExams.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <BookOpen className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            <p className="text-sm">No examinations match your filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50/75 border-b border-slate-100 text-xs font-bold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-4">Assessment</th>
                  <th className="px-6 py-4">Faculty Instructor</th>
                  <th className="px-6 py-4">Structure</th>
                  <th className="px-6 py-4">Enrollment</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4">Created</th>
                  <th className="px-6 py-4 text-right">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExams.map((exam) => (
                  <tr key={exam.id} className="hover:bg-slate-50/50 transition">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900">{exam.title}</div>
                      <span className="text-xs text-[#7655D9] font-semibold">{exam.subject}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm font-semibold text-slate-800">{exam.teacher_name}</div>
                      <div className="text-xs text-slate-400">{exam.teacher_email}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-xs text-slate-600 space-y-0.5">
                        <div>{exam.duration_minutes} mins • {exam.total_marks} marks</div>
                        <div className="text-slate-400">{exam.question_count || 0} questions</div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-xs font-semibold text-slate-700">
                        {exam.assigned_students_count || 0} Assigned
                      </div>
                      <div className="text-xs text-slate-400">
                        {exam.attempt_count || 0} Attempts
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {getStatusBadge(exam.status)}
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-400">
                      {new Date(exam.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        <button
                          onClick={() => setSelectedExamForLive(exam)}
                          className="px-2.5 py-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition inline-flex items-center gap-1 border border-emerald-200"
                          title="Open Live Proctoring Console"
                        >
                          <Radio className="w-3.5 h-3.5 animate-pulse text-emerald-600" />
                          <span>Live</span>
                        </button>
                        <button
                          onClick={() => setSelectedExamForLogs(exam)}
                          className="px-2.5 py-1 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition inline-flex items-center gap-1"
                          title="Review proctoring logs"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>Logs</span>
                        </button>
                        <button
                          onClick={() => setDeleteModal({ isOpen: true, exam, loading: false })}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                          title="Delete or Archive Exam"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ProctoringLogsModal
        isOpen={!!selectedExamForLogs}
        exam={selectedExamForLogs}
        onClose={() => setSelectedExamForLogs(null)}
        fetchLogsFn={getAdminExamProctoringLogs}
      />

      <LiveProctoringModal
        isOpen={!!selectedExamForLive}
        exam={selectedExamForLive}
        onClose={() => setSelectedExamForLive(null)}
        userRole="admin"
      />

      {/* Delete Exam Confirmation Modal */}
      {deleteModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center space-x-3 text-rose-600">
              <div className="p-3 bg-rose-100 rounded-xl">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-800">Delete Examination</h3>
                <p className="text-xs text-slate-400">Institutional assessment management</p>
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700 space-y-2">
              <p>
                Are you sure you want to delete <strong className="text-slate-900 font-bold">{deleteModal.exam?.title}</strong>?
              </p>
              <p className="text-slate-500 text-[11px] leading-relaxed">
                • If student attempts, submissions, or evaluated scores exist, the exam will be <strong>safely archived</strong> to preserve academic records and prevent student data loss.
                <br />
                • If no students have attempted it, the exam will be permanently removed.
              </p>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                disabled={deleteModal.loading}
                onClick={() => setDeleteModal({ isOpen: false, exam: null, loading: false })}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteModal.loading}
                onClick={handleDeleteExam}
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

export default AdminExams;
