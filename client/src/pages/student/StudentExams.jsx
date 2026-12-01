import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getStudentExams, getStudentExamResult } from '../../services/studentService';
import {
  BookOpen,
  Clock,
  Award,
  CheckCircle2,
  PlayCircle,
  AlertCircle,
  RefreshCw,
  FileCheck,
  ChevronRight,
  X
} from 'lucide-react';

export const StudentExams = () => {
  const navigate = useNavigate();
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Result modal
  const [resultModal, setResultModal] = useState({ isOpen: false, result: null, loading: false });

  useEffect(() => {
    loadExams();
  }, []);

  const loadExams = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getStudentExams();
      // Strictly exclude archived and deleted exams from the student portal
      const visibleExams = (data.exams || []).filter(
        (e) => e.exam_status !== 'archived' && e.exam_status !== 'deleted'
      );
      setExams(visibleExams);
    } catch (err) {
      console.error('Failed to load assigned exams:', err);
      setError('Unable to retrieve your exams. Please verify your internet connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleViewResult = async (examId) => {
    setResultModal({ isOpen: true, result: null, loading: true });
    try {
      const data = await getStudentExamResult(examId);
      setResultModal({ isOpen: true, result: data.result, loading: false });
    } catch (err) {
      console.error('Failed to fetch result:', err);
      setResultModal({ isOpen: false, result: null, loading: false });
      alert('Unable to load exam result.');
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
            <h1 className="text-2xl font-black text-slate-800 tracking-tight">Assigned Examinations</h1>
            <p className="text-sm text-slate-500">Access scheduled assessments, take live tests, and review outcomes</p>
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

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-800 text-sm rounded-2xl flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center text-slate-400">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#7655D9]" />
          <p className="text-sm">Loading your examinations...</p>
        </div>
      ) : exams.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center">
          <div className="w-12 h-12 bg-purple-50 text-[#7655D9] rounded-2xl flex items-center justify-center mx-auto mb-3">
            <BookOpen className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-800">No Assigned Exams</h3>
          <p className="text-sm text-slate-400 max-w-sm mx-auto mt-1">
            You do not currently have any assigned examinations. When your instructor assigns an exam, it will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {exams.map((exam) => {
            const isCompleted = exam.attempt_status === 'evaluated' || exam.attempt_status === 'submitted';
            const isInProgress = exam.attempt_status === 'in_progress';

            return (
              <div
                key={exam.id}
                className="bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="text-xs font-bold text-[#7655D9] uppercase tracking-wider bg-indigo-50 px-2 py-0.5 rounded-md">
                      {exam.subject}
                    </span>
                    {isCompleted ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                        {exam.passed ? 'Passed' : 'Completed'}
                      </span>
                    ) : isInProgress ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                        In Progress
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800">
                        Available
                      </span>
                    )}
                  </div>

                  <h3 className="text-lg font-bold text-slate-800 mb-1">{exam.title}</h3>
                  <p className="text-xs text-slate-400 mb-3">Instructor: {exam.teacher_name}</p>

                  <div className="grid grid-cols-2 gap-2 py-3 border-y border-slate-100 text-xs text-slate-600 mb-4">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{exam.duration_minutes} Minutes</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-slate-400" />
                      <span>{exam.total_marks} Marks</span>
                    </div>
                  </div>

                  {isCompleted && (
                    <div className="p-3 bg-slate-50 rounded-xl mb-4 text-xs space-y-1">
                      <div className="flex justify-between font-medium text-slate-700">
                        <span>Score:</span>
                        <span className="font-bold text-slate-900">{exam.total_obtained || exam.mcq_marks || 0} / {exam.total_marks}</span>
                      </div>
                      <div className="flex justify-between font-medium text-slate-700">
                        <span>Grade:</span>
                        <span className="font-bold text-[#7655D9]">{exam.grade || 'N/A'}</span>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  {isCompleted ? (
                    <button
                      onClick={() => handleViewResult(exam.id)}
                      className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5"
                    >
                      <FileCheck className="w-4 h-4 text-slate-500" />
                      <span>View Performance Breakdown</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => navigate(`/student/exams/${exam.id}/take`)}
                      className="w-full py-2.5 px-4 bg-[#241044] hover:bg-[#1a0c33] text-white text-xs font-bold rounded-xl transition shadow-md shadow-purple-900/10 flex items-center justify-center gap-1.5"
                    >
                      <PlayCircle className="w-4 h-4" />
                      <span>{isInProgress ? 'Resume Examination' : 'Start Examination'}</span>
                      <ChevronRight className="w-4 h-4 ml-auto" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Result Modal */}
      {resultModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-800">Official Exam Result</h3>
                  <p className="text-xs text-slate-500">Automated evaluation record</p>
                </div>
              </div>
              <button
                onClick={() => setResultModal({ isOpen: false, result: null, loading: false })}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6">
              {resultModal.loading ? (
                <div className="py-8 text-center text-sm text-slate-400">Loading result...</div>
              ) : resultModal.result ? (
                <div className="space-y-4">
                  <div className="text-center py-3 bg-purple-50/50 rounded-2xl border border-purple-100">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Score Achieved</p>
                    <p className="text-4xl font-black text-[#241044] mt-1">
                      {resultModal.result.total_obtained || resultModal.result.mcq_marks}
                      <span className="text-base text-slate-400 font-normal"> / {resultModal.result.total_marks}</span>
                    </p>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white text-slate-700 shadow-sm border border-slate-100">
                      <span>Percentage: {resultModal.result.percentage}%</span>
                      <span>•</span>
                      <span>Grade: {resultModal.result.grade}</span>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100 text-sm">
                    <div className="py-2.5 flex justify-between text-slate-600">
                      <span>Exam:</span>
                      <span className="font-semibold text-slate-900">{resultModal.result.exam_title}</span>
                    </div>
                    <div className="py-2.5 flex justify-between text-slate-600">
                      <span>Passing Threshold:</span>
                      <span className="font-semibold text-slate-900">{resultModal.result.passing_marks} marks</span>
                    </div>
                    <div className="py-2.5 flex justify-between text-slate-600">
                      <span>Result Status:</span>
                      <span className={`font-bold ${resultModal.result.passed ? 'text-emerald-600' : 'text-red-600'}`}>
                        {resultModal.result.passed ? 'PASSED' : 'FAILED'}
                      </span>
                    </div>
                    <div className="py-2.5 flex justify-between text-slate-600">
                      <span>Submitted At:</span>
                      <span className="font-semibold text-slate-900">
                        {resultModal.result.submitted_at ? new Date(resultModal.result.submitted_at).toLocaleString() : 'N/A'}
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => setResultModal({ isOpen: false, result: null, loading: false })}
                    className="w-full py-2.5 bg-[#241044] text-white text-sm font-semibold rounded-xl"
                  >
                    Close
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentExams;
