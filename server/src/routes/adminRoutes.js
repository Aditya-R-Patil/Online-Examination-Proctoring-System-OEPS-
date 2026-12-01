const express = require('express');
const {
  createTeacher,
  getTeachers,
  getTeacherDetails,
  updateTeacherStatus,
  deleteTeacher,
  getAdminDashboardStats,
  getAdminExams,
  deleteAdminExam,
  getAdminExamProctoringLogs
} = require('../controllers/adminController');
const {
  listVerifications,
  getVerificationDetails,
  streamDocument,
  approveVerification,
  rejectVerification,
  deleteStudent
} = require('../controllers/verificationController');
const { authenticate } = require('../middlewares/authMiddleware');
const { authorizeRoles } = require('../middlewares/rbacMiddleware');

const router = express.Router();

// All routes in adminRoutes require active Admin authentication
router.use(authenticate, authorizeRoles('admin'));

// Admin Dashboard Analytics
router.get('/dashboard/stats', getAdminDashboardStats);

// Institutional Exams Overview
router.get('/exams', getAdminExams);
router.delete('/exams/:examId', deleteAdminExam);
router.get('/exams/:examId/proctoring/logs', getAdminExamProctoringLogs);

// Teacher Management
router.post('/teachers', createTeacher);
router.get('/teachers', getTeachers);
router.get('/teachers/:teacherId', getTeacherDetails);
router.patch('/teachers/:teacherId/status', updateTeacherStatus);
router.delete('/teachers/:teacherId', deleteTeacher);

// Student Verification Management
router.get('/verifications', listVerifications);
router.get('/verifications/:studentId', getVerificationDetails);
router.get('/verifications/:studentId/document', streamDocument);
router.patch('/verifications/:studentId/approve', approveVerification);
router.patch('/verifications/:studentId/reject', rejectVerification);

// Student Management with Physical File Cleanup
router.delete('/students/:studentId', deleteStudent);

module.exports = router;
