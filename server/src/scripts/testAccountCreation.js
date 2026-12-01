const http = require('http');
const path = require('path');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');

// Load environment variables
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const app = require('../app');
const { pool } = require('../config/database');

const STRONG_TEST_PASSWORD = 'ValidSecurePass@2026';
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

// Strictly cleans up ONLY accounts created by this test suite
async function cleanupTestAccounts(connection) {
  await connection.query(
    "DELETE FROM users WHERE email LIKE 'test_p2s5_%'"
  );
}

async function runAccountCreationTests() {
  console.log('========================================================');
  console.log(' OEPS Phase 2 Step 5: Account Provisioning & RBAC Suite');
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

    // 1. Initial cleanup of previous test runs
    await cleanupTestAccounts(connection);

    // 2. Create dedicated temporary Admin user for testing admin teacher provisioning
    const adminHash = await bcrypt.hash(STRONG_TEST_PASSWORD, 10);
    await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) 
       VALUES ('P2S5 Test Admin', 'test_p2s5_admin@oeps.edu', ?, 'admin', 'active')`,
      [adminHash]
    );

    // 3. Start test HTTP server
    await new Promise((resolve) => {
      serverInstance = app.listen(0, () => {
        const port = serverInstance.address().port;
        baseUrl = `http://localhost:${port}`;
        resolve();
      });
    });

    // 4. Log in as test admin to obtain admin JWT
    const adminLoginRes = await request('POST', '/api/auth/login', {}, {
      email: 'test_p2s5_admin@oeps.edu',
      password: STRONG_TEST_PASSWORD
    });
    const adminToken = adminLoginRes.data.token;
    assert(!!adminToken, '0. Test Admin login successful, obtained JWT');

    console.log('\n--- Section 1: Password Complexity & Validation ---');

    // Test 1: Password too short
    const shortPassRes = await request('POST', '/api/auth/student/signup', {}, {
      name: 'Test Student',
      email: 'test_p2s5_student_short@oeps.edu',
      password: 'Aa1!'
    });
    assert(
      shortPassRes.status === 400 && shortPassRes.data.message.includes('8 characters'),
      '1. Password < 8 characters rejected with HTTP 400',
      JSON.stringify(shortPassRes.data)
    );

    // Test 2: Missing uppercase
    const noUpperRes = await request('POST', '/api/auth/student/signup', {}, {
      name: 'Test Student',
      email: 'test_p2s5_student_noupper@oeps.edu',
      password: 'lowercase123!@#'
    });
    assert(
      noUpperRes.status === 400 && noUpperRes.data.message.includes('uppercase letter'),
      '2. Password missing uppercase rejected with HTTP 400',
      JSON.stringify(noUpperRes.data)
    );

    // Test 3: Missing special character
    const noSpecialRes = await request('POST', '/api/auth/student/signup', {}, {
      name: 'Test Student',
      email: 'test_p2s5_student_nospecial@oeps.edu',
      password: 'ValidPassword123'
    });
    assert(
      noSpecialRes.status === 400 && noSpecialRes.data.message.includes('special character'),
      '3. Password missing special character rejected with HTTP 400',
      JSON.stringify(noSpecialRes.data)
    );

    console.log('\n--- Section 2: Student Self-Signup ---');

    // Test 4: Successful Student Signup
    const studentSignupRes = await request('POST', '/api/auth/student/signup', {}, {
      name: 'John Student',
      email: 'test_p2s5_john@oeps.edu',
      password: STRONG_TEST_PASSWORD
    });
    assert(
      studentSignupRes.status === 201 &&
      studentSignupRes.data.user &&
      studentSignupRes.data.user.role === 'student' &&
      studentSignupRes.data.user.status === 'pending' &&
      !studentSignupRes.data.user.password_hash,
      '4. Student signup succeeds with HTTP 201, role: student, status: pending, no password_hash',
      JSON.stringify(studentSignupRes.data)
    );

    // Test 5: Verify MySQL Record & Bcrypt 12 rounds
    const [studentRows] = await connection.query(
      'SELECT id, role, status, password_hash FROM users WHERE email = ?',
      ['test_p2s5_john@oeps.edu']
    );
    const studentDb = studentRows[0];
    assert(
      studentDb &&
      studentDb.role === 'student' &&
      studentDb.status === 'pending' &&
      studentDb.password_hash.startsWith('$2a$12$') || studentDb.password_hash.startsWith('$2b$12$'),
      '5. Database verifies student stored with role=student, status=pending, and 12-round bcrypt hash',
      `Hash prefix: ${studentDb?.password_hash?.substring(0, 7)}`
    );

    // Test 6: Privilege Escalation Prevention
    const hackAttemptRes = await request('POST', '/api/auth/student/signup', {}, {
      name: 'Sneaky Attacker',
      email: 'test_p2s5_sneaky@oeps.edu',
      password: STRONG_TEST_PASSWORD,
      role: 'admin',      // Attempting to self-grant admin
      status: 'active'    // Attempting to bypass verification
    });
    assert(
      hackAttemptRes.status === 201 &&
      hackAttemptRes.data.user.role === 'student' &&
      hackAttemptRes.data.user.status === 'pending',
      '6. Privilege escalation thwarted: Forced to role=student and status=pending',
      JSON.stringify(hackAttemptRes.data)
    );

    // Test 7: Duplicate Student Email
    const duplicateStudentRes = await request('POST', '/api/auth/student/signup', {}, {
      name: 'John Duplicate',
      email: 'test_p2s5_john@oeps.edu',
      password: STRONG_TEST_PASSWORD
    });
    assert(
      duplicateStudentRes.status === 409 && duplicateStudentRes.data.error === 'Conflict',
      '7. Duplicate student email rejected with HTTP 409 Conflict',
      JSON.stringify(duplicateStudentRes.data)
    );

    // Test 8: Pending Student Cannot Log In
    const pendingLoginRes = await request('POST', '/api/auth/login', {}, {
      email: 'test_p2s5_john@oeps.edu',
      password: STRONG_TEST_PASSWORD
    });
    assert(
      pendingLoginRes.status === 403 && pendingLoginRes.data.error === 'AccountPendingVerification',
      '8. Pending student login locked with HTTP 403 AccountPendingVerification',
      JSON.stringify(pendingLoginRes.data)
    );

    console.log('\n--- Section 3: Admin-Managed Teacher Creation & RBAC ---');

    // Test 9: Unauthenticated Teacher Creation Rejected
    const unauthTeacherRes = await request('POST', '/api/admin/teachers', {}, {
      name: 'Dr. Jane Smith',
      email: 'test_p2s5_jane@oeps.edu',
      password: STRONG_TEST_PASSWORD
    });
    assert(
      unauthTeacherRes.status === 401,
      '9. Unauthenticated teacher creation rejected with HTTP 401',
      JSON.stringify(unauthTeacherRes.data)
    );

    // Test 10: Authenticated Admin Creates Teacher
    const createTeacherRes = await request(
      'POST',
      '/api/admin/teachers',
      { Authorization: `Bearer ${adminToken}` },
      {
        name: 'Dr. Jane Smith',
        email: 'test_p2s5_jane@oeps.edu',
        password: STRONG_TEST_PASSWORD
      }
    );
    assert(
      createTeacherRes.status === 201 &&
      createTeacherRes.data.teacher &&
      createTeacherRes.data.teacher.role === 'teacher' &&
      createTeacherRes.data.teacher.status === 'active' &&
      !createTeacherRes.data.teacher.password_hash,
      '10. Admin creates teacher: returns HTTP 201, role: teacher, status: active, no password_hash',
      JSON.stringify(createTeacherRes.data)
    );

    // Test 11: Teacher Login with Created Credentials
    const teacherLoginRes = await request('POST', '/api/auth/login', {}, {
      email: 'test_p2s5_jane@oeps.edu',
      password: STRONG_TEST_PASSWORD
    });
    assert(
      teacherLoginRes.status === 200 &&
      teacherLoginRes.data.token &&
      teacherLoginRes.data.user.role === 'teacher' &&
      teacherLoginRes.data.user.status === 'active',
      '11. Newly created teacher logs in successfully with HTTP 200 and receives JWT',
      JSON.stringify(teacherLoginRes.data)
    );
    const teacherToken = teacherLoginRes.data.token;

    // Test 12: Teacher Attempting to Create Another Teacher (RBAC Forbidden)
    const teacherCreateTeacherRes = await request(
      'POST',
      '/api/admin/teachers',
      { Authorization: `Bearer ${teacherToken}` },
      {
        name: 'Another Teacher',
        email: 'test_p2s5_teacher2@oeps.edu',
        password: STRONG_TEST_PASSWORD
      }
    );
    assert(
      teacherCreateTeacherRes.status === 403 && teacherCreateTeacherRes.data.error === 'Forbidden',
      '12. Non-Admin (Teacher) forbidden from creating teachers (HTTP 403)',
      JSON.stringify(teacherCreateTeacherRes.data)
    );

    // Test 13: Duplicate Teacher Email
    const duplicateTeacherRes = await request(
      'POST',
      '/api/admin/teachers',
      { Authorization: `Bearer ${adminToken}` },
      {
        name: 'Duplicate Jane',
        email: 'test_p2s5_jane@oeps.edu',
        password: STRONG_TEST_PASSWORD
      }
    );
    assert(
      duplicateTeacherRes.status === 409 && duplicateTeacherRes.data.error === 'Conflict',
      '13. Duplicate teacher email rejected with HTTP 409 Conflict',
      JSON.stringify(duplicateTeacherRes.data)
    );

    // Test 14: Admin Lists Teachers
    const listTeachersRes = await request(
      'GET',
      '/api/admin/teachers',
      { Authorization: `Bearer ${adminToken}` }
    );
    assert(
      listTeachersRes.status === 200 &&
      Array.isArray(listTeachersRes.data.teachers) &&
      listTeachersRes.data.teachers.some((t) => t.email === 'test_p2s5_jane@oeps.edu') &&
      listTeachersRes.data.teachers.every((t) => !t.password_hash),
      '14. Admin lists teachers successfully with HTTP 200 and no password hashes exposed',
      `Found ${listTeachersRes.data?.teachers?.length} teachers`
    );

    console.log('\n========================================================');
    console.log(` Test Suite Results: ${passed} PASSED | ${failed} FAILED`);
    console.log('========================================================');

    if (failed === 0) {
      console.log('ALL Phase 2 Step 5 requirements verified successfully.');
      process.exitCode = 0;
    } else {
      console.error('Some tests failed.');
      process.exitCode = 1;
    }
  } catch (err) {
    console.error('Test Suite Error:', err.message);
    process.exitCode = 1;
  } finally {
    if (connection) {
      try {
        await cleanupTestAccounts(connection);
        console.log('Cleaned up only test_p2s5_% accounts from database.');
      } catch (cleanErr) {
        console.error('Cleanup error:', cleanErr.message);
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

runAccountCreationTests();
