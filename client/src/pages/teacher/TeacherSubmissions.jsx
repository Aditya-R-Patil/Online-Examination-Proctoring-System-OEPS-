import React, { useState, useEffect } from 'react';
import { getTeacherSubmissions, getTeacherExams, getSubmissionDetails } from '../../services/teacherService';
import {
  GraduationCap,
  Search,
  RefreshCw,
  Eye,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Clock,
  Award,
  BookOpen,
  X,
  Code2,
  FileText,
  ShieldAlert,
  ChevronRight
} from 'lucide-react';

// Submission Detail Review Modal
const SubmissionDetailsModal = ({ isOpen, attemptId, onClose }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOpen && attemptId) {
      loadDetails();
    }
  }, [isOpen, attemptId]);

  const loadDetails = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getSubmissionDetails(attemptId);
      setData(res);
    } catch (err) {
      console.error('Error fetching submission details:', err);
      setError('Failed to load submission details.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-purple-50 text-[#241044] rounded-2xl">
              <GraduationCap className="w-5 h-5 text-[#7655D9]" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-800">Candidate Submission Evaluation</h2>
              <p className="text-xs text-slate-400">
                {data?.attempt?.student_name} • {data?.attempt?.exam_title}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 p-6 overflow-y-auto space-y-6">
          {loading ? (
            <div className="py-20 text-center text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#7655D9]" />
              <p className="text-xs">Loading candidate responses...</p>
            </div>
          ) : error ? (
            <div className="p-4 bg-red-50 border border-red-200 text-red-800 text-xs rounded-xl">
              {error}
            </div>
          ) : (
            <>
              {/* Score Summary Card */}
              <div className="bg-purple-50/50 p-5 rounded-2xl border border-purple-100 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Candidate</div>
                  <div className="text-sm font-bold text-slate-800 mt-0.5">{data.attempt?.student_name}</div>
                  <div className="text-xs text-slate-500">{data.attempt?.student_email}</div>
                </div>

                <div>
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Score Obtained</div>
                  <div className="text-base font-black text-[#241044] mt-0.5">
                    {data.attempt?.total_obtained ?? 0} / {data.attempt?.exam_total_marks}
                  </div>
                  <div className="text-xs text-slate-500">
                    MCQ: {data.attempt?.mcq_marks || 0} • Code: {data.attempt?.coding_marks || 0}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Performance</div>
                  <div className="text-base font-black text-slate-800 mt-0.5">
                    {data.attempt?.percentage ?? 0}% (Grade {data.attempt?.grade || 'N/A'})
                  </div>
                  <div>
                    {data.attempt?.passed ? (
                      <span className="text-xs font-bold text-emerald-700">Passed</span>
                    ) : (
                      <span className="text-xs font-bold text-rose-700">Needs Improvement</span>
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Timing & Telemetry</div>
                  <div className="text-xs text-slate-700 font-semibold mt-0.5">
                    Submitted: {data.attempt?.submitted_at ? new Date(data.attempt.submitted_at).toLocaleTimeString() : 'In Progress'}
                  </div>
                  <div className="text-xs text-slate-500">
                    Infractions: <strong className="text-rose-600">{data.proctoring_logs?.length || 0}</strong>
                  </div>
                </div>
              </div>

              {/* MCQ Answers Section */}
              {data.mcq_answers && data.mcq_answers.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-[#241044] uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-[#7655D9]" />
                    <span>Multiple Choice Responses ({data.mcq_answers.length} Questions)</span>
                  </h3>

                  <div className="space-y-3">
                    {data.mcq_answers.map((ans, idx) => (
                      <div
                        key={ans.answer_id || idx}
                        className={`p-4 rounded-xl border text-xs space-y-2 ${
                          ans.is_selected_correct
                            ? 'bg-emerald-50/40 border-emerald-200'
                            : ans.selected_option_id
                            ? 'bg-rose-50/40 border-rose-200'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-bold text-slate-800">
                            Q{idx + 1}. {ans.question_text}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              ans.is_selected_correct
                                ? 'bg-emerald-100 text-emerald-800'
                                : ans.selected_option_id
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {ans.is_selected_correct
                              ? `+${ans.question_marks} Marks`
                              : ans.selected_option_id
                              ? `0 Marks (Incorrect)`
                              : 'Unanswered'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1">
                          <div className="p-2 bg-white rounded-lg border">
                            <span className="font-bold text-slate-500">Selected Answer: </span>
                            <span className={ans.is_selected_correct ? 'text-emerald-800 font-bold' : 'text-rose-800 font-semibold'}>
                              {ans.selected_option_text || 'None selected'}
                            </span>
                          </div>
                          <div className="p-2 bg-white rounded-lg border">
                            <span className="font-bold text-slate-500">Correct Answer: </span>
                            <span className="text-emerald-800 font-bold">
                              {ans.correct_option_text || 'Option marked as correct'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Coding Submissions Section */}
              {data.coding_submissions && data.coding_submissions.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-[#241044] uppercase tracking-wider flex items-center gap-1.5">
                    <Code2 className="w-4 h-4 text-[#7655D9]" />
                    <span>Algorithmic Code Submissions ({data.coding_submissions.length})</span>
                  </h3>

                  <div className="space-y-4">
                    {data.coding_submissions.map((cs) => (
                      <div key={cs.id} className="p-4 bg-slate-900 rounded-2xl text-slate-100 space-y-3 border border-slate-800">
                        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                          <div>
                            <span className="font-bold text-xs text-white">{cs.question_text}</span>
                            <div className="text-[11px] text-slate-400">
                              Language: <strong className="text-indigo-400 uppercase">{cs.language}</strong> • Executed in Docker
                            </div>
                          </div>
                          <div className="text-right">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                cs.status === 'passed'
                                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                  : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                              }`}
                            >
                              {cs.status.toUpperCase()} ({cs.score} Marks)
                            </span>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Test Cases: {cs.test_cases_passed} / {cs.test_cases_total} Passed
                            </div>
                          </div>
                        </div>

                        <div>
                          <pre className="p-3 bg-black/60 rounded-xl text-xs font-mono text-emerald-300 overflow-x-auto max-h-48 border border-slate-800">
                            {cs.source_code}
                          </pre>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Proctoring Logs Section */}
              {data.proctoring_logs && data.proctoring_logs.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-[#241044] uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-rose-600" />
                    <span>Proctoring Infractions & Telemetry ({data.proctoring_logs.length})</span>
                  </h3>
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 divide-y divide-slate-200 max-h-36 overflow-y-auto text-xs">
                    {data.proctoring_logs.map((log) => (
                      <div key={log.id} className="py-1.5 flex items-center justify-between">
                        <span className="font-semibold text-rose-800">{log.event_type}</span>
                        <span className="text-[11px] text-slate-400 font-mono">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/80 flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-[#241044] text-white text-xs font-bold rounded-xl transition cursor-pointer"
          >
            Close Evaluation
          </button>
        </div>
      </div>
    </div>
  );
};

export const TeacherSubmissions = () => {
  const [submissions, setSubmissions] = useState([]);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedExamId, setSelectedExamId] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');

  // Details Modal
  const [selectedAttemptId, setSelectedAttemptId] = useState(null);

  useEffect(() => {
    loadData();
  }, [selectedExamId, selectedStatus]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [submissionsRes, examsRes] = await Promise.all([
        getTeacherSubmissions({
          exam_id: selectedExamId || undefined,
          status: selectedStatus || undefined
        }),
        getTeacherExams()
      ]);
      setSubmissions(submissionsRes.submissions || []);
      setExams(examsRes.exams || []);
    } catch (err) {
      console.error('Error fetching submissions:', err);
      setError('Failed to retrieve student submissions.');
    } finally {
      setLoading(false);
    }
  };

  const filteredSubmissions = submissions.filter((sub) => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      sub.student_name?.toLowerCase().includes(term) ||
      sub.student_email?.toLowerCase().includes(term) ||
      sub.exam_title?.toLowerCase().includes(term) ||
      sub.subject?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
        <div className="flex items-center space-x-3">
          <div className="p-3 bg-purple-50 text-[#241044] rounded-2xl">
            <GraduationCap className="w-6 h-6 text-[#7655D9]" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-800 tracking-tight">Student Submissions & Evaluation</h1>
            <p className="text-sm text-slate-500">Review completed assessments, MCQ auto-grading, and coding scores</p>
          </div>
        </div>

        <button
          onClick={loadData}
          disabled={loading}
          className="p-2.5 text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition border border-slate-200 self-start sm:self-auto"
          title="Refresh"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-800 text-sm rounded-2xl flex items-center space-x-2">
          <XCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col md:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by candidate name, email, or exam title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#7655D9] transition"
          />
        </div>

        <div className="flex items-center space-x-2 w-full md:w-auto">
          {/* Exam Filter */}
          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#7655D9]"
          >
            <option value="">All Examinations</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#7655D9]"
          >
            <option value="">All Submissions</option>
            <option value="submitted">Submitted</option>
            <option value="evaluated">Evaluated</option>
          </select>
        </div>
      </div>

      {/* Submissions Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#7655D9]" />
            <p className="text-sm">Loading candidate submissions...</p>
          </div>
        ) : filteredSubmissions.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <GraduationCap className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            <p className="text-sm">No student submissions found matching your filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50/75 border-b border-slate-100 text-xs font-bold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-4">Candidate</th>
                  <th className="px-6 py-4">Assessment</th>
                  <th className="px-6 py-4">Score</th>
                  <th className="px-6 py-4">Grade</th>
                  <th className="px-6 py-4">Submitted At</th>
                  <th className="px-6 py-4">Proctoring</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredSubmissions.map((sub) => (
                  <tr key={sub.attempt_id} className="hover:bg-slate-50/50 transition">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900">{sub.student_name}</div>
                      <div className="text-[11px] text-slate-400">{sub.student_email}</div>
                    </td>

                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-800">{sub.exam_title}</div>
                      <span className="text-[10px] text-[#7655D9] font-bold uppercase">{sub.subject}</span>
                    </td>

                    <td className="px-6 py-4 font-bold text-slate-900">
                      {sub.total_obtained ?? 0} / {sub.exam_total_marks}
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          sub.passed
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {sub.passed ? 'PASSED' : 'FAILED'} ({sub.percentage ?? 0}%)
                      </span>
                    </td>

                    <td className="px-6 py-4 text-slate-500">
                      {sub.submitted_at ? new Date(sub.submitted_at).toLocaleString() : 'In Progress'}
                    </td>

                    <td className="px-6 py-4">
                      {sub.infractions_count > 0 ? (
                        <span className="inline-flex items-center gap-1 text-rose-600 font-bold bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                          <AlertTriangle className="w-3 h-3" />
                          <span>{sub.infractions_count} Flagged</span>
                        </span>
                      ) : (
                        <span className="text-emerald-600 font-medium flex items-center gap-1">
                          <CheckCircle className="w-3 h-3" />
                          <span>Clean</span>
                        </span>
                      )}
                    </td>

                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => setSelectedAttemptId(sub.attempt_id)}
                        className="inline-flex items-center space-x-1 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-[#7655D9] font-bold rounded-lg border border-purple-200 transition cursor-pointer"
                        title="Review submission answers"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Review</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review Modal */}
      <SubmissionDetailsModal
        isOpen={!!selectedAttemptId}
        attemptId={selectedAttemptId}
        onClose={() => setSelectedAttemptId(null)}
      />
    </div>
  );
};

export default TeacherSubmissions;
