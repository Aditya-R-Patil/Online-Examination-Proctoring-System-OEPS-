import React, { useState, useEffect } from 'react';
import {
  getTeacherExams,
  updateTeacherExamStatus,
  deleteTeacherExam,
  getExamProctoringLogs
} from '../../services/teacherService';
import CreateExamModal from '../../components/teacher/CreateExamModal';
import AddQuestionModal from '../../components/teacher/AddQuestionModal';
import AddCodingQuestionModal from '../../components/teacher/AddCodingQuestionModal';
import AssignStudentsModal from '../../components/teacher/AssignStudentsModal';
import EditScheduleModal from '../../components/teacher/EditScheduleModal';
import ProctoringLogsModal from '../../components/common/ProctoringLogsModal';
import LiveProctoringModal from '../../components/common/LiveProctoringModal';
import {
  BookOpen,
  Plus,
  RefreshCw,
  Clock,
  Calendar,
  Award,
  Users,
  HelpCircle,
  PlayCircle,
  CheckCircle,
  AlertCircle,
  ShieldAlert,
  Radio,
  Code2,
  Trash2
} from 'lucide-react';

export const TeacherExams = () => {
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notification, setNotification] = useState(null);

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedExamForQuestion, setSelectedExamForQuestion] = useState(null);
  const [selectedExamForCoding, setSelectedExamForCoding] = useState(null);
  const [selectedExamForAssign, setSelectedExamForAssign] = useState(null);
  const [selectedExamForSchedule, setSelectedExamForSchedule] = useState(null);
  const [selectedExamForLogs, setSelectedExamForLogs] = useState(null);
  const [selectedExamForLive, setSelectedExamForLive] = useState(null);
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, exam: null, loading: false });

  const handleDeleteExam = async () => {
    if (!deleteModal.exam) return;
    const targetExamId = deleteModal.exam.id;
    setDeleteModal((prev) => ({ ...prev, loading: true }));
    try {
      const res = await deleteTeacherExam(targetExamId);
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
      const data = await getTeacherExams();
      // Exclude archived and deleted exams from active list
      const activeExams = (data.exams || []).filter(
        (e) => e.status !== 'archived' && e.status !== 'deleted'
      );
      setExams(activeExams);
    } catch (err) {
      console.error('Failed to load exams:', err);
      setError('Unable to retrieve your exams. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (examId, newStatus) => {
    try {
      await updateTeacherExamStatus(examId, newStatus);
      setNotification(`Exam status changed to ${newStatus}.`);
      setTimeout(() => setNotification(null), 3000);
      loadExams();
    } catch (err) {
      console.error('Failed to update status:', err);
      setError('Failed to update status.');
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'active':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">Active</span>;
      case 'scheduled':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800">Scheduled</span>;
      case 'completed':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-200 text-slate-700">Completed</span>;
      case 'archived':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800">Archived</span>;
      case 'draft':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">Draft</span>;
      default:
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-800">{status}</span>;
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
            <h1 className="text-2xl font-black text-slate-800 tracking-tight">Exam Authoring & Supervision</h1>
            <p className="text-sm text-slate-500">Design assessments, formulate MCQs, and assign students</p>
          </div>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={loadExams}
            disabled={loading}
            className="p-2.5 text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition border border-slate-200"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="px-4 py-2.5 bg-[#241044] hover:bg-[#1a0c33] text-white text-sm font-bold rounded-xl transition shadow-md shadow-purple-900/10 flex items-center space-x-2"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Exam</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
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

      {/* Exam List */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center text-slate-400">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#7655D9]" />
          <p className="text-sm">Loading your assessments...</p>
        </div>
      ) : exams.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center">
          <div className="w-12 h-12 bg-purple-50 text-[#7655D9] rounded-2xl flex items-center justify-center mx-auto mb-3">
            <BookOpen className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-800">No Exams Created Yet</h3>
          <p className="text-sm text-slate-400 max-w-sm mx-auto mt-1 mb-4">
            Get started by creating your first exam, formulating questions, and assigning students.
          </p>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="px-4 py-2 bg-[#241044] text-white text-sm font-semibold rounded-xl"
          >
            Create Exam
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {exams.map((exam) => (
            <div
              key={exam.id}
              className="bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span className="text-xs font-bold text-[#7655D9] uppercase tracking-wider bg-indigo-50 px-2 py-0.5 rounded-md">
                    {exam.subject}
                  </span>
                  {getStatusBadge(exam.status)}
                </div>

                <h3 className="text-lg font-bold text-slate-800 mb-1">{exam.title}</h3>
                <p className="text-xs text-slate-400 mb-4">
                  Created {new Date(exam.created_at).toLocaleDateString()}
                </p>

                <div className="grid grid-cols-2 gap-2 py-3 border-y border-slate-100 text-xs text-slate-600 mb-4">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>{exam.duration_minutes} mins</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-slate-400" />
                    <span>{exam.total_marks} Marks (Pass: {exam.passing_marks})</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                    <span>{exam.question_count || 0} Questions</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-slate-400" />
                    <span>{exam.assigned_students_count || 0} Students</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    onClick={() => setSelectedExamForQuestion(exam)}
                    className="px-2 py-2 bg-indigo-50 hover:bg-indigo-100 text-[#7655D9] text-[11px] font-bold rounded-xl transition flex items-center justify-center gap-1"
                    title="Add Multiple Choice Question"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ MCQ</span>
                  </button>
                  <button
                    onClick={() => setSelectedExamForCoding(exam)}
                    className="px-2 py-2 bg-purple-50 hover:bg-purple-100 text-[#241044] text-[11px] font-bold rounded-xl transition flex items-center justify-center gap-1"
                    title="Add Coding Challenge with Test Cases"
                  >
                    <Code2 className="w-3.5 h-3.5 text-indigo-600" />
                    <span>+ Code</span>
                  </button>
                  <button
                    onClick={() => setSelectedExamForAssign(exam)}
                    className="px-2 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold rounded-xl transition flex items-center justify-center gap-1"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Assign</span>
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      onClick={() => setSelectedExamForLive(exam)}
                      className="px-2.5 py-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition flex items-center gap-1 border border-emerald-200"
                      title="Open Live Proctoring Console"
                    >
                      <Radio className="w-3.5 h-3.5 animate-pulse text-emerald-600" />
                      <span>Live</span>
                    </button>
                    <button
                      onClick={() => setSelectedExamForLogs(exam)}
                      className="px-2.5 py-1 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition flex items-center gap-1"
                      title="Review proctoring logs"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Logs</span>
                    </button>
                    <button
                      onClick={() => setSelectedExamForSchedule(exam)}
                      className="px-2.5 py-1 text-xs font-bold text-[#7655D9] bg-purple-50 hover:bg-purple-100 rounded-lg transition flex items-center gap-1 border border-purple-200"
                      title="Edit Schedule & Duration"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Schedule</span>
                    </button>
                    <button
                      onClick={() => setDeleteModal({ isOpen: true, exam, loading: false })}
                      className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                      title="Delete or Archive Exam"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <select
                    value={exam.status}
                    onChange={(e) => handleStatusChange(exam.id, e.target.value)}
                    className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-slate-700 focus:outline-none focus:ring-1 focus:ring-[#7655D9]"
                  >
                    <option value="draft">Draft</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="active">Active</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modals */}
      <CreateExamModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onExamCreated={() => {
          loadExams();
          setNotification('Exam created successfully! Now add questions and assign students.');
          setTimeout(() => setNotification(null), 4000);
        }}
      />

      <AddQuestionModal
        isOpen={!!selectedExamForQuestion}
        exam={selectedExamForQuestion}
        onClose={() => setSelectedExamForQuestion(null)}
        onQuestionAdded={() => {
          loadExams();
          setNotification('Question saved successfully.');
          setTimeout(() => setNotification(null), 3000);
        }}
      />

      <AddCodingQuestionModal
        isOpen={!!selectedExamForCoding}
        exam={selectedExamForCoding}
        onClose={() => setSelectedExamForCoding(null)}
        onQuestionAdded={() => {
          loadExams();
          setNotification('Coding challenge saved successfully.');
          setTimeout(() => setNotification(null), 3000);
        }}
      />

      <AssignStudentsModal
        isOpen={!!selectedExamForAssign}
        exam={selectedExamForAssign}
        onClose={() => setSelectedExamForAssign(null)}
        onAssigned={() => {
          loadExams();
          setNotification('Students assigned successfully.');
          setTimeout(() => setNotification(null), 3000);
        }}
      />

      <ProctoringLogsModal
        isOpen={!!selectedExamForLogs}
        exam={selectedExamForLogs}
        onClose={() => setSelectedExamForLogs(null)}
        fetchLogsFn={getExamProctoringLogs}
      />

      <LiveProctoringModal
        isOpen={!!selectedExamForLive}
        exam={selectedExamForLive}
        onClose={() => setSelectedExamForLive(null)}
        userRole="teacher"
      />

      <EditScheduleModal
        isOpen={!!selectedExamForSchedule}
        exam={selectedExamForSchedule}
        onClose={() => setSelectedExamForSchedule(null)}
        onScheduleUpdated={(msg) => {
          loadExams();
          setNotification(msg);
          setTimeout(() => setNotification(null), 4000);
        }}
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
                <h3 className="text-base font-bold text-slate-800">Delete Assessment</h3>
                <p className="text-xs text-slate-400">Exam lifecycle & archiving</p>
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

export default TeacherExams;
