const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/database');
const { validatePassword, validateEmail, validateName } = require('../utils/validators');

/**
 * POST /api/auth/student/signup
 * Public endpoint for student self-registration
 * Enforces strong password policy, forces role='student' and status='pending', returns 409 on duplicate
 */
async function studentSignup(req, res) {
  const { name, email, password } = req.body || {};

  // 1. Validate name
  if (!validateName(name)) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Name must be a valid string between 2 and 100 characters.'
    });
  }

  // 2. Validate email
  if (!validateEmail(email)) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'A valid email address is required.'
    });
  }

  // 3. Validate password complexity
  const passwordCheck = validatePassword(password);
  if (!passwordCheck.isValid) {
    return res.status(400).json({
      error: 'BadRequest',
      message: passwordCheck.message
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const trimmedName = name.trim();

  let connection;
  try {
    connection = await pool.getConnection();

    // 4. Check for duplicate email
    const [existing] = await connection.query(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        error: 'Conflict',
        message: 'An account with this email address already exists.'
      });
    }

    // 5. Hash password with bcrypt (12 salt rounds)
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // 6. Insert new student - strictly force role='student' and status='pending'
    const [result] = await connection.query(
      'INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, "student", "pending")',
      [trimmedName, normalizedEmail, passwordHash]
    );

    // 7. Generate initial token for student to upload College ID
    const jwtSecret = process.env.JWT_SECRET;
    const expiresIn = process.env.JWT_EXPIRES_IN || '24h';
    const token = jwt.sign(
      { id: result.insertId, email: normalizedEmail, role: 'student' },
      jwtSecret,
      { algorithm: 'HS256', expiresIn }
    );

    return res.status(201).json({
      message: 'Student registration successful. Account is pending College ID verification.',
      token,
      user: {
        id: result.insertId,
        name: trimmedName,
        email: normalizedEmail,
        role: 'student',
        status: 'pending'
      }
    });
  } catch (error) {
    console.error('[AuthController] Student registration error occurred.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'An unexpected error occurred during registration.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * POST /api/auth/login
 * Authenticates user credentials, verifies status, and returns a signed JWT
 */
async function login(req, res) {
  const { email, password } = req.body || {};

  // 1. Strict input validation: must be non-empty strings
  if (
    !email ||
    !password ||
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    email.trim().length === 0 ||
    password.length === 0
  ) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Valid email and password strings are required.'
    });
  }

  const normalizedEmail = email.trim().toLowerCase();

  let connection;
  try {
    connection = await pool.getConnection();

    // 2. Fetch user by email using parameterized query
    const [rows] = await connection.query(
      'SELECT id, name, email, password_hash, role, status FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );

    if (rows.length === 0) {
      // Use generic error to avoid email enumeration
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid email or password.'
      });
    }

    const user = rows[0];

    // 3. Verify password using bcryptjs
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid email or password.'
      });
    }

    const jwtSecret = process.env.JWT_SECRET;
    const expiresIn = process.env.JWT_EXPIRES_IN || '24h';

    if (!jwtSecret) {
      console.error('[AuthController] Configuration error: JWT_SECRET missing from server/.env');
      return res.status(500).json({
        error: 'InternalServerError',
        message: 'Authentication service configuration error.'
      });
    }

    // 4. Verify account status
    if (user.status === 'pending') {
      // Issue verification token so student can check status / re-upload ID, but lock regular login
      const verificationToken = jwt.sign(
        { id: user.id, email: user.email, role: user.role },
        jwtSecret,
        { algorithm: 'HS256', expiresIn }
      );

      return res.status(403).json({
        error: 'AccountPendingVerification',
        message: 'Your account is pending administrator verification. Please wait for ID approval.',
        token: verificationToken,
        status: 'pending'
      });
    }

    if (user.status === 'suspended') {
      return res.status(403).json({
        error: 'AccountSuspended',
        message: 'Your account has been suspended. Please contact the administrator.'
      });
    }

    if (user.status !== 'active') {
      return res.status(403).json({
        error: 'AccountInactive',
        message: `Account is inactive (status: ${user.status}). Access denied.`
      });
    }

    // 5. Generate active JWT token with explicit HS256 algorithm
    const tokenPayload = {
      id: user.id,
      email: user.email,
      role: user.role
    };

    const token = jwt.sign(tokenPayload, jwtSecret, {
      algorithm: 'HS256',
      expiresIn
    });

    // 6. Return response with safe user details (NEVER password_hash)
    return res.status(200).json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status
      }
    });
  } catch (error) {
    // Safe generic logging without leaking database queries or driver details
    console.error('[AuthController] Authentication processing error occurred during login.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'An error occurred during authentication.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * GET /api/auth/me
 * Returns profile of currently authenticated user
 */
async function getCurrentUser(req, res) {
  return res.status(200).json({
    user: req.user
  });
}

module.exports = {
  studentSignup,
  login,
  getCurrentUser
};
