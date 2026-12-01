import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

/**
 * Ensures pending students are locked strictly into the verification flow,
 * preventing any attempt to navigate to general student or app routes.
 * Also prevents active students, teachers, or administrators from lingering on the verification screen.
 * Supports both wrapping children and acting as a nested route layout via Outlet.
 */
export const VerificationGuard = ({ children }) => {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Redirect admin or teacher away from student verification route
  if (location.pathname === '/student/verification') {
    if (user.role === 'admin') {
      return <Navigate to="/admin/dashboard" replace />;
    }
    if (user.role === 'teacher') {
      return <Navigate to="/teacher/dashboard" replace />;
    }
  }

  // Pending student trying to access any route other than verification
  if (user.role === 'student' && user.status === 'pending') {
    if (location.pathname !== '/student/verification') {
      return <Navigate to="/student/verification" replace />;
    }
  }

  // Active student trying to access verification route
  if (user.role === 'student' && user.status === 'active') {
    if (location.pathname === '/student/verification') {
      return <Navigate to="/student/dashboard" replace />;
    }
  }

  return children ? children : <Outlet />;
};

export default VerificationGuard;
