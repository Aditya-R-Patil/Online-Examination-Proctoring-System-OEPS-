const http = require('http');
const app = require('../app');
const { pool } = require('../config/database');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

let server;
let baseUrl;

async function request(method, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const req = http.request(
      url,
      {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...headers
        }
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          let data;
          try {
            data = JSON.parse(body);
          } catch {
            data = body;
          }
          resolve({ status: res.statusCode, data });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

async function runDashboardCountTests() {
  console.log('===============================================================');
  console.log(' OEPS Admin Dashboard Statistics Verification Test');
  console.log('===============================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  [PASS] ${message}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${message}`);
      failed++;
    }
  }

  try {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://localhost:${server.address().port}`;

    const adminToken = jwt.sign(
      { id: 1, email: 'admin@oeps.edu', role: 'admin' },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '1h' }
    );
    const headers = { Authorization: `Bearer ${adminToken}` };

    const res = await request('GET', '/api/admin/dashboard/stats', headers);
    assert(res.status === 200, '1. Admin successfully queries GET /api/admin/dashboard/stats (HTTP 200)');

    const metrics = res.data.metrics || {};
    console.log('\nRetrieved Dashboard Metrics:');
    console.table(metrics);

    assert(metrics.total_students === 1, `2. Total Students is exactly 1 (verified candidate Aditya Patil), received: ${metrics.total_students}`);
    assert(metrics.total_teachers === 1, `3. Total Teachers is exactly 1 (active faculty Swati Bhatta), received: ${metrics.total_teachers}`);
    assert(metrics.total_exams === 5, `4. Total Exams is exactly 5 (institutional examinations preserved), received: ${metrics.total_exams}`);
    assert(metrics.total_submissions === 4, `5. Total Submissions is exactly 4 (evaluated attempts, not double-counted), received: ${metrics.total_submissions}`);

    // Verify recent activity excludes test and deleted accounts
    const recentRegs = res.data.recent_activity?.registrations || [];
    const hasTestRegs = recentRegs.some(r => r.email.startsWith('mvp_') || r.email.startsWith('test_'));
    assert(!hasTestRegs, '6. Recent registrations excludes deleted/test accounts');

  } catch (err) {
    console.error('Test error:', err);
    failed++;
  } finally {
    if (server) server.close();
    await pool.end();
  }

  console.log('\n---------------------------------------------------------------');
  console.log(`DASHBOARD COUNT TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('---------------------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runDashboardCountTests();
