const express = require('express');
const { studentSignup, login, getCurrentUser } = require('../controllers/authController');
const { authenticate } = require('../middlewares/authMiddleware');
const { authorizeRoles } = require('../middlewares/rbacMiddleware');

const router = express.Router();

// Public Authentication Routes
router.post('/student/signup', studentSignup);
router.post('/login', login);

// Protected Identity Route
router.get('/me', authenticate, getCurrentUser);

// RBAC Verification & Test Routes
router.get('/test/admin', authenticate, authorizeRoles('admin'), (req, res) => {
  res.status(200).json({
    message: 'Authorized: Admin access granted.',
    user: req.user
  });
});

router.get('/test/teacher', authenticate, authorizeRoles('teacher'), (req, res) => {
  res.status(200).json({
    message: 'Authorized: Teacher access granted.',
    user: req.user
  });
});

router.get('/test/student', authenticate, authorizeRoles('student'), (req, res) => {
  res.status(200).json({
    message: 'Authorized: Student access granted.',
    user: req.user
  });
});

router.get('/test/faculty', authenticate, authorizeRoles('admin', 'teacher'), (req, res) => {
  res.status(200).json({
    message: 'Authorized: Faculty/Admin access granted.',
    user: req.user
  });
});

module.exports = router;
