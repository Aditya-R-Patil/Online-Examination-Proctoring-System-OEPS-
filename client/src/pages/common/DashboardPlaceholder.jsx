import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { LayoutDashboard, CheckCircle, ShieldCheck } from 'lucide-react';

export const DashboardPlaceholder = ({ title, description }) => {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      {/* Welcome banner */}
      <div className="bg-brand-surface rounded-2xl p-6 lg:p-8 border border-purple-100 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-semibold bg-purple-50 text-brand-secondary border border-purple-100 mb-2">
              <span className="w-2 h-2 rounded-full bg-semantic-success"></span>
              <span className="capitalize">{user?.role} Portal Active</span>
            </div>
            <h1 className="text-2xl lg:text-3xl font-bold text-brand-primary tracking-tight">
              {title || `Welcome, ${user?.name || user?.email}`}
            </h1>
            <p className="text-sm text-gray-500 mt-1 max-w-2xl">
              {description ||
                'Phase 4 Step 1: Frontend Authentication Integration & Common UI Shell initialized.'}
            </p>
          </div>

          <div className="flex items-center space-x-2 text-xs text-gray-500 bg-brand-bg px-4 py-2.5 rounded-xl border border-purple-100">
            <ShieldCheck className="w-4 h-4 text-brand-secondary" />
            <span>Role Verified: <strong className="text-brand-text capitalize">{user?.role}</strong></span>
          </div>
        </div>
      </div>

      {/* Placeholder Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-brand-surface p-6 rounded-2xl border border-purple-100 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
              Authentication
            </span>
            <CheckCircle className="w-5 h-5 text-semantic-success" />
          </div>
          <div className="text-xl font-bold text-brand-primary">JWT + RBAC Active</div>
          <p className="text-xs text-gray-500 mt-2">
            Secure session established with HS256 algorithm and positive integer validation.
          </p>
        </div>

        <div className="bg-brand-surface p-6 rounded-2xl border border-purple-100 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
              Layout Shell
            </span>
            <CheckCircle className="w-5 h-5 text-semantic-success" />
          </div>
          <div className="text-xl font-bold text-brand-primary">Royal Purple Theme</div>
          <p className="text-xs text-gray-500 mt-2">
            Responsive sidebar, top navbar, light mode color tokens, and route guards enabled.
          </p>
        </div>

        <div className="bg-brand-surface p-6 rounded-2xl border border-purple-100 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
              Next Milestone
            </span>
            <LayoutDashboard className="w-5 h-5 text-brand-secondary" />
          </div>
          <div className="text-xl font-bold text-brand-primary">Phase 4 Step 2 Ready</div>
          <p className="text-xs text-gray-500 mt-2">
            Dashboard metrics, charts, student verification dashboard, and real-time activity feeds.
          </p>
        </div>
      </div>
    </div>
  );
};

export default DashboardPlaceholder;
