import React from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft } from 'lucide-react';

export const NotFound = () => {
  return (
    <div className="min-h-screen bg-brand-bg flex flex-col justify-center items-center px-4">
      <div className="text-center max-w-md">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-purple-100 flex items-center justify-center text-brand-secondary mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h1 className="text-4xl font-extrabold text-brand-primary tracking-tight">404</h1>
        <h2 className="text-lg font-bold text-brand-text mt-2">Page Not Found</h2>
        <p className="text-xs text-gray-500 mt-1">
          The requested route does not exist or you do not have permission to access it.
        </p>
        <div className="mt-6">
          <Link
            to="/login"
            className="inline-flex items-center space-x-2 px-4 py-2 bg-brand-secondary text-white rounded-lg text-sm font-semibold hover:bg-opacity-95 shadow transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Login</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
