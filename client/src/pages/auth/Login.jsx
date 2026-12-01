import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ShieldCheck, Mail, Lock, AlertCircle, ArrowRight, RefreshCw } from 'lucide-react';

export const Login = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (!email.trim() || !password) {
      setErrorMessage('Please enter both your email address and password.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await login(email, password);

      if (result.success) {
        const { role } = result.user;
        if (role === 'admin') {
          navigate('/admin/dashboard', { replace: true });
        } else if (role === 'teacher') {
          navigate('/teacher/dashboard', { replace: true });
        } else if (role === 'student') {
          navigate('/student/dashboard', { replace: true });
        } else {
          navigate('/', { replace: true });
        }
      } else if (result.pending) {
        // Pending student account: redirect to verification workflow
        navigate('/student/verification', { replace: true });
      } else {
        setErrorMessage(result.error || 'Authentication failed. Please try again.');
      }
    } catch {
      setErrorMessage('An unexpected error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        {/* Brand Icon & Heading */}
        <div className="mx-auto w-14 h-14 rounded-2xl bg-brand-primary flex items-center justify-center text-white font-bold text-2xl shadow-lg border border-purple-200">
          O
        </div>
        <h2 className="mt-4 text-2xl font-bold tracking-tight text-brand-primary">
          Sign In to OEPS
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Online Examination &amp; Proctoring System
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-brand-surface py-8 px-6 shadow-sm rounded-2xl border border-purple-100 sm:px-10">
          {errorMessage && (
            <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 flex items-start space-x-3 text-semantic-danger text-sm">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form className="space-y-5" onSubmit={handleSubmit}>
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold uppercase tracking-wider text-brand-text mb-1.5"
              >
                Institutional Email
              </label>
              <div className="relative rounded-lg shadow-xs">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@institution.edu"
                  className="block w-full pl-10 pr-3.5 py-2.5 text-sm border border-purple-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-secondary focus:border-brand-secondary bg-white text-brand-text"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold uppercase tracking-wider text-brand-text mb-1.5"
              >
                Password
              </label>
              <div className="relative rounded-lg shadow-xs">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;"
                  className="block w-full pl-10 pr-3.5 py-2.5 text-sm border border-purple-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-secondary focus:border-brand-secondary bg-white text-brand-text"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex justify-center items-center space-x-2 py-2.5 px-4 rounded-lg shadow text-sm font-semibold text-white bg-brand-secondary hover:bg-opacity-95 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-secondary transition disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Verifying Credentials...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Student self-registration link */}
          <div className="mt-6 pt-6 border-t border-purple-100 text-center">
            <p className="text-xs text-gray-600">
              New student candidate?{' '}
              <Link
                to="/register"
                className="font-semibold text-brand-secondary hover:underline"
              >
                Create your student account
              </Link>
            </p>
          </div>
        </div>

        {/* Security badge footer */}
        <div className="mt-6 flex items-center justify-center space-x-1.5 text-xs text-gray-500">
          <ShieldCheck className="w-4 h-4 text-brand-secondary" />
          <span>Protected with AES-256 JWT Authentication &amp; RBAC</span>
        </div>
      </div>
    </div>
  );
};

export default Login;
