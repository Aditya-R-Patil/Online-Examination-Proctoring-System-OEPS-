import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { getAdminDashboardStats } from '../../services/dashboardService';
import StatCard from '../../components/dashboard/StatCard';
import ActivityFeed from '../../components/dashboard/ActivityFeed';
import {
  Users,
  GraduationCap,
  BookOpen,
  FileCheck2,
  Percent,
  Clock,
  ShieldCheck,
  RefreshCw,
  AlertCircle,
  ArrowRight
} from 'lucide-react';

export const AdminDashboard = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminDashboardStats();
      setData(res);
    } catch (err) {
      setError(
        err.response?.data?.message || 'Failed to load administrator statistics. Please retry.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const metrics = data?.metrics || {};
  const recent = data?.recent_activity || {};

  return (
    <div className="space-y-8">
      {/* Top Banner with Quick Actions */}
      <div className="bg-brand-surface rounded-2xl p-6 lg:p-8 border border-purple-100 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-semibold bg-purple-50 text-brand-secondary border border-purple-100 mb-2">
            <span className="w-2 h-2 rounded-full bg-semantic-success"></span>
            <span>Administrator Control Center</span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-bold text-brand-primary tracking-tight">
            Institutional Overview
          </h1>
          <p className="text-sm text-gray-500 mt-1 max-w-xl">
            Real-time analytics across candidates, verified faculty, proctored examinations, and verification queues.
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
            to="/admin/verifications"
            className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-brand-secondary hover:bg-opacity-95 text-white rounded-xl text-xs font-bold shadow-sm transition"
          >
            <span>Review IDs</span>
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
          <button onClick={fetchStats} className="font-bold underline text-xs">
            Retry
          </button>
        </div>
      )}

      {/* KPI Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard
          title="Total Students"
          value={metrics.total_students}
          icon={GraduationCap}
          subtitle="Enrolled candidates"
        />
        <StatCard
          title="Total Teachers"
          value={metrics.total_teachers}
          icon={Users}
          subtitle="Verified faculty accounts"
        />
        <StatCard
          title="Total Exams"
          value={metrics.total_exams}
          icon={BookOpen}
          subtitle="Scheduled & completed"
        />
        <StatCard
          title="Submissions"
          value={metrics.total_submissions}
          icon={FileCheck2}
          subtitle="Evaluated attempts"
        />
        <StatCard
          title="Overall Pass Rate"
          value={`${metrics.pass_percentage || 0}%`}
          icon={Percent}
          subtitle="Calculated performance"
          badgeText="Verified"
          badgeType="success"
        />
        <StatCard
          title="Pending Reviews"
          value={metrics.pending_verifications}
          icon={Clock}
          subtitle="College ID queue"
          badgeText={metrics.pending_verifications > 0 ? 'Action Needed' : 'Clear'}
          badgeType={metrics.pending_verifications > 0 ? 'warning' : 'success'}
        />
      </div>

      {/* Quick Navigation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Link
          to="/admin/verifications"
          className="p-6 bg-brand-surface rounded-2xl border border-purple-100 hover:border-brand-secondary shadow-xs hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-brand-secondary flex items-center justify-center mb-3 group-hover:scale-105 transition">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-base text-brand-primary">Student Verifications</h3>
          <p className="text-xs text-gray-500 mt-1">
            Review submitted college IDs, approve candidates, or issue document re-upload requests.
          </p>
        </Link>

        <Link
          to="/admin/teachers"
          className="p-6 bg-brand-surface rounded-2xl border border-purple-100 hover:border-brand-secondary shadow-xs hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-brand-secondary flex items-center justify-center mb-3 group-hover:scale-105 transition">
            <Users className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-base text-brand-primary">Faculty Administration</h3>
          <p className="text-xs text-gray-500 mt-1">
            Create teacher accounts with strict 12-round bcrypt hashes and RBAC enforcement.
          </p>
        </Link>

        <Link
          to="/admin/exams"
          className="p-6 bg-brand-surface rounded-2xl border border-purple-100 hover:border-brand-secondary shadow-xs hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-brand-secondary flex items-center justify-center mb-3 group-hover:scale-105 transition">
            <BookOpen className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-base text-brand-primary">Exam Supervision</h3>
          <p className="text-xs text-gray-500 mt-1">
            Audit platform examinations, anti-cheat telemetry, and proctoring logs.
          </p>
        </Link>
      </div>

      {/* Recent System Activity Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <ActivityFeed
          title="Recent Registrations"
          items={recent.registrations}
          type="registrations"
          emptyMessage="No new registrations recorded."
        />
        <ActivityFeed
          title="ID Verification Updates"
          items={recent.verifications}
          type="verifications"
          emptyMessage="No pending verifications."
        />
        <ActivityFeed
          title="Recent Exam Submissions"
          items={recent.submissions}
          type="submissions"
          emptyMessage="No exam submissions submitted yet."
        />
      </div>
    </div>
  );
};

export default AdminDashboard;
