import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';

// Layout & Route Guards
import AppLayout from './components/layout/AppLayout';
import ProtectedRoute from './components/auth/ProtectedRoute';
import RoleRoute from './components/auth/RoleRoute';
import VerificationGuard from './components/auth/VerificationGuard';

// Auth Pages
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';

// Student Verification Page
import StudentVerification from './pages/student/StudentVerification';

// Full Dashboards for Phase 4 Step 2
import AdminDashboard from './pages/admin/AdminDashboard';
import TeacherDashboard from './pages/teacher/TeacherDashboard';
import StudentDashboard from './pages/student/StudentDashboard';

// Admin Pages for Phase 4 Step 3 & MVP
import AdminVerifications from './pages/admin/AdminVerifications';
import AdminTeachers from './pages/admin/AdminTeachers';
import AdminExams from './pages/admin/AdminExams';

// Teacher Pages
import TeacherExams from './pages/teacher/TeacherExams';
import QuestionBank from './pages/teacher/QuestionBank';
import TeacherSubmissions from './pages/teacher/TeacherSubmissions';

// Student Pages for MVP
import StudentExams from './pages/student/StudentExams';
import TakeExam from './pages/student/TakeExam';

// Placeholders for subsequent phases & 404
import DashboardPlaceholder from './pages/common/DashboardPlaceholder';
import NotFound from './pages/common/NotFound';

// Root redirect handler
const RootRedirect = () => {
  const { user, token } = useAuth();

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role === 'admin') {
    return <Navigate to="/admin/dashboard" replace />;
  }
  if (user.role === 'teacher') {
    return <Navigate to="/teacher/dashboard" replace />;
  }
  if (user.role === 'student') {
    return user.status === 'pending' ? (
      <Navigate to="/student/verification" replace />
    ) : (
      <Navigate to="/student/dashboard" replace />
    );
  }

  return <Navigate to="/login" replace />;
};

function App() {
  return (
    <Routes>
      {/* Public Authentication Routes */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      {/* Protected Student Verification Route (Isolated from common shell) */}
      <Route element={<ProtectedRoute />}>
        <Route
          path="/student/verification"
          element={
            <VerificationGuard>
              <StudentVerification />
            </VerificationGuard>
          }
        />
      </Route>

      {/* Authenticated Application Shell Routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<VerificationGuard />}>
          <Route element={<AppLayout />}>
            {/* Root / Route: Dynamic Redirect based on role */}
            <Route path="/" element={<RootRedirect />} />

            {/* Admin Routes */}
            <Route element={<RoleRoute allowedRoles={['admin']} />}>
              <Route path="/admin/dashboard" element={<AdminDashboard />} />
              <Route path="/admin/verifications" element={<AdminVerifications />} />
              <Route path="/admin/teachers" element={<AdminTeachers />} />
              <Route path="/admin/exams" element={<AdminExams />} />
            </Route>

            {/* Teacher Routes */}
            <Route element={<RoleRoute allowedRoles={['teacher']} />}>
              <Route path="/teacher/dashboard" element={<TeacherDashboard />} />
              <Route path="/teacher/exams" element={<TeacherExams />} />
              <Route path="/teacher/questions" element={<QuestionBank />} />
              <Route path="/teacher/submissions" element={<TeacherSubmissions />} />
            </Route>

            {/* Student Routes (Active Students Only) */}
            <Route element={<RoleRoute allowedRoles={['student']} />}>
              <Route path="/student/dashboard" element={<StudentDashboard />} />
              <Route path="/student/exams" element={<StudentExams />} />
              <Route path="/student/exams/:examId/take" element={<TakeExam />} />
              <Route path="/student/results" element={<StudentExams />} />
            </Route>
          </Route>
        </Route>
      </Route>

      {/* 404 Fallback Route */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default App;
