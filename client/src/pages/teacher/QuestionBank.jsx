import React, { useState, useEffect } from 'react';
import { getTeacherQuestions, getTeacherExams } from '../../services/teacherService';
import AddQuestionModal from '../../components/teacher/AddQuestionModal';
import AddCodingQuestionModal from '../../components/teacher/AddCodingQuestionModal';
import {
  FileQuestion,
  Search,
  Filter,
  RefreshCw,
  Plus,
  Code2,
  CheckCircle,
  HelpCircle,
  Award,
  BookOpen,
  AlertCircle
} from 'lucide-react';

export const QuestionBank = () => {
  const [questions, setQuestions] = useState([]);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notification, setNotification] = useState(null);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedExamId, setSelectedExamId] = useState('');
  const [selectedType, setSelectedType] = useState('');

  // Modals
  const [selectedExamForQuestion, setSelectedExamForQuestion] = useState(null);
  const [selectedExamForCoding, setSelectedExamForCoding] = useState(null);

  useEffect(() => {
    loadData();
  }, [selectedExamId, selectedType]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [questionsRes, examsRes] = await Promise.all([
        getTeacherQuestions({
          exam_id: selectedExamId || undefined,
          type: selectedType || undefined
        }),
        getTeacherExams()
      ]);
      setQuestions(questionsRes.questions || []);
      setExams(examsRes.exams || []);
    } catch (err) {
      console.error('Error loading question bank:', err);
      setError('Failed to retrieve question bank.');
    } finally {
      setLoading(false);
    }
  };

  const filteredQuestions = questions.filter((q) => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      q.question_text?.toLowerCase().includes(term) ||
      q.exam_title?.toLowerCase().includes(term) ||
      q.subject?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
        <div className="flex items-center space-x-3">
          <div className="p-3 bg-purple-50 text-[#241044] rounded-2xl">
            <FileQuestion className="w-6 h-6 text-[#7655D9]" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-800 tracking-tight">Question Bank</h1>
            <p className="text-sm text-slate-500">Repository of multiple-choice and algorithmic coding challenges</p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={loadData}
            disabled={loading}
            className="p-2.5 text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition border border-slate-200"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {exams.length > 0 && (
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setSelectedExamForQuestion(exams[0])}
                className="px-3.5 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-[#7655D9] text-xs font-bold rounded-xl transition flex items-center space-x-1.5 border border-indigo-200 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ MCQ</span>
              </button>
              <button
                onClick={() => setSelectedExamForCoding(exams[0])}
                className="px-3.5 py-2.5 bg-[#241044] hover:bg-[#1a0c33] text-white text-xs font-bold rounded-xl transition shadow flex items-center space-x-1.5 cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5 text-indigo-300" />
                <span>+ Coding Problem</span>
              </button>
            </div>
          )}
        </div>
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

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col md:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search questions by text, assessment, or subject..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#7655D9] transition"
          />
        </div>

        <div className="flex items-center space-x-2 w-full md:w-auto">
          {/* Filter by Exam */}
          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#7655D9]"
          >
            <option value="">All Examinations</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title} ({ex.subject})
              </option>
            ))}
          </select>

          {/* Filter by Type */}
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#7655D9]"
          >
            <option value="">All Types</option>
            <option value="mcq">Multiple Choice (MCQ)</option>
            <option value="coding">Algorithmic Coding</option>
          </select>
        </div>
      </div>

      {/* Question List */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center text-slate-400">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#7655D9]" />
          <p className="text-sm">Loading question repository...</p>
        </div>
      ) : filteredQuestions.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center">
          <div className="w-12 h-12 bg-purple-50 text-[#7655D9] rounded-2xl flex items-center justify-center mx-auto mb-3">
            <FileQuestion className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-800">No Questions Found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1 mb-4">
            No questions match your current filters. Add new questions from the button above or select a different examination.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredQuestions.map((q, idx) => (
            <div
              key={q.id}
              className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 hover:shadow-md transition space-y-4"
            >
              {/* Question Meta Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center space-x-2">
                  <span className="font-mono text-xs font-black text-slate-400">#{idx + 1}</span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-[#7655D9]">
                    {q.subject}
                  </span>
                  <span className="text-xs font-semibold text-slate-600 truncate max-w-xs">
                    Exam: <strong className="text-slate-800">{q.exam_title}</strong>
                  </span>
                </div>

                <div className="flex items-center space-x-2">
                  {q.type === 'mcq' ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      MCQ ({q.options?.length || 0} Options)
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-[#241044] border border-purple-200 flex items-center gap-1">
                      <Code2 className="w-3 h-3 text-[#7655D9]" />
                      <span>Coding ({q.test_case_count || 0} Test Cases)</span>
                    </span>
                  )}

                  <span className="text-xs font-bold text-slate-700 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200">
                    {q.marks} Marks {q.negative_marks > 0 && `(-${q.negative_marks})`}
                  </span>
                </div>
              </div>

              {/* Question Text */}
              <div>
                <h3 className="text-sm font-bold text-slate-800 leading-relaxed whitespace-pre-wrap">
                  {q.question_text}
                </h3>
              </div>

              {/* MCQ Options Display */}
              {q.type === 'mcq' && q.options && q.options.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                  {q.options.map((opt, optIdx) => (
                    <div
                      key={opt.id}
                      className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                        opt.is_correct
                          ? 'bg-emerald-50/80 border-emerald-300 text-emerald-900 font-bold'
                          : 'bg-slate-50/60 border-slate-200 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center space-x-2">
                        <span className="font-mono text-[10px] w-5 h-5 rounded-full bg-white flex items-center justify-center border font-bold">
                          {String.fromCharCode(65 + optIdx)}
                        </span>
                        <span>{opt.option_text}</span>
                      </div>
                      {opt.is_correct ? (
                        <span className="text-[10px] uppercase font-bold text-emerald-700 bg-white px-2 py-0.5 rounded border border-emerald-200">
                          Correct
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}

              {/* Coding Problem Specs */}
              {q.type === 'coding' && q.coding_problem && (
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-3">
                  {q.coding_problem.constraints && (
                    <div>
                      <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">Constraints:</span>
                      <pre className="font-mono text-[11px] text-slate-600 bg-white p-2 rounded-lg border mt-1">
                        {q.coding_problem.constraints}
                      </pre>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {q.coding_problem.sample_input && (
                      <div>
                        <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">Sample Input:</span>
                        <pre className="font-mono text-[11px] text-slate-700 bg-white p-2 rounded-lg border mt-1">
                          {q.coding_problem.sample_input}
                        </pre>
                      </div>
                    )}
                    {q.coding_problem.sample_output && (
                      <div>
                        <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">Sample Output:</span>
                        <pre className="font-mono text-[11px] text-slate-700 bg-white p-2 rounded-lg border mt-1">
                          {q.coding_problem.sample_output}
                        </pre>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center space-x-4 text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                    <span>Time Limit: <strong>{q.coding_problem.time_limit_ms}ms</strong></span>
                    <span>Memory Limit: <strong>{q.coding_problem.memory_limit_mb}MB</strong></span>
                    <span>Languages: <strong>Python, Java, C++</strong></span>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Add Modals */}
      <AddQuestionModal
        isOpen={!!selectedExamForQuestion}
        exam={selectedExamForQuestion}
        onClose={() => setSelectedExamForQuestion(null)}
        onQuestionAdded={() => {
          loadData();
          setNotification('MCQ Question added to bank successfully.');
          setTimeout(() => setNotification(null), 3000);
        }}
      />

      <AddCodingQuestionModal
        isOpen={!!selectedExamForCoding}
        exam={selectedExamForCoding}
        onClose={() => setSelectedExamForCoding(null)}
        onQuestionAdded={() => {
          loadData();
          setNotification('Coding Challenge added to bank successfully.');
          setTimeout(() => setNotification(null), 3000);
        }}
      />
    </div>
  );
};

export default QuestionBank;
