import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldAlert,
  Search,
  Filter,
  RefreshCw,
  AlertTriangle,
  Eye,
  Camera,
  WifiOff,
  Maximize2,
  Clock
} from 'lucide-react';

export const ProctoringLogsModal = ({ isOpen, exam, onClose, fetchLogsFn }) => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  useEffect(() => {
    if (isOpen && exam && fetchLogsFn) {
      loadLogs();
      setSearch('');
      setTypeFilter('');
    }
  }, [isOpen, exam]);

  const loadLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLogsFn(exam.id);
      setLogs(data.logs || []);
    } catch (err) {
      console.error('Failed to load proctoring logs:', err);
      setError(err.response?.data?.message || 'Failed to retrieve proctoring telemetry.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !exam) return null;

  const filteredLogs = logs.filter((log) => {
    const matchesSearch =
      (log.student_name && log.student_name.toLowerCase().includes(search.toLowerCase())) ||
      (log.student_email && log.student_email.toLowerCase().includes(search.toLowerCase()));
    const matchesType = !typeFilter || log.event_type === typeFilter;
    return matchesSearch && matchesType;
  });

  const getEventBadge = (type) => {
    switch (type) {
      case 'tab_switch':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
            <Eye className="w-3 h-3" />
            <span>Tab Switch</span>
          </span>
        );
      case 'focus_loss':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-100 text-orange-800 border border-orange-200">
            <AlertTriangle className="w-3 h-3" />
            <span>Focus Loss</span>
          </span>
        );
      case 'fullscreen_exit':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200">
            <Maximize2 className="w-3 h-3" />
            <span>Fullscreen Exit</span>
          </span>
        );
      case 'camera_off':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800 border border-red-200">
            <Camera className="w-3 h-3" />
            <span>Camera Disabled</span>
          </span>
        );
      case 'connection_loss':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-200">
            <WifiOff className="w-3 h-3" />
            <span>Connection Loss</span>
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
            {type}
          </span>
        );
    }
  };

  // Counts
  const counts = {
    tab_switch: logs.filter((l) => l.event_type === 'tab_switch').length,
    focus_loss: logs.filter((l) => l.event_type === 'focus_loss').length,
    fullscreen_exit: logs.filter((l) => l.event_type === 'fullscreen_exit').length,
    camera_off: logs.filter((l) => l.event_type === 'camera_off').length,
    connection_loss: logs.filter((l) => l.event_type === 'connection_loss').length
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-4xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800">Proctoring Telemetry Logs</h3>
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

        {/* Content */}
        <div className="p-6 space-y-4">
          {/* Summary Pills */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            <button
              onClick={() => setTypeFilter(typeFilter === 'tab_switch' ? '' : 'tab_switch')}
              className={`p-2.5 rounded-xl border text-center transition ${
                typeFilter === 'tab_switch'
                  ? 'border-amber-400 bg-amber-50 font-bold text-amber-900'
                  : 'border-slate-100 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <div className="font-bold text-base text-amber-700">{counts.tab_switch}</div>
              <div>Tab Switches</div>
            </button>
            <button
              onClick={() => setTypeFilter(typeFilter === 'focus_loss' ? '' : 'focus_loss')}
              className={`p-2.5 rounded-xl border text-center transition ${
                typeFilter === 'focus_loss'
                  ? 'border-orange-400 bg-orange-50 font-bold text-orange-900'
                  : 'border-slate-100 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <div className="font-bold text-base text-orange-700">{counts.focus_loss}</div>
              <div>Focus Loss</div>
            </button>
            <button
              onClick={() => setTypeFilter(typeFilter === 'fullscreen_exit' ? '' : 'fullscreen_exit')}
              className={`p-2.5 rounded-xl border text-center transition ${
                typeFilter === 'fullscreen_exit'
                  ? 'border-rose-400 bg-rose-50 font-bold text-rose-900'
                  : 'border-slate-100 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <div className="font-bold text-base text-rose-700">{counts.fullscreen_exit}</div>
              <div>Fullscreen Exit</div>
            </button>
            <button
              onClick={() => setTypeFilter(typeFilter === 'camera_off' ? '' : 'camera_off')}
              className={`p-2.5 rounded-xl border text-center transition ${
                typeFilter === 'camera_off'
                  ? 'border-red-400 bg-red-50 font-bold text-red-900'
                  : 'border-slate-100 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <div className="font-bold text-base text-red-700">{counts.camera_off}</div>
              <div>Camera Off</div>
            </button>
            <button
              onClick={() => setTypeFilter(typeFilter === 'connection_loss' ? '' : 'connection_loss')}
              className={`p-2.5 rounded-xl border text-center transition ${
                typeFilter === 'connection_loss'
                  ? 'border-purple-400 bg-purple-50 font-bold text-purple-900'
                  : 'border-slate-100 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <div className="font-bold text-base text-[#7655D9]">{counts.connection_loss}</div>
              <div>Net Drop</div>
            </button>
          </div>

          {/* Search & Filter Bar */}
          <div className="flex items-center space-x-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search candidate by name or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#7655D9] transition"
              />
            </div>
            {typeFilter && (
              <button
                onClick={() => setTypeFilter('')}
                className="px-3 py-2 text-xs font-semibold text-[#7655D9] hover:bg-indigo-50 rounded-xl transition"
              >
                Clear Filter
              </button>
            )}
            <button
              onClick={loadLogs}
              disabled={loading}
              className="p-2 border border-slate-200 text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-50 transition"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Logs Table */}
          <div className="border border-slate-100 rounded-xl overflow-hidden max-h-96 overflow-y-auto">
            {loading ? (
              <div className="p-12 text-center text-xs text-slate-400">Loading proctoring events...</div>
            ) : filteredLogs.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-400">
                <ShieldAlert className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                <p>No proctoring infractions recorded for this examination.</p>
              </div>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50/75 border-b border-slate-100 font-bold text-slate-500 uppercase tracking-wider sticky top-0">
                  <tr>
                    <th className="px-4 py-3">Candidate</th>
                    <th className="px-4 py-3">Event Classification</th>
                    <th className="px-4 py-3">Telemetry Context</th>
                    <th className="px-4 py-3">Server Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.map((log) => {
                    let metaText = '-';
                    if (log.event_metadata) {
                      try {
                        const parsed = typeof log.event_metadata === 'string' ? JSON.parse(log.event_metadata) : log.event_metadata;
                        metaText = parsed.detail || parsed.action || JSON.stringify(parsed);
                      } catch {
                        metaText = String(log.event_metadata);
                      }
                    }

                    return (
                      <tr key={log.id} className="hover:bg-slate-50/50 transition">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">{log.student_name}</div>
                          <div className="text-slate-400 text-[11px]">{log.student_email}</div>
                        </td>
                        <td className="px-4 py-3">
                          {getEventBadge(log.event_type)}
                        </td>
                        <td className="px-4 py-3 text-slate-600 max-w-xs truncate" title={metaText}>
                          {metaText}
                        </td>
                        <td className="px-4 py-3 text-slate-400 font-mono text-[11px]">
                          {new Date(log.timestamp).toLocaleTimeString()} • {new Date(log.timestamp).toLocaleDateString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Showing {filteredLogs.length} of {logs.length} logged events</span>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProctoringLogsModal;
