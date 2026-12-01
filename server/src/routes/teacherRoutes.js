const express = require('express');
const {
  getTeacherDashboardStats,
  getTeacherExams,
  createTeacherExam,
  deleteTeacherExam,
  updateExamSchedule,
  getExamDetails,
  getTeacherQuestions,
  addExamQuestion,
  addCodingQuestion,
  updateCodingQuestion,
  deleteCodingQuestion,
  getExamCodingSubmissions,
  getTeacherSubmissions,
  getSubmissionDetails,
  getActiveStudents,
  assignStudentsToExam,
  updateTeacherExamStatus,
  getExamProctoringLogs
} = require('../controllers/teacherController');
const { authenticate } = require('../middlewares/authMiddleware');
const { authorizeRoles } = require('../middlewares/rbacMiddleware');

const router = express.Router();

// All teacher routes require active Teacher authentication
router.use(authenticate, authorizeRoles('teacher'));

// Teacher Dashboard Analytics
router.get('/dashboard/stats', getTeacherDashboardStats);

// Teacher Exam Management
router.get('/exams', getTeacherExams);
router.post('/exams', createTeacherExam);
router.get('/exams/:examId', getExamDetails);
router.put('/exams/:examId/schedule', updateExamSchedule);
router.delete('/exams/:examId', deleteTeacherExam);
router.patch('/exams/:examId/status', updateTeacherExamStatus);

// Question Bank & Management
router.get('/questions', getTeacherQuestions);
router.post('/exams/:examId/questions', addExamQuestion);
router.post('/exams/:examId/coding-questions', addCodingQuestion);
router.put('/exams/:examId/coding-questions/:questionId', updateCodingQuestion);
router.delete('/exams/:examId/coding-questions/:questionId', deleteCodingQuestion);

// Submissions Review
router.get('/submissions', getTeacherSubmissions);
router.get('/submissions/:attemptId', getSubmissionDetails);
router.get('/exams/:examId/coding-submissions', getExamCodingSubmissions);

// Student Assignment
router.get('/students', getActiveStudents);
router.post('/exams/:examId/assign', assignStudentsToExam);

// Proctoring & Telemetry Review
router.get('/exams/:examId/proctoring/logs', getExamProctoringLogs);

module.exports = router;
