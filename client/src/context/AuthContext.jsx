import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Initialize state from localStorage
  useEffect(() => {
    try {
      const storedToken = localStorage.getItem('oeps_token');
      const storedUser = localStorage.getItem('oeps_user');

      if (storedToken && storedUser) {
        const parsedUser = JSON.parse(storedUser);
        setToken(storedToken);
        setUser(parsedUser);
        // Note: For pending students, we NEVER call /api/auth/me because
        // backend authMiddleware restricts pending tokens strictly to verification routes.
      }
    } catch {
      localStorage.removeItem('oeps_token');
      localStorage.removeItem('oeps_user');
      setToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Listen for 401 Unauthorized events from Axios interceptor
  useEffect(() => {
    const handleUnauthorized = () => {
      setToken(null);
      setUser(null);
    };

    window.addEventListener('oeps:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('oeps:unauthorized', handleUnauthorized);
    };
  }, []);

  // Login handler
  const login = useCallback(async (email, password) => {
    try {
      const res = await api.post('/auth/login', { email, password });
      const { token: receivedToken, user: receivedUser } = res.data;

      localStorage.setItem('oeps_token', receivedToken);
      localStorage.setItem('oeps_user', JSON.stringify(receivedUser));

      setToken(receivedToken);
      setUser(receivedUser);

      return { success: true, user: receivedUser };
    } catch (err) {
      // Check for pending student status (HTTP 403 AccountPendingVerification)
      if (
        err.response &&
        err.response.status === 403 &&
        err.response.data?.error === 'AccountPendingVerification'
      ) {
        const verificationToken = err.response.data.token;
        const pendingUser = {
          email: email.trim().toLowerCase(),
          role: 'student',
          status: 'pending'
        };

        if (verificationToken) {
          localStorage.setItem('oeps_token', verificationToken);
          localStorage.setItem('oeps_user', JSON.stringify(pendingUser));
          setToken(verificationToken);
          setUser(pendingUser);
        }

        return {
          success: false,
          pending: true,
          message: err.response.data.message || 'Account pending verification.'
        };
      }

      const errorMessage =
        err.response?.data?.message || 'Login failed. Please check your credentials.';
      return { success: false, error: errorMessage };
    }
  }, []);

  // Student registration handler
  const registerStudent = useCallback(async (name, email, password) => {
    try {
      const res = await api.post('/auth/student/signup', { name, email, password });
      const { token: receivedToken, user: receivedUser } = res.data;

      localStorage.setItem('oeps_token', receivedToken);
      localStorage.setItem('oeps_user', JSON.stringify(receivedUser));

      setToken(receivedToken);
      setUser(receivedUser);

      return { success: true, user: receivedUser };
    } catch (err) {
      const errorMessage =
        err.response?.data?.message || 'Registration failed. Please check your details.';
      return { success: false, error: errorMessage };
    }
  }, []);

  // Logout handler: purges tokens and synchronizes state
  const logout = useCallback(() => {
    localStorage.removeItem('oeps_token');
    localStorage.removeItem('oeps_user');
    setToken(null);
    setUser(null);
  }, []);

  // Updates status to active when student is approved by Admin (no re-login required)
  const markStudentActive = useCallback(() => {
    setUser((prev) => {
      if (!prev) return null;
      const updated = { ...prev, status: 'active' };
      localStorage.setItem('oeps_user', JSON.stringify(updated));
      return updated;
    });
  }, []);

  const isAuthenticated = Boolean(token && user && user.status === 'active');
  const isPending = Boolean(token && user && user.status === 'pending');

  const value = {
    user,
    token,
    isLoading,
    isAuthenticated,
    isPending,
    login,
    registerStudent,
    logout,
    markStudentActive
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
