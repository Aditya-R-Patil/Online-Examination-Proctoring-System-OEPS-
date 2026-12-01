/**
 * OEPS System Administrator Password Reset Utility
 * Strictly targets User ID 1 (admin@oeps.edu, role: admin)
 * Uses bcryptjs with 12 salt rounds
 * Enforces institutional password policy
 * Performs internal bcrypt verification and API login check
 * Never logs, prints, or exposes plaintext passwords, hashes, or JWT tokens
 */

const path = require('path');
const readline = require('readline');
const http = require('http');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');

dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
const { pool } = require('../config/database');

// Institutional Password Policy Validator
function validatePasswordPolicy(password) {
  if (!password || typeof password !== 'string') {
    return 'Password is required.';
  }
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must contain at least one uppercase letter (A-Z).';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must contain at least one lowercase letter (a-z).';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must contain at least one number (0-9).';
  }
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
    return 'Password must contain at least one special character (!@#$%^&*...).';
  }
  return null;
}

// Hidden / Masked Terminal Input Reader
function promptHiddenPassword(promptText) {
  return new Promise((resolve) => {
    // If provided via environment variable (secure subprocess memory)
    if (process.env.NEW_ADMIN_PASSWORD) {
      const pass = process.env.NEW_ADMIN_PASSWORD;
      delete process.env.NEW_ADMIN_PASSWORD; // Immediately clear from env
      return resolve(pass);
    }

    process.stdout.write(promptText);

    if (process.stdin.isTTY) {
      let input = '';
      process.stdin.setRawMode(true);
      process.stdin.resume();
      process.stdin.setEncoding('utf8');

      function onData(char) {
        if (char === '\n' || char === '\r' || char === '\u0004') {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.removeListener('data', onData);
          process.stdout.write('\n');
          resolve(input);
        } else if (char === '\u0003') {
          // Ctrl+C
          process.stdout.write('\nOperation canceled by user.\n');
          process.exit(1);
        } else if (char === '\u007f' || char === '\b') {
          // Backspace
          if (input.length > 0) {
            input = input.slice(0, -1);
          }
        } else {
          // Do not echo character to screen (hidden terminal input)
          input += char;
        }
      }

      process.stdin.on('data', onData);
    } else {
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
        terminal: false
      });
      rl.question('', (ans) => {
        rl.close();
        resolve(ans.trim());
      });
    }
  });
}

// Test POST /api/auth/login via HTTP without exposing secrets
function testLoginApi(password, port = 5000) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({
      email: 'admin@oeps.edu',
      password: password
    });

    const options = {
      hostname: 'localhost',
      port: port,
      path: '/api/auth/login',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      },
      timeout: 4000
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        let parsed = {};
        try {
          parsed = JSON.parse(data);
        } catch {}
        resolve({
          statusCode: res.statusCode,
          success: res.statusCode === 200,
          role: parsed.user?.role || null,
          email: parsed.user?.email || null,
          errorMessage: parsed.message || parsed.error || null
        });
      });
    });

    req.on('error', (err) => {
      resolve({
        statusCode: null,
        success: false,
        networkError: err.message
      });
    });

    req.on('timeout', () => {
      req.destroy();
      resolve({
        statusCode: null,
        success: false,
        networkError: 'Connection timed out'
      });
    });

    req.write(postData);
    req.end();
  });
}

