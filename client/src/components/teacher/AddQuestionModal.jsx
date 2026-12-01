import React, { useState } from 'react';
import { addExamQuestion } from '../../services/teacherService';
import { X, HelpCircle, PlusCircle, CheckCircle, AlertCircle } from 'lucide-react';

export const AddQuestionModal = ({ isOpen, exam, onClose, onQuestionAdded }) => {
  const [questionText, setQuestionText] = useState('');
  const [marks, setMarks] = useState(5);
  const [negativeMarks, setNegativeMarks] = useState(0);
  const [options, setOptions] = useState([
    { text: '', isCorrect: true },
    { text: '', isCorrect: false },
    { text: '', isCorrect: false },
    { text: '', isCorrect: false }
  ]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen || !exam) return null;

  const handleOptionTextChange = (index, value) => {
    setOptions((prev) => {
      const updated = [...prev];
      updated[index].text = value;
      return updated;
    });
  };

  const handleSelectCorrect = (index) => {
    setOptions((prev) =>
      prev.map((opt, i) => ({
        ...opt,
        isCorrect: i === index
      }))
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!questionText.trim()) {
      setError('Question text is required.');
      return;
    }

    const filledOptions = options.filter((o) => o.text.trim() !== '');
    if (filledOptions.length < 2) {
      setError('Please provide at least 2 non-empty options.');
      return;
    }

    const hasCorrect = options.some((o) => o.isCorrect && o.text.trim() !== '');
    if (!hasCorrect) {
      setError('Please mark one of your non-empty options as the correct answer.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        type: 'mcq',
        question_text: questionText.trim(),
        marks: Number(marks) || 1,
        negative_marks: Number(negativeMarks) || 0,
        options: options
          .filter((o) => o.text.trim() !== '')
          .map((o, idx) => ({
            option_text: o.text.trim(),
            is_correct: o.isCorrect,
            order_index: idx + 1
          }))
      };

      const res = await addExamQuestion(exam.id, payload);
      onQuestionAdded(res);
      onClose();
    } catch (err) {
      console.error('Failed to add question:', err);
      setError(err.response?.data?.message || 'Failed to save question.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-indigo-50 text-[#7655D9] rounded-xl">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800">Add MCQ Question</h3>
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Question Statement
            </label>
            <textarea
              rows="3"
              required
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="e.g. Which normal form deals with removing transitive functional dependencies?"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#7655D9] transition"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Marks
              </label>
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={marks}
                onChange={(e) => setMarks(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#7655D9] transition"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Negative Marks (Penalty)
              </label>
              <input
                type="number"
                min="0"
                step="0.25"
                value={negativeMarks}
                onChange={(e) => setNegativeMarks(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#7655D9] transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
              Answer Options (Click radio button to mark correct answer)
            </label>
            <div className="space-y-2.5">
              {options.map((opt, idx) => (
                <div
                  key={idx}
                  className={`flex items-center space-x-3 p-2.5 rounded-xl border transition ${
                    opt.isCorrect
                      ? 'border-emerald-300 bg-emerald-50/40'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="correct_option"
                    checked={opt.isCorrect}
                    onChange={() => handleSelectCorrect(idx)}
                    className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={opt.text}
                    onChange={(e) => handleOptionTextChange(idx, e.target.value)}
                    placeholder={`Option ${idx + 1}`}
                    className="flex-1 bg-white px-3 py-1.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#7655D9] transition"
                  />
                  {opt.isCorrect && (
                    <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider px-2 py-0.5 bg-emerald-100 rounded-md">
                      Correct
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl bg-[#241044] hover:bg-[#1a0c33] text-white text-sm font-semibold transition shadow-md shadow-purple-900/10 disabled:opacity-50 flex items-center gap-1.5"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{loading ? 'Saving...' : 'Add Question'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddQuestionModal;
