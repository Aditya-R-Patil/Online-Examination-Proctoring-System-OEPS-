import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getStudentDashboardSummary } from '../../services/dashboardService';
import StatCard from '../../components/dashboard/StatCard';
import ExamCard from '../../components/dashboard/ExamCard';
import {
  PlayCircle,
  Calendar,
  FileCheck,
  Award,
  ShieldCheck,
  RefreshCw,
  AlertCircle,
  BookOpen,
  ArrowRight
} from 'lucide-react';

export const StudentDashboard = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getStudentDashboardSummary();
      setData(res);
    } catch (err) {
      setError(
        err.response?.data?.message || 'Failed to load student dashboard. Please retry.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const metrics = data?.metrics || {};
  const ongoingExams = data?.ongoing_exams || [];
  const upcomingExams = data?.upcoming_exams || [];
  const recentResults = data?.recent_results || [];

  const handleEnterExam = (exam) => {
    // In Phase 5/6, this will route into the proctored test environment
    alert(`Entering exam: ${exam.title} (${exam.subject})`);
  };

  return (
    <div className="space-y-8">
      {/* Top Verified Student Welcome Banner */}
      <div className="bg-brand-surface rounded-2xl p-6 lg:p-8 border border-purple-100 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-semantic-success border border-emerald-200 mb-2">
            <span className="w-2 h-2 rounded-full bg-semantic-success animate-pulse"></span>
            <span>Account Verified &bull; Exam Sitting Permitted</span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-bold text-brand-primary tracking-tight">
            Student Assessment Portal
          </h1>
          <p className="text-sm text-gray-500 mt-1 max-w-xl">
            Access your active proctored tests, review upcoming institutional schedules, and inspect official grades.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={fetchSummary}
            disabled={loading}
            className="inline-flex items-center space-x-2 px-4 py-2.5 bg-brand-bg hover:bg-purple-100 text-brand-text rounded-xl text-xs font-semibold border border-purple-200 transition disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <Link
            to="/student/exams"
            className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-brand-secondary hover:bg-opacity-95 text-white rounded-xl text-xs font-bold shadow-sm transition"
          >
            <span>All Exams</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-semantic-danger flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={fetchSummary} className="font-bold underline text-xs">
            Retry
          </button>
        </div>
      )}

      {/* KPI StatCards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Ongoing Live Exams"
          value={metrics.ongoing_count}
          icon={PlayCircle}
          subtitle="Ready to take right now"
          badgeText={metrics.ongoing_count > 0 ? 'Action Required' : 'None Active'}
          badgeType={metrics.ongoing_count > 0 ? 'success' : 'default'}
        />
        <StatCard
          title="Upcoming Exams"
          value={metrics.upcoming_count}
          icon={Calendar}
          subtitle="Scheduled in future"
        />
        <StatCard
          title="Completed Attempts"
          value={metrics.completed_attempts_count}
          icon={FileCheck}
          subtitle="Submitted for grading"
        />
        <StatCard
          title="Passed Assessments"
          value={metrics.passed_results_count}
          icon={Award}
          subtitle="Official passing results"
          badgeText="Verified"
          badgeType="success"
        />
      </div>

      {/* Live / Ongoing Exams Section */}
      {ongoingExams.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-semantic-success animate-ping"></span>
              <h3 className="text-lg font-bold text-brand-primary">Live Ongoing Examinations</h3>
            </div>
            <span className="text-xs text-gray-500 font-medium">
              Proctored Environment Ready
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ongoingExams.map((exam) => (
              <ExamCard
                key={exam.id}
                exam={exam}
                type="ongoing"
                onEnter={handleEnterExam}
              />
            ))}
          </div>
        </div>
      )}

      {/* Upcoming Exams Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-brand-primary">Upcoming Scheduled Exams</h3>
          <Link
            to="/student/exams"
            className="text-xs font-bold text-brand-secondary hover:underline"
          >
            View Schedule
          </Link>
        </div>

        {upcomingExams.length === 0 ? (
          <div className="bg-brand-surface rounded-2xl p-8 border border-purple-100 text-center text-xs text-gray-400">
            No upcoming examinations currently scheduled for your cohort.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {upcomingExams.map((exam) => (
              <ExamCard key={exam.id} exam={exam} type="upcoming" />
            ))}
          </div>
        )}
      </div>

      {/* Recent Graded Results Table */}
      <div className="bg-brand-surface rounded-2xl p-6 border border-purple-100 shadow-xs flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-brand-primary">Official Examination Outcomes</h3>
            <p className="text-xs text-gray-400 mt-0.5">
              Strictly graded results with final score calculations and letter grades.
            </p>
          </div>
          <Link
            to="/student/results"
            className="text-xs font-bold text-brand-secondary hover:underline"
          >
            Full Academic History
          </Link>
        </div>

        <div className="overflow-x-auto">
          {recentResults.length === 0 ? (
            <div className="text-center py-12 text-xs text-gray-400">
              No graded examination results published yet.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-purple-100 text-gray-400 uppercase font-bold text-[10px]">
                  <th className="pb-3">Examination</th>
                  <th className="pb-3">MCQ Marks</th>
                  <th className="pb-3">Coding Marks</th>
                  <th className="pb-3">Total Obtained</th>
                  <th className="pb-3">Grade</th>
                  <th className="pb-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-50">
                {recentResults.map((result) => (
                  <tr key={result.result_id} className="hover:bg-purple-50/30 transition">
                    <td className="py-3 pr-2">
                      <div className="font-bold text-brand-text">{result.exam_title}</div>
                      <div className="text-[11px] text-gray-400">{result.subject}</div>
                    </td>
                    <td className="py-3 text-gray-600">{result.mcq_marks}</td>
                    <td className="py-3 text-gray-600">{result.coding_marks}</td>
                    <td className="py-3 font-semibold text-brand-text">
                      {result.total_obtained} ({result.percentage}%)
                    </td>
                    <td className="py-3 font-bold text-brand-primary">{result.grade || 'N/A'}</td>
                    <td className="py-3">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          result.passed === 1
                            ? 'bg-emerald-50 text-semantic-success border-emerald-200'
                            : 'bg-red-50 text-semantic-danger border-red-200'
                        }`}
                      >
                        {result.passed === 1 ? 'Passed' : 'Failed'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

export default StudentDashboard;
