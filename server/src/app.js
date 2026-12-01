const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const healthRoutes = require('./routes/healthRoutes');
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const teacherRoutes = require('./routes/teacherRoutes');
const studentRoutes = require('./routes/studentRoutes');

const app = express();

// Security headers
app.use(helmet());

// CORS configuration - strict origin whitelist
const allowedOrigins = [
  process.env.CLIENT_URL || 'http://localhost:5173',
  'http://localhost:3000'
];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin header (PowerShell, cURL, server-to-server tools)
      if (!origin) {
        return callback(null, true);
      }
      // Allow strictly whitelisted browser origins
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      // Explicitly reject all other browser origins
      return callback(new Error('CORS request rejected: Origin not allowed.'));
    },
    credentials: true
  })
);

// Request parsing
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Logging
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Routes
app.use('/api', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/teacher', teacherRoutes);
app.use('/api/student', studentRoutes);

// Fallback 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'NotFound',
    message: `Endpoint ${req.method} ${req.originalUrl} not found`
  });
});

// Global error handler - safe JSON responses, zero leak of internals, SQL details, or err.message
app.use((err, req, res, next) => {
  // Safe internal logging without leaking sensitive internals or SQL details
  if (err.message && err.message.includes('CORS')) {
    console.warn('[CORS] Blocked unauthorized origin request.');
    return res.status(403).json({
      error: 'Forbidden',
      message: 'Access denied by CORS policy.'
    });
  }

  console.error('[ServerError] An internal error occurred while processing the request.');

  const statusCode = err.status || err.statusCode || 500;

  if (statusCode === 400) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Invalid request payload format.'
    });
  }

  return res.status(statusCode === 403 ? 403 : 500).json({
    error: statusCode === 403 ? 'Forbidden' : 'InternalServerError',
    message: statusCode === 403
      ? 'Access denied by security policy.'
      : 'An unexpected error occurred. Please contact the administrator.'
  });
});

module.exports = app;
