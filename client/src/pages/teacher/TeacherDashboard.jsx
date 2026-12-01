import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { getTeacherDashboardStats } from '../../services/dashboardService';
import StatCard from '../../components/dashboard/StatCard';
import {
  BookOpen,
  PlayCircle,
  CheckCircle2,
  Users,
  PlusCircle,
  FileQuestion,
  GraduationCap,
  RefreshCw,
  AlertCircle,
  Clock,
  Award
} from 'lucide-react';

export const TeacherDashboard = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getTeacherDashboardStats();
      setData(res);
    } catch (err) {
      setError(
        err.response?.data?.message || 'Failed to load faculty statistics. Please retry.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const metrics = data?.metrics || {};
  const recentExams = data?.recent_exams || [];
  const recentSubmissions = data?.recent_submissions || [];

  const getStatusBadge = (status) => {
    switch (status) {
      case 'active':
        return 'bg-emerald-50 text-semantic-success border-emerald-200';
      case 'scheduled':
        return 'bg-purple-50 text-brand-secondary border-purple-200';
      case 'completed':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'draft':
        return 'bg-gray-100 text-gray-600 border-gray-200';
      default:
        return 'bg-gray-100 text-gray-600 border-gray-200';
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="space-y-8">
      {/* Banner */}
      <div className="bg-brand-surface rounded-2xl p-6 lg:p-8 border border-purple-100 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-semibold bg-purple-50 text-brand-secondary border border-purple-100 mb-2">
            <span className="w-2 h-2 rounded-full bg-semantic-success"></span>
            <span>Faculty Examination Portal</span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-bold text-brand-primary tracking-tight">
            Academic Assessments Overview
          </h1>
          <p className="text-sm text-gray-500 mt-1 max-w-xl">
            Monitor created tests, active proctoring sessions, enrolled student cohorts, and grading queues.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={fetchStats}
            disabled={loading}
            className="inline-flex items-center space-x-2 px-4 py-2.5 bg-brand-bg hover:bg-purple-100 text-brand-text rounded-xl text-xs font-semibold border border-purple-200 transition disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <Link
            to="/teacher/exams"
            className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-brand-secondary hover:bg-opacity-95 text-white rounded-xl text-xs font-bold shadow-sm transition"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>New Examination</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-semantic-danger flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={fetchStats} className="font-bold underline text-xs">
            Retry
          </button>
        </div>
      )}

      {/* KPI Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Total Exams Created"
          value={metrics.total_exams_created}
          icon={BookOpen}
          subtitle="All created assessments"
        />
        <StatCard
          title="Active Exams"
          value={metrics.active_exams}
          icon={PlayCircle}
          subtitle="Currently ongoing sessions"
          badgeText={metrics.active_exams > 0 ? 'Live Now' : 'Idle'}
          badgeType={metrics.active_exams > 0 ? 'success' : 'default'}
        />
        <StatCard
          title="Completed Exams"
          value={metrics.completed_exams}
          icon={CheckCircle2}
          subtitle="Concluded or ended assessments"
        />
        <StatCard
          title="Enrolled Students"
          value={metrics.total_distinct_students}
          icon={Users}
          subtitle="Assigned to your tests"
        />
      </div>

      {/* Two-Column Grid: Recent Exams & Recent Submissions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Recent Exams Table */}
        <div className="bg-brand-surface rounded-2xl p-6 border border-purple-100 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-brand-primary">Your Recent Examinations</h3>
            <Link to="/teacher/exams" className="text-xs font-bold text-brand-secondary hover:underline">
              View All
            </Link>
          </div>

          <div className="flex-1 overflow-x-auto">
            {recentExams.length === 0 ? (
              <div className="text-center py-12 text-xs text-gray-400">
                You have not created any examinations yet.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-purple-100 text-gray-400 uppercase font-bold text-[10px]">
                    <th className="pb-3">Title &amp; Subject</th>
                    <th className="pb-3">Duration</th>
                    <th className="pb-3">Marks</th>
                    <th className="pb-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-50">
                  {recentExams.map((exam) => (
                    <tr key={exam.id} className="hover:bg-purple-50/30 transition">
                      <td className="py-3 pr-2">
                        <div className="font-bold text-brand-text">{exam.title}</div>
                        <div className="text-[11px] text-gray-400">{exam.subject}</div>
                      </td>
                      <td className="py-3 text-gray-600">{exam.duration_minutes}m</td>
                      <td className="py-3 text-gray-600">
                        {exam.passing_marks} / {exam.total_marks}
                      </td>
                      <td className="py-3">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border capitalize ${getStatusBadge(
                            exam.status
                          )}`}
                        >
                          {exam.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Recent Submissions Table */}
        <div className="bg-brand-surface rounded-2xl p-6 border border-purple-100 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-brand-primary">Recent Student Submissions</h3>
            <Link
              to="/teacher/submissions"
              className="text-xs font-bold text-brand-secondary hover:underline"
            >
              View All
            </Link>
          </div>

          <div className="flex-1 overflow-x-auto">
            {recentSubmissions.length === 0 ? (
              <div className="text-center py-12 text-xs text-gray-400">
                No student submissions received yet for your examinations.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-purple-100 text-gray-400 uppercase font-bold text-[10px]">
                    <th className="pb-3">Candidate</th>
                    <th className="pb-3">Exam</th>
                    <th className="pb-3">Score</th>
                    <th className="pb-3">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-50">
                  {recentSubmissions.map((sub) => (
                    <tr key={sub.attempt_id} className="hover:bg-purple-50/30 transition">
                      <td className="py-3 pr-2">
                        <div className="font-bold text-brand-text">{sub.student_name}</div>
                        <div className="text-[11px] text-gray-400">{sub.student_email}</div>
                      </td>
                      <td className="py-3 text-gray-600 max-w-[140px] truncate">
                        {sub.exam_title}
                      </td>
                      <td className="py-3 font-semibold text-brand-text">
                        {sub.total_obtained !== null ? `${sub.total_obtained} (${sub.percentage}%)` : 'Evaluating'}
                      </td>
                      <td className="py-3">
                        {sub.passed !== null ? (
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                              sub.passed === 1
                                ? 'bg-emerald-50 text-semantic-success border-emerald-200'
                                : 'bg-red-50 text-semantic-danger border-red-200'
                            }`}
                          >
                            {sub.passed === 1 ? 'Passed' : 'Failed'}
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-amber-50 text-semantic-warning border-amber-200">
                            Submitted
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TeacherDashboard;
