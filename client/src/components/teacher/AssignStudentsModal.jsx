import React, { useState, useEffect } from 'react';
import { getActiveStudents, assignStudentsToExam } from '../../services/teacherService';
import { X, Users, Search, CheckSquare, Square, AlertCircle, CheckCircle2 } from 'lucide-react';

export const AssignStudentsModal = ({ isOpen, exam, onClose, onAssigned }) => {
  const [students, setStudents] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  useEffect(() => {
    if (isOpen && exam) {
      loadStudents();
      setSelectedIds([]);
      setError(null);
      setSuccessMsg(null);
      setSearch('');
    }
  }, [isOpen, exam]);

  const loadStudents = async () => {
    setLoading(true);
    try {
      const data = await getActiveStudents();
      setStudents(data.students || []);
    } catch (err) {
      console.error('Failed to load students:', err);
      setError('Failed to load student roster.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !exam) return null;

  const filteredStudents = students.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.email.toLowerCase().includes(search.toLowerCase())
  );

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedIds.length === filteredStudents.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredStudents.map((s) => s.id));
    }
  };

  const handleAssign = async () => {
    if (selectedIds.length === 0) {
      setError('Please select at least one student.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await assignStudentsToExam(exam.id, selectedIds);
      setSuccessMsg(res.message || 'Students assigned successfully.');
      setTimeout(() => {
        onAssigned();
        onClose();
      }, 1000);
    } catch (err) {
      console.error('Failed to assign students:', err);
      setError(err.response?.data?.message || 'Failed to assign students.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-indigo-50 text-[#7655D9] rounded-xl">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800">Assign Students</h3>
              <p className="text-xs text-slate-500">{exam.title}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-xl flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex items-center space-x-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search students by name or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#7655D9] transition"
              />
            </div>
            {filteredStudents.length > 0 && (
              <button
                type="button"
                onClick={handleSelectAll}
                className="px-3 py-2 text-xs font-semibold text-[#7655D9] hover:bg-indigo-50 rounded-xl transition"
              >
                {selectedIds.length === filteredStudents.length ? 'Deselect All' : 'Select All'}
              </button>
            )}
          </div>

          <div className="max-h-64 overflow-y-auto border border-slate-100 rounded-xl divide-y divide-slate-100">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-400">Loading student roster...</div>
            ) : filteredStudents.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">No active students found.</div>
            ) : (
              filteredStudents.map((s) => {
                const isChecked = selectedIds.includes(s.id);
                return (
                  <div
                    key={s.id}
                    onClick={() => toggleSelect(s.id)}
                    className={`flex items-center space-x-3 p-3 cursor-pointer hover:bg-slate-50 transition ${
                      isChecked ? 'bg-indigo-50/40' : ''
                    }`}
                  >
                    <div className="text-[#7655D9]">
                      {isChecked ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 text-slate-300" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-800 truncate">{s.name}</p>
                      <p className="text-xs text-slate-400 truncate">{s.email}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs text-slate-500 font-medium">
              {selectedIds.length} student(s) selected
            </span>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving || selectedIds.length === 0}
                onClick={handleAssign}
                className="px-5 py-2 rounded-xl bg-[#241044] hover:bg-[#1a0c33] text-white text-sm font-semibold transition disabled:opacity-50"
              >
                {saving ? 'Assigning...' : `Assign (${selectedIds.length})`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AssignStudentsModal;
