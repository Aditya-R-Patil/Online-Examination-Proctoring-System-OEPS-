const express = require('express');
const { authenticate } = require('../middlewares/authMiddleware');
const { authorizeRoles } = require('../middlewares/rbacMiddleware');
const { uploadCollegeIdFile } = require('../middlewares/uploadMiddleware');
const {
  uploadCollegeId,
  getStudentVerificationStatus
} = require('../controllers/verificationController');
const {
  getStudentDashboardSummary,
  getStudentExams,
  getStudentExamDetails,
  startStudentExam,
  saveStudentAnswer,
  submitStudentExam,
  getStudentExamResult,
  recordProctoringEvent,
  runStudentCodingSample,
  saveStudentCodingDraft,
  submitStudentCodingQuestion,
  getStudentCodingSubmission
} = require('../controllers/studentController');

const router = express.Router();

// All routes require student authentication
router.use(authenticate, authorizeRoles('student'));

// Student Dashboard Summary
router.get('/dashboard/summary', getStudentDashboardSummary);

// Student Exams & Evaluation
router.get('/exams', getStudentExams);
router.get('/exams/:examId', getStudentExamDetails);
router.post('/exams/:examId/start', startStudentExam);
router.post('/exams/:examId/answers', saveStudentAnswer);
router.post('/exams/:examId/submit', submitStudentExam);
router.get('/exams/:examId/result', getStudentExamResult);

// Student Coding Sandbox & Evaluation
router.post('/exams/:examId/coding/:questionId/run', runStudentCodingSample);
router.post('/exams/:examId/coding/:questionId/draft', saveStudentCodingDraft);
router.post('/exams/:examId/coding/:questionId/submit', submitStudentCodingQuestion);
router.get('/exams/:examId/coding/:questionId/submission', getStudentCodingSubmission);

// Suspicious Activity & Proctoring Telemetry
router.post('/exams/:examId/proctoring/events', recordProctoringEvent);

// Verification self-service routes
router.post('/verification/upload', uploadCollegeIdFile, uploadCollegeId);
router.get('/verification/status', getStudentVerificationStatus);

module.exports = router;
