import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { Menu, Bell, LogOut, User as UserIcon } from 'lucide-react';

export const Navbar = ({ onToggleSidebar }) => {
  const { user, logout } = useAuth();

  const getInitials = (name) => {
    if (!name) return 'U';
    return name
      .split(' ')
      .map((part) => part[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const getRoleBadgeStyle = (role) => {
    switch (role) {
      case 'admin':
        return 'bg-purple-100 text-brand-primary border-purple-200';
      case 'teacher':
        return 'bg-indigo-50 text-brand-secondary border-indigo-200';
      case 'student':
        return 'bg-violet-50 text-violet-700 border-violet-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  return (
    <header className="h-16 bg-brand-surface border-b border-purple-100 px-4 lg:px-8 flex items-center justify-between sticky top-0 z-30 shadow-xs">
      {/* Left: Mobile Sidebar Toggle */}
      <div className="flex items-center space-x-3">
        <button
          onClick={onToggleSidebar}
          className="p-2 rounded-lg text-brand-text hover:bg-brand-bg lg:hidden"
          aria-label="Toggle navigation menu"
        >
          <Menu className="w-5 h-5 text-brand-primary" />
        </button>
        <div className="hidden sm:block">
          <span className="text-xs font-semibold text-brand-secondary uppercase tracking-wider">
            OEPS
          </span>
          <span className="text-xs text-gray-400 mx-2">/</span>
          <span className="text-xs font-medium text-gray-600 capitalize">
            {user?.role} Portal
          </span>
        </div>
      </div>

      {/* Right: Notifications, User Profile & Logout */}
      <div className="flex items-center space-x-4">
        {/* Notification Bell */}
        <button
          className="relative p-2 rounded-lg text-gray-500 hover:text-brand-primary hover:bg-brand-bg transition"
          aria-label="View notifications"
        >
          <Bell className="w-5 h-5" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-semantic-danger"></span>
        </button>

        {/* User Profile Capsule */}
        <div className="flex items-center space-x-3 pl-3 border-l border-gray-200">
          <div className="w-9 h-9 rounded-full bg-brand-secondary text-white font-semibold text-xs flex items-center justify-center shadow-xs">
            {getInitials(user?.name)}
          </div>
          <div className="hidden md:flex flex-col text-left">
            <span className="text-sm font-semibold text-brand-text leading-tight">
              {user?.name || user?.email || 'User'}
            </span>
            <div className="flex items-center space-x-1.5 mt-0.5">
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border capitalize ${getRoleBadgeStyle(
                  user?.role
                )}`}
              >
                {user?.role}
              </span>
              {user?.status && (
                <span className="text-[10px] text-gray-400 capitalize">
                  &bull; {user.status}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Sign Out Button */}
        <button
          onClick={logout}
          className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 hover:text-semantic-danger hover:bg-red-50 rounded-lg transition border border-gray-200 hover:border-red-200"
          title="Sign out of your account"
        >
          <LogOut className="w-4 h-4" />
          <span className="hidden sm:inline">Logout</span>
        </button>
      </div>
    </header>
  );
};

export default Navbar;
