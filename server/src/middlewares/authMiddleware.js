const jwt = require('jsonwebtoken');
const { pool } = require('../config/database');

/**
 * Validates that an ID is strictly a safe positive integer.
 * Accepts numeric values: Number.isSafeInteger(id) && id > 0.
 * Accepts string values: strictly digit-only matching /^[1-9]\d*$/ with NO whitespace.
 * Rejects booleans, objects, arrays, decimals, negative numbers, zero, and strings with whitespace (" 1 ").
 * Returns the parsed safe integer or null if invalid.
 */
function getValidUserId(id) {
  if (typeof id === 'number') {
    if (Number.isSafeInteger(id) && id > 0) {
      return id;
    }
    return null;
  }
  if (typeof id === 'string') {
    // Strictly reject any whitespace, leading zeros, signs, or non-digits
    if (/^[1-9]\d*$/.test(id)) {
      const parsed = Number(id);
      if (Number.isSafeInteger(parsed) && parsed > 0) {
        return parsed;
      }
    }
    return null;
  }
  return null;
}

/**
 * Normalizes URL pathname for strict routing checks:
 * - Strips query strings
 * - Decodes URL encoded entities
 * - Collapses repeated slashes and removes trailing slashes
 */
function normalizeRequestPath(req) {
  const rawUrl = req.originalUrl || req.url || '';
  const pathWithoutQuery = rawUrl.split('?')[0];
  let decodedPath = '';
  try {
    decodedPath = decodeURIComponent(pathWithoutQuery);
  } catch {
    decodedPath = pathWithoutQuery;
  }
  return decodedPath.replace(/\/+/g, '/').replace(/\/+$/, '').toLowerCase();
}

/**
 * Authentication Middleware
 * Extracts and verifies JWT from Bearer Authorization header
 * Restricts algorithm strictly to HS256, validates payload structure,
 * verifies account state in MySQL, and attaches user to req.user.
 * Pending student tokens are restricted strictly to:
 * - GET /api/student/verification/status
 * - POST /api/student/verification/upload
 */
async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Access denied. Missing or malformed Bearer token.'
    });
  }

  const token = authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Access denied. Token not provided.'
    });
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    console.error('[AuthMiddleware] Configuration error: JWT_SECRET is not configured in server/.env');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Authentication service configuration error.'
    });
  }

  let decoded;
  try {
    // 1. Explicitly restrict signature verification to HS256
    decoded = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        error: 'TokenExpired',
        message: 'Your authentication token has expired. Please log in again.'
      });
    }
    return res.status(401).json({
      error: 'InvalidToken',
      message: 'Authentication failed. Invalid or corrupted token.'
    });
  }

  // 2. Strict User ID validation: must be a safe positive integer (rejects whitespace, booleans, decimals)
  const userId = getValidUserId(decoded && decoded.id);
  if (userId === null) {
    return res.status(401).json({
      error: 'InvalidToken',
      message: 'Authentication failed. Token contains an invalid user identifier.'
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // 3. Verify user exists and check status using parameterized query
    const [rows] = await connection.query(
      'SELECT id, name, email, role, status FROM users WHERE id = ? LIMIT 1',
      [userId]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'User account associated with this token no longer exists.'
      });
    }

    const user = rows[0];

    // 4. Strict status gating:
    // Pending students are allowed access ONLY to exact verification endpoints
    if (user.status === 'pending') {
      const normalizedPath = normalizeRequestPath(req);
      const method = (req.method || '').toUpperCase();

      const isAllowedVerificationRoute =
        (method === 'GET' && normalizedPath === '/api/student/verification/status') ||
        (method === 'POST' && normalizedPath === '/api/student/verification/upload');

      if (!isAllowedVerificationRoute) {
        return res.status(403).json({
          error: 'AccountPendingVerification',
          message: 'Account is pending verification. Access to this resource is restricted.'
        });
      }
    } else if (user.status !== 'active') {
      return res.status(403).json({
        error: 'Forbidden',
        message: `Account is not active (status: ${user.status}). Access denied.`
      });
    }

    // Attach verified user payload to request
    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status
    };

    next();
  } catch (dbError) {
    // Safe generic logging without leaking database queries or driver details
    console.error('[AuthMiddleware] Database verification error occurred while verifying user token.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to verify user credentials.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

module.exports = {
  authenticate,
  getValidUserId,
  normalizeRequestPath
};
