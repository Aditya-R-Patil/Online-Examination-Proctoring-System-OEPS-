import React, { useState } from 'react';
import { addCodingQuestion } from '../../services/teacherService';
import {
  X,
  Code2,
  PlusCircle,
  Trash2,
  CheckCircle,
  AlertCircle,
  Clock,
  Eye,
  EyeOff,
  Cpu
} from 'lucide-react';

export const AddCodingQuestionModal = ({ isOpen, exam, onClose, onQuestionAdded }) => {
  const [questionText, setQuestionText] = useState('');
  const [problemStatement, setProblemStatement] = useState('');
  const [constraints, setConstraints] = useState('');
  const [sampleInput, setSampleInput] = useState('');
  const [sampleOutput, setSampleOutput] = useState('');
  const [marks, setMarks] = useState(20);
  const [timeLimitMs, setTimeLimitMs] = useState(3000);
  const [allowedLanguages, setAllowedLanguages] = useState(['python', 'java', 'cpp']);
  const [testCases, setTestCases] = useState([
    { input_data: '', expected_output: '', is_hidden: false },
    { input_data: '', expected_output: '', is_hidden: true }
  ]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen || !exam) return null;

  const toggleLanguage = (lang) => {
    setAllowedLanguages((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang]
    );
  };

  const handleTestCaseChange = (index, field, value) => {
    setTestCases((prev) => {
      const copy = [...prev];
      copy[index][field] = value;
      return copy;
    });
  };

  const addTestCase = (isHidden = true) => {
    setTestCases((prev) => [
      ...prev,
      { input_data: '', expected_output: '', is_hidden: isHidden }
    ]);
  };

  const removeTestCase = (index) => {
    setTestCases((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!questionText.trim()) {
      setError('Problem title is required.');
      return;
    }
    if (!problemStatement.trim()) {
      setError('Problem statement is required.');
      return;
    }
    if (allowedLanguages.length === 0) {
      setError('Select at least one allowed programming language.');
      return;
    }

    const validTestCases = testCases.filter(
      (tc) => tc.input_data.trim() !== '' || tc.expected_output.trim() !== ''
    );

    if (validTestCases.length === 0) {
      setError('Please provide at least one test case.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        question_text: questionText.trim(),
        problem_statement: problemStatement.trim(),
        constraints: constraints.trim(),
        sample_input: sampleInput.trim(),
        sample_output: sampleOutput.trim(),
        marks: Number(marks) || 10,
        time_limit_ms: Number(timeLimitMs) || 3000,
        allowed_languages: allowedLanguages,
        test_cases: validTestCases.map((tc) => ({
          input_data: tc.input_data,
          expected_output: tc.expected_output,
          is_hidden: Boolean(tc.is_hidden)
        }))
      };

      const res = await addCodingQuestion(exam.id, payload);
      onQuestionAdded(res);
      onClose();
    } catch (err) {
      console.error('Failed to add coding question:', err);
      setError(err.response?.data?.message || 'Failed to save coding question.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-2xl my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 flex-shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-indigo-50 text-[#7655D9] rounded-xl">
              <Code2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800">Add Coding Challenge</h3>
              <p className="text-xs text-slate-500">{exam.title} ({exam.subject})</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5 flex-1">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Title & Marks */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-3 space-y-1">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Problem Title *
              </label>
              <input
                type="text"
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                placeholder="e.g. Find the Maximum Subarray Sum"
                className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#7655D9] transition"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Marks *
              </label>
              <input
                type="number"
                min="1"
                max="100"
                value={marks}
                onChange={(e) => setMarks(e.target.value)}
                className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#7655D9] transition font-semibold"
                required
              />
            </div>
          </div>

          {/* Problem Statement */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Problem Statement *
            </label>
            <textarea
              rows={4}
              value={problemStatement}
              onChange={(e) => setProblemStatement(e.target.value)}
              placeholder="Describe the problem, input format, output format, and requirements..."
              className="w-full text-sm p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#7655D9] transition font-sans"
              required
            />
          </div>

          {/* Constraints & Limits */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Constraints (Optional)
              </label>
              <textarea
                rows={2}
                value={constraints}
                onChange={(e) => setConstraints(e.target.value)}
                placeholder="e.g. 1 <= N <= 10^5, -10^9 <= A[i] <= 10^9"
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#7655D9] transition font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-indigo-600" />
                <span>Time Limit (ms)</span>
              </label>
              <input
                type="number"
                min="500"
                max="10000"
                step="500"
                value={timeLimitMs}
                onChange={(e) => setTimeLimitMs(e.target.value)}
                className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#7655D9] transition font-semibold"
              />
              <p className="text-[11px] text-slate-400">Default: 3000 ms. Maximum: 10000 ms.</p>
            </div>
          </div>

          {/* Allowed Languages */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Allowed Programming Languages
            </label>
            <div className="flex flex-wrap gap-3">
              {[
                { id: 'python', label: 'Python 3' },
                { id: 'java', label: 'Java 17' },
                { id: 'cpp', label: 'C++ 17' }
              ].map((lang) => {
                const isChecked = allowedLanguages.includes(lang.id);
                return (
                  <label
                    key={lang.id}
                    onClick={() => toggleLanguage(lang.id)}
                    className={`flex items-center space-x-2 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
                      isChecked
                        ? 'border-[#7655D9] bg-indigo-50/50 text-[#241044]'
                        : 'border-slate-200 text-slate-500 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => {}}
                      className="rounded text-[#7655D9] focus:ring-0"
                    />
                    <span>{lang.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Sample I/O */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Sample Input
              </label>
              <textarea
                rows={2}
                value={sampleInput}
                onChange={(e) => setSampleInput(e.target.value)}
                placeholder="4&#10;1 -2 3 4"
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#7655D9] font-mono transition"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Sample Expected Output
              </label>
              <textarea
                rows={2}
                value={sampleOutput}
                onChange={(e) => setSampleOutput(e.target.value)}
                placeholder="7"
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#7655D9] font-mono transition"
              />
            </div>
          </div>

          {/* Test Cases List */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Evaluation Test Cases</h4>
                <p className="text-[11px] text-slate-400">
                  Public test cases are shown to students. Hidden test cases evaluate official submissions.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => addTestCase(false)}
                  className="px-2.5 py-1 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>+ Public Test</span>
                </button>
                <button
                  type="button"
                  onClick={() => addTestCase(true)}
                  className="px-2.5 py-1 text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 rounded-lg transition flex items-center gap-1"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>+ Hidden Test</span>
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {testCases.map((tc, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-xl border transition space-y-2 ${
                    tc.is_hidden
                      ? 'border-purple-200 bg-purple-50/20'
                      : 'border-slate-200 bg-slate-50/30'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-700">Case #{idx + 1}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          tc.is_hidden
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {tc.is_hidden ? 'HIDDEN (OFFICIAL)' : 'SAMPLE (PUBLIC)'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] text-slate-500 flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={tc.is_hidden}
                          onChange={(e) => handleTestCaseChange(idx, 'is_hidden', e.target.checked)}
                          className="rounded text-[#7655D9] focus:ring-0"
                        />
                        <span>Hidden</span>
                      </label>
                      {testCases.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeTestCase(idx)}
                          className="text-slate-400 hover:text-red-600 transition p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase">Input Data</label>
                      <textarea
                        rows={2}
                        value={tc.input_data}
                        onChange={(e) => handleTestCaseChange(idx, 'input_data', e.target.value)}
                        placeholder="Stdin input data..."
                        className="w-full text-xs p-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-[#7655D9] font-mono bg-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase">Expected Output</label>
                      <textarea
                        rows={2}
                        value={tc.expected_output}
                        onChange={(e) => handleTestCaseChange(idx, 'expected_output', e.target.value)}
                        placeholder="Expected stdout output..."
                        className="w-full text-xs p-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-[#7655D9] font-mono bg-white"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100 flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 text-xs font-bold text-slate-600 rounded-xl hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 bg-[#241044] hover:bg-[#1a0c33] text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50 flex items-center gap-1.5"
            >
              {loading ? (
                <span>Saving Challenge...</span>
              ) : (
                <>
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>Create Coding Challenge</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddCodingQuestionModal;
