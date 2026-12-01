import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  LayoutDashboard,
  ShieldCheck,
  Users,
  BookOpen,
  FileQuestion,
  GraduationCap,
  Award,
  X
} from 'lucide-react';

const ADMIN_LINKS = [
  { name: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
  { name: 'Verifications', path: '/admin/verifications', icon: ShieldCheck },
  { name: 'Faculty Accounts', path: '/admin/teachers', icon: Users },
  { name: 'Exams Overview', path: '/admin/exams', icon: BookOpen }
];

const TEACHER_LINKS = [
  { name: 'Dashboard', path: '/teacher/dashboard', icon: LayoutDashboard },
  { name: 'My Exams', path: '/teacher/exams', icon: BookOpen },
  { name: 'Question Bank', path: '/teacher/questions', icon: FileQuestion },
  { name: 'Submissions', path: '/teacher/submissions', icon: GraduationCap }
];

const STUDENT_LINKS = [
  { name: 'Dashboard', path: '/student/dashboard', icon: LayoutDashboard },
  { name: 'Available Exams', path: '/student/exams', icon: BookOpen },
  { name: 'My Results', path: '/student/results', icon: Award }
];

export const Sidebar = ({ isOpen, onClose }) => {
  const { user } = useAuth();

  const getLinks = () => {
    if (user?.role === 'admin') return ADMIN_LINKS;
    if (user?.role === 'teacher') return TEACHER_LINKS;
    if (user?.role === 'student') return STUDENT_LINKS;
    return [];
  };

  const roleLabel = {
    admin: 'Admin Console',
    teacher: 'Faculty Portal',
    student: 'Student Portal'
  }[user?.role] || 'OEPS Portal';

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden transition-opacity"
          onClick={onClose}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-brand-primary text-white flex flex-col transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-6 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-brand-secondary flex items-center justify-center text-white font-bold text-lg shadow">
              O
            </div>
            <div>
              <div className="font-bold text-base leading-tight tracking-tight">OEPS</div>
              <div className="text-[11px] text-brand-accent tracking-wide uppercase font-medium">
                {roleLabel}
              </div>
            </div>
          </div>
          {/* Mobile close button */}
          <button
            onClick={onClose}
            className="lg:hidden p-1 rounded-md text-purple-200 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
          {getLinks().map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => onClose && onClose()}
                className={({ isActive }) =>
                  `flex items-center space-x-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-brand-secondary text-white shadow-sm'
                      : 'text-purple-200 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{item.name}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Footer info */}
        <div className="p-4 border-t border-white/10 text-xs text-purple-300">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-semantic-success"></span>
            <span>Online Proctoring Ready</span>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
