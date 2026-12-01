const path = require('path');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');

// Explicitly load server/.env regardless of working directory
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const { pool } = require('../config/database');

async function seedAdmin() {
  console.log('====================================================');
  console.log(' OEPS Initial Admin Account Setup');
  console.log('====================================================');

  let connection;

  try {
    const name = process.env.INITIAL_ADMIN_NAME;
    const email = process.env.INITIAL_ADMIN_EMAIL;
    const password = process.env.INITIAL_ADMIN_PASSWORD;

    // 1. Validate environment configuration safely without exposing values
    if (!name || !email || !password) {
      console.error('Validation Error: Missing required admin configuration in server/.env.');
      console.error('Ensure INITIAL_ADMIN_NAME, INITIAL_ADMIN_EMAIL, and INITIAL_ADMIN_PASSWORD are set.');
      process.exitCode = 1;
      return;
    }

    // Basic email format check
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      console.error('Validation Error: INITIAL_ADMIN_EMAIL is not a valid email address.');
      process.exitCode = 1;
      return;
    }

    // Password length enforcement
    if (password.length < 8) {
      console.error('Validation Error: INITIAL_ADMIN_PASSWORD must be at least 8 characters long.');
      process.exitCode = 1;
      return;
    }

    // 2. Acquire database connection from the pool
    connection = await pool.getConnection();

    // 3. Check for existing admin or duplicate email
    const [existing] = await connection.query(
      'SELECT id, name, email, role, status FROM users WHERE email = ? OR role = "admin" LIMIT 1',
      [email.trim().toLowerCase()]
    );

    if (existing.length > 0) {
      const record = existing[0];
      console.log('Duplicate check: Admin account already exists.');
      console.log('----------------------------------------------------');
      console.log(` Existing ID:    ${record.id}`);
      console.log(` Existing Name:  ${record.name}`);
      console.log(` Existing Email: ${record.email}`);
      console.log(` Role:           ${record.role}`);
      console.log(` Status:         ${record.status}`);
      console.log('----------------------------------------------------');
      console.log('Duplicate creation PREVENTED. No duplicate admin was added.');
      console.log('====================================================');
      process.exitCode = 0;
      return;
    }

    // 4. Hash password with salted bcrypt (cost factor = 12)
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // 5. Insert admin account into MySQL
    const [result] = await connection.query(
      'INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, "admin", "active")',
      [name.trim(), email.trim().toLowerCase(), passwordHash]
    );

    console.log('Status:          SUCCESS [Admin Created]');
    console.log('----------------------------------------------------');
    console.log(` Admin ID:       ${result.insertId}`);
    console.log(` Admin Name:     ${name.trim()}`);
    console.log(` Admin Email:    ${email.trim().toLowerCase()}`);
    console.log(` Role:           admin`);
    console.log(` Status:         active`);
    console.log(` Hash Algorithm: bcrypt (12 salt rounds)`);
    console.log('----------------------------------------------------');
    console.log('Security check: Plain-text password was NEVER stored in DB or logged.');
    console.log('====================================================');
    process.exitCode = 0;
  } catch (error) {
    console.error('Status:          FAILED');
    console.error('Message:         Admin account setup failed. Check server configuration and database connection.');
    console.log('====================================================');
    process.exitCode = 1;
  } finally {
    // Ensure connection is always returned to pool
    if (connection) {
      connection.release();
    }
    // Ensure pool is always closed gracefully
    try {
      await pool.end();
    } catch (poolErr) {
      console.error('Error closing database pool.');
      process.exitCode = 1;
    }
  }
}

seedAdmin();
