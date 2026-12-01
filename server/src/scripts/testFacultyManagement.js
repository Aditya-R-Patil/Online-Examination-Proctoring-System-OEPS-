/**
 * OEPS Phase 4 Step 3.3: Admin Faculty Management Verification Suite
 * Tests teacher creation, listing with pagination/search, details, status toggling (active/suspended),
 * RBAC authorization, and zero password hash exposure.
 */

const http = require('http');
const path = require('path');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const { pool } = require('../config/database');
const app = require('../app');

const STRONG_TEST_PASSWORD = 'TestPassword@1234';

let server;
let baseUrl;
let passed = 0;
let failed = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    console.log(`  [PASS] ${testName}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${testName}`);
    if (details) console.error(`         Details: ${details}`);
    failed++;
  }
}

function request(method, pathUrl, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(pathUrl, baseUrl);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, headers: res.headers, data: parsed });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });

    req.on('error', reject);
    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function runTests() {
  console.log('========================================================');
  console.log(' OEPS Phase 4 Step 3.3: Faculty Management Test Suite');
  console.log('========================================================');

  let adminToken;
  let teacherToken;
  let createdTeacherId;

  try {
    // 1. Start Server
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    baseUrl = `http://localhost:${port}`;

    // Clean up any stale test fixtures
    await pool.query('DELETE FROM users WHERE email LIKE "test_p4s33_%"');

    // 2. Create dedicated temporary Admin user for testing
    const adminHash = await bcrypt.hash(STRONG_TEST_PASSWORD, 10);
    await pool.query(
      `INSERT INTO users (name, email, password_hash, role, status)
       VALUES ('P4S33 Test Admin', 'test_p4s33_admin@oeps.edu', ?, 'admin', 'active')`,
      [adminHash]
    );

    // Obtain Admin Token
    const adminLoginRes = await request('POST', '/api/auth/login', {}, {
      email: 'test_p4s33_admin@oeps.edu',
      password: STRONG_TEST_PASSWORD
    });
    adminToken = adminLoginRes.data?.token;
    assert(adminLoginRes.status === 200 && adminToken, '1. Admin login successful and token acquired');

    // 3. Admin creates a new teacher
    const createRes = await request(
      'POST',
      '/api/admin/teachers',
      { Authorization: `Bearer ${adminToken}` },
      {
        name: 'Dr. Test Faculty',
        email: 'test_p4s33_faculty@oeps.edu',
        password: 'ValidPassword@123'
      }
    );
    createdTeacherId = createRes.data?.teacher?.id;
    assert(
      createRes.status === 201 &&
        createRes.data?.teacher?.status === 'active' &&
        !createRes.data?.teacher?.password_hash,
      '2. Admin creates teacher: returns HTTP 201, status: active, no password_hash exposed'
    );

    // 4. Duplicate teacher email returns 409
    const dupRes = await request(
      'POST',
      '/api/admin/teachers',
      { Authorization: `Bearer ${adminToken}` },
      {
        name: 'Duplicate Teacher',
        email: 'test_p4s33_faculty@oeps.edu',
        password: 'ValidPassword@123'
      }
    );
    assert(dupRes.status === 409, '3. Duplicate teacher email rejected with HTTP 409 Conflict');

    // 5. Newly created teacher can log in
    const teacherLoginRes = await request('POST', '/api/auth/login', {}, {
      email: 'test_p4s33_faculty@oeps.edu',
      password: 'ValidPassword@123'
    });
    teacherToken = teacherLoginRes.data?.token;
    assert(teacherLoginRes.status === 200 && teacherToken, '4. Newly created teacher logs in successfully (HTTP 200)');

    // 6. RBAC: Non-admin (teacher) cannot access teacher management routes
    const teacherAccessRes = await request(
      'GET',
      '/api/admin/teachers',
      { Authorization: `Bearer ${teacherToken}` }
    );
    assert(teacherAccessRes.status === 403, '5. RBAC: Teacher forbidden from accessing /api/admin/teachers (HTTP 403)');

    // 7. Admin lists teachers with pagination and search
    const listRes = await request(
      'GET',
      `/api/admin/teachers?page=1&limit=5&search=Dr.+Test`,
      { Authorization: `Bearer ${adminToken}` }
    );
    assert(
      listRes.status === 200 &&
        Array.isArray(listRes.data?.teachers) &&
        listRes.data.teachers.some((t) => t.id === createdTeacherId) &&
        listRes.data.teachers.every((t) => !t.password_hash),
      '6. Admin lists teachers with search and pagination without exposing password hashes'
    );

    // 8. Admin retrieves teacher details with aggregated stats
    const detailsRes = await request(
      'GET',
      `/api/admin/teachers/${createdTeacherId}`,
      { Authorization: `Bearer ${adminToken}` }
    );
    assert(
      detailsRes.status === 200 &&
        detailsRes.data?.teacher?.id === createdTeacherId &&
        typeof detailsRes.data?.teacher?.total_exams === 'number' &&
        !detailsRes.data?.teacher?.password_hash,
      '7. Admin retrieves teacher details with aggregated stats (total_exams, total_students)'
    );

    // 9. Admin suspends teacher account
    const suspendRes = await request(
      'PATCH',
      `/api/admin/teachers/${createdTeacherId}/status`,
      { Authorization: `Bearer ${adminToken}` },
      { status: 'suspended' }
    );
    assert(
      suspendRes.status === 200 && suspendRes.data?.teacher?.status === 'suspended',
      '8. Admin suspends teacher account: status updated to suspended (HTTP 200)'
    );

    // 10. Suspended teacher login rejected
    const suspendedLoginRes = await request('POST', '/api/auth/login', {}, {
      email: 'test_p4s33_faculty@oeps.edu',
      password: 'ValidPassword@123'
    });
    assert(
      suspendedLoginRes.status === 403 && suspendedLoginRes.data?.error === 'AccountSuspended',
      '9. Suspended teacher rejected at login with HTTP 403 AccountSuspended'
    );

    // 11. Admin re-activates teacher account
    const activateRes = await request(
      'PATCH',
      `/api/admin/teachers/${createdTeacherId}/status`,
      { Authorization: `Bearer ${adminToken}` },
      { status: 'active' }
    );
    assert(
      activateRes.status === 200 && activateRes.data?.teacher?.status === 'active',
      '10. Admin activates teacher account: status updated to active (HTTP 200)'
    );

    // 12. Re-activated teacher can log in again
    const reactivatedLoginRes = await request('POST', '/api/auth/login', {}, {
      email: 'test_p4s33_faculty@oeps.edu',
      password: 'ValidPassword@123'
    });
    assert(
      reactivatedLoginRes.status === 200 && reactivatedLoginRes.data?.token,
      '11. Re-activated teacher logs in successfully (HTTP 200)'
    );

    console.log('\n========================================================');
    console.log(` Test Suite Results: ${passed} PASSED | ${failed} FAILED`);
    console.log('========================================================');

    if (failed === 0) {
      console.log('ALL Phase 4 Step 3.3 requirements verified successfully.');
      process.exitCode = 0;
    } else {
      console.error('Some tests failed.');
      process.exitCode = 1;
    }
  } catch (err) {
    console.error('Test Suite Exception:', err);
    process.exitCode = 1;
  } finally {
    try {
      await pool.query('DELETE FROM users WHERE email LIKE "test_p4s33_%"');
    } catch {
      // ignore
    }
    if (server) {
      await new Promise((res) => server.close(res));
    }
    await pool.end();
  }
}

runTests();
