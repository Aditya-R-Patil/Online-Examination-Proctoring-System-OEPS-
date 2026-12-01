const http = require('http');
const path = require('path');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Load environment variables
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const app = require('../app');
const { pool } = require('../config/database');

const TEST_PASSWORD = 'TestPassword@123';
let serverInstance;
let baseUrl;

// Helper to make HTTP requests
function request(method, pathUrl, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(pathUrl, baseUrl);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let rawData = '';
      res.on('data', (chunk) => { rawData += chunk; });
      res.on('end', () => {
        let parsed = null;
        try {
          parsed = JSON.parse(rawData);
        } catch {
          parsed = rawData;
        }
        resolve({ status: res.statusCode, data: parsed });
      });
    });

    req.on('error', reject);

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function setupTestUsers(connection) {
  const hash = await bcrypt.hash(TEST_PASSWORD, 10);
  const testUsers = [
    ['Test Admin', 'test_admin@oeps.edu', hash, 'admin', 'active'],
    ['Test Teacher', 'test_teacher@oeps.edu', hash, 'teacher', 'active'],
    ['Test Student Active', 'test_student_active@oeps.edu', hash, 'student', 'active'],
    ['Test Student Pending', 'test_student_pending@oeps.edu', hash, 'student', 'pending'],
    ['Test Student Suspended', 'test_student_suspended@oeps.edu', hash, 'student', 'suspended']
  ];

  for (const user of testUsers) {
    await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) 
       VALUES (?, ?, ?, ?, ?) 
       ON DUPLICATE KEY UPDATE name = VALUES(name), password_hash = VALUES(password_hash), role = VALUES(role), status = VALUES(status)`,
      user
    );
  }
}

async function cleanupTestUsers(connection) {
  await connection.query(
    `DELETE FROM users WHERE email IN (
      'test_admin@oeps.edu',
      'test_teacher@oeps.edu',
      'test_student_active@oeps.edu',
      'test_student_pending@oeps.edu',
      'test_student_suspended@oeps.edu'
    )`
  );
}

async function runAuthTests() {
  console.log('========================================================');
  console.log(' OEPS Phase 2 Step 4: JWT, Auth & RBAC Test Suite');
  console.log('========================================================');

  let passed = 0;
  let failed = 0;

  function assert(condition, testName, details = '') {
    if (condition) {
      console.log(`  [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${testName} - ${details}`);
      failed++;
    }
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // 1. Setup mock users for testing
    console.log('\n[1/4] Preparing test accounts in MySQL...');
    await setupTestUsers(connection);
    console.log('Test accounts seeded successfully.');

    // 2. Start HTTP server on ephemeral port
    console.log('\n[2/4] Starting test HTTP server...');
    await new Promise((resolve) => {
      serverInstance = app.listen(0, () => {
        const port = serverInstance.address().port;
        baseUrl = `http://localhost:${port}`;
        console.log(`Test server running at: ${baseUrl}`);
        resolve();
      });
    });

    console.log('\n[3/4] Running Authentication Tests...');

    // Test 1: Successful Login (Active Admin)
    const adminLogin = await request('POST', '/api/auth/login', {}, {
      email: 'test_admin@oeps.edu',
      password: TEST_PASSWORD
    });
    assert(
      adminLogin.status === 200 && adminLogin.data.token && adminLogin.data.user.role === 'admin' && !adminLogin.data.user.password_hash,
      '1. Successful Login returns 200, JWT token, safe user object, without password_hash',
      JSON.stringify(adminLogin.data)
    );
    const adminToken = adminLogin.data.token;

    // Test 2: Successful Login (Active Student)
    const studentLogin = await request('POST', '/api/auth/login', {}, {
      email: 'test_student_active@oeps.edu',
      password: TEST_PASSWORD
    });
    assert(
      studentLogin.status === 200 && studentLogin.data.token && studentLogin.data.user.role === 'student',
      '2. Student login returns 200 with student role',
      JSON.stringify(studentLogin.data)
    );
    const studentToken = studentLogin.data.token;

    // Test 3: Incorrect Password
    const wrongPass = await request('POST', '/api/auth/login', {}, {
      email: 'test_admin@oeps.edu',
      password: 'WrongPassword@999'
    });
    assert(
      wrongPass.status === 401 && wrongPass.data.error === 'Unauthorized',
      '3. Incorrect password returns 401 Unauthorized',
      JSON.stringify(wrongPass.data)
    );

    // Test 4: Non-existent Email
    const unknownUser = await request('POST', '/api/auth/login', {}, {
      email: 'nonexistent_user_9999@oeps.edu',
      password: TEST_PASSWORD
    });
    assert(
      unknownUser.status === 401,
      '4. Non-existent email returns 401 Unauthorized',
      JSON.stringify(unknownUser.data)
    );

    // Test 5: Inactive Account (Pending ID Verification)
    const pendingLogin = await request('POST', '/api/auth/login', {}, {
      email: 'test_student_pending@oeps.edu',
      password: TEST_PASSWORD
    });
    assert(
      pendingLogin.status === 403 && pendingLogin.data.error === 'AccountPendingVerification',
      '5. Pending student account rejected with 403 AccountPendingVerification',
      JSON.stringify(pendingLogin.data)
    );

    // Test 6: Inactive Account (Suspended)
    const suspendedLogin = await request('POST', '/api/auth/login', {}, {
      email: 'test_student_suspended@oeps.edu',
      password: TEST_PASSWORD
    });
    assert(
      suspendedLogin.status === 403 && suspendedLogin.data.error === 'AccountSuspended',
      '6. Suspended account rejected with 403 AccountSuspended',
      JSON.stringify(suspendedLogin.data)
    );

    console.log('\n[4/4] Running Middleware & RBAC Authorization Tests...');

    // Test 7: Missing JWT Token
    const noToken = await request('GET', '/api/auth/test/admin');
    assert(
      noToken.status === 401,
      '7. Protected route without Authorization header returns 401 Unauthorized',
      JSON.stringify(noToken.data)
    );

    // Test 8: Invalid / Corrupted JWT Token
    const badToken = await request('GET', '/api/auth/test/admin', {
      Authorization: 'Bearer invalid.token.signature123'
    });
    assert(
      badToken.status === 401 && badToken.data.error === 'InvalidToken',
      '8. Corrupted JWT signature returns 401 InvalidToken',
      JSON.stringify(badToken.data)
    );

    // Test 9: Expired JWT Token
    const expiredToken = jwt.sign(
      { id: 1, email: 'test_admin@oeps.edu', role: 'admin' },
      process.env.JWT_SECRET,
      { expiresIn: '-1s' }
    );
    const expiredRes = await request('GET', '/api/auth/test/admin', {
      Authorization: `Bearer ${expiredToken}`
    });
    assert(
      expiredRes.status === 401 && expiredRes.data.error === 'TokenExpired',
      '9. Expired JWT token returns 401 TokenExpired',
      JSON.stringify(expiredRes.data)
    );

    // Test 10: RBAC: Admin accessing Admin route
    const adminAccess = await request('GET', '/api/auth/test/admin', {
      Authorization: `Bearer ${adminToken}`
    });
    assert(
      adminAccess.status === 200 && adminAccess.data.message.includes('Admin access granted'),
      '10. RBAC: Admin can access /api/auth/test/admin (200 OK)',
      JSON.stringify(adminAccess.data)
    );

    // Test 11: RBAC: Student attempting to access Admin route (Forbidden)
    const studentBlockedFromAdmin = await request('GET', '/api/auth/test/admin', {
      Authorization: `Bearer ${studentToken}`
    });
    assert(
      studentBlockedFromAdmin.status === 403 && studentBlockedFromAdmin.data.error === 'Forbidden',
      '11. RBAC: Student attempting to access Admin route blocked with 403 Forbidden',
      JSON.stringify(studentBlockedFromAdmin.data)
    );

    // Test 12: RBAC: Student accessing Student route
    const studentAccess = await request('GET', '/api/auth/test/student', {
      Authorization: `Bearer ${studentToken}`
    });
    assert(
      studentAccess.status === 200,
      '12. RBAC: Student can access /api/auth/test/student (200 OK)',
      JSON.stringify(studentAccess.data)
    );

    // Test 13: Protected Identity route /api/auth/me
    const meRes = await request('GET', '/api/auth/me', {
      Authorization: `Bearer ${adminToken}`
    });
    assert(
      meRes.status === 200 && meRes.data.user.email === 'test_admin@oeps.edu' && !meRes.data.user.password_hash,
      '13. GET /api/auth/me returns authenticated user identity payload safely',
      JSON.stringify(meRes.data)
    );

    console.log('\n========================================================');
    console.log(` Test Results: ${passed} PASSED | ${failed} FAILED`);
    console.log('========================================================');

    if (failed === 0) {
      console.log('ALL Phase 2 Step 4 requirements verified successfully.');
      process.exitCode = 0;
    } else {
      console.error('Some authentication tests failed.');
      process.exitCode = 1;
    }
  } catch (error) {
    console.error('Test Suite Fatal Error:', error.message);
    process.exitCode = 1;
  } finally {
    if (connection) {
      try {
        await cleanupTestUsers(connection);
        console.log('Test accounts cleaned up from database.');
      } catch (cleanupErr) {
        console.error('Error cleaning up test accounts:', cleanupErr.message);
      }
      connection.release();
    }
    if (serverInstance) {
      serverInstance.close();
    }
    try {
      await pool.end();
    } catch {}
  }
}

runAuthTests();