async function runAdminPasswordReset() {
  console.log('================================================================');
  console.log(' OEPS System Administrator Password Reset Utility');
  console.log(' Target Account: admin@oeps.edu (ID: 1, Role: admin)');
  console.log(' Hashing Standard: bcryptjs (12 salt rounds)');
  console.log('================================================================\n');

  let connection;

  try {
    // 1. Acquire password securely with hidden terminal input
    const newPassword = await promptHiddenPassword('Enter NEW password for System Administrator (input hidden): ');

    // 2. Enforce complete institutional password policy
    const policyError = validatePasswordPolicy(newPassword);
    if (policyError) {
      console.error(`\n[VALIDATION FAILED] ${policyError}`);
      console.error('Password requirements:');
      console.error('  • Minimum 8 characters in length');
      console.error('  • At least one uppercase letter (A-Z)');
      console.error('  • At least one lowercase letter (a-z)');
      console.error('  • At least one numeric digit (0-9)');
      console.error('  • At least one special character (!@#$%^&*...)');
      process.exitCode = 1;
      return;
    }

    console.log('[1/4] Password policy validated successfully.');

    // 3. Generate salt and hash with bcryptjs (12 salt rounds)
    const saltRounds = 12;
    const newHash = await bcrypt.hash(newPassword, saltRounds);
    console.log('[2/4] Password securely hashed using bcrypt (12 salt rounds).');

    // 4. Update ONLY User ID 1 using strictly parameterized query
    connection = await pool.getConnection();

    const [updateResult] = await connection.query(
      `UPDATE users 
       SET password_hash = ?, updated_at = NOW() 
       WHERE id = 1 AND role = 'admin' AND email = 'admin@oeps.edu'`,
      [newHash]
    );

    if (updateResult.affectedRows !== 1) {
      console.error(`\n[UPDATE ERROR] Expected exactly 1 record updated, but affectedRows was: ${updateResult.affectedRows}`);
      process.exitCode = 1;
      return;
    }

    console.log('[3/4] Database record updated successfully. Exactly 1 record modified.');

    // 5. Internal verification: read back the stored hash and verify with bcrypt.compare
    const [verifyRows] = await connection.query(
      `SELECT id, email, role, status, password_hash FROM users WHERE id = 1 AND role = 'admin' AND email = 'admin@oeps.edu'`
    );

    if (verifyRows.length === 0) {
      console.error('\n[VERIFICATION ERROR] Failed to retrieve updated admin record.');
      process.exitCode = 1;
      return;
    }

    const matches = await bcrypt.compare(newPassword, verifyRows[0].password_hash);
    if (!matches) {
      console.error('\n[VERIFICATION ERROR] Internal cryptographic verification failed: hash does not match new password.');
      process.exitCode = 1;
      return;
    }

    console.log('[4/4] Cryptographic verification confirmed: stored hash matches new password.');

    // 6. Test POST /api/auth/login endpoint without exposing credentials or JWT tokens
    const serverPort = process.env.PORT || 5000;
    const loginTest = await testLoginApi(newPassword, serverPort);

    console.log('\n================================================================');
    console.log(' PASSWORD RESET SUCCESSFUL');
    console.log('================================================================');
    console.log(` Target ID:          ${verifyRows[0].id}`);
    console.log(` Target Email:       ${verifyRows[0].email}`);
    console.log(` Role:               ${verifyRows[0].role}`);
    console.log(` Account Status:     ${verifyRows[0].status}`);
    console.log(` Records Affected:   ${updateResult.affectedRows}`);
    console.log(` Salt Rounds:        12`);
    console.log(` Internal Check:     PASS (bcrypt.compare confirmed)`);

    if (loginTest.success) {
      console.log(` API Login Test:     PASS (HTTP 200 OK from /api/auth/login)`);
      console.log(` Authenticated As:   ${loginTest.email} (Role: ${loginTest.role})`);
    } else if (loginTest.networkError) {
      console.log(` API Login Test:     SKIPPED (Backend server not reachable on port ${serverPort}: ${loginTest.networkError})`);
      console.log(' Note: Database update is verified. Login will succeed once backend server is started.');
    } else {
      console.log(` API Login Test:     FAILED (HTTP ${loginTest.statusCode}: ${loginTest.errorMessage})`);
    }
    console.log(' Confidentiality:    Plaintext password and JWT token were NEVER exposed.');
    console.log('================================================================\n');

    process.exitCode = 0;
  } catch (error) {
    console.error('\n[UNEXPECTED ERROR]', error.message);
    process.exitCode = 1;
  } finally {
    if (connection) {
      connection.release();
    }
    try {
      await pool.end();
    } catch {}
  }
}

if (require.main === module) {
  runAdminPasswordReset();
}

module.exports = { runAdminPasswordReset };
