const http = require('http');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = require('../app');
const { pool } = require('../config/database');

const TEST_PORT = 60309;
const BASE_URL = `http://localhost:${TEST_PORT}`;

function makeRequest(method, path, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method.toUpperCase(),
      headers: { ...headers }
    };

    let postData = null;
    if (body) {
      postData = JSON.stringify(body);
      options.headers['Content-Type'] = 'application/json';
      options.headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        let parsed = null;
        try {
          parsed = JSON.parse(data);
        } catch {
          parsed = data;
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          data: parsed
        });
      });
    });

    req.on('error', reject);
    if (postData) {
      req.write(postData);
    }
    req.end();
  });
}

function generateToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' }
  );
}

let server;
let adminUser;
let teacherA;
let teacherB;
let activeStudent;
let pendingStudent;
let seededExamA1;
let seededExamA2;
let seededExamB1;

async function setup() {
  console.log('[1/4] Preparing test fixtures in MySQL...');
  const salt = await bcrypt.hash('Secure@123456', 10);
  const conn = await pool.getConnection();

  try {
    // Clean up any previous test records
    await conn.query('DELETE FROM users WHERE email LIKE "test_p4s2_%"');

    // 1. Seed Admin
    const [resAdmin] = await conn.query(
      'INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, "admin", "active")',
      ['Test P4 Admin', 'test_p4s2_admin@oeps.edu', salt]
    );
    adminUser = { id: resAdmin.insertId, email: 'test_p4s2_admin@oeps.edu', role: 'admin' };

    // 2. Seed Teacher A
    const [resTeacherA] = await conn.query(
      'INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, "teacher", "active")',
      ['Test P4 Teacher A', 'test_p4s2_teachera@oeps.edu', salt]
    );
    teacherA = { id: resTeacherA.insertId, email: 'test_p4s2_teachera@oeps.edu', role: 'teacher' };

    // 3. Seed Teacher B
    const [resTeacherB] = await conn.query(
      'INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, "teacher", "active")',
      ['Test P4 Teacher B', 'test_p4s2_teacherb@oeps.edu', salt]
    );
    teacherB = { id: resTeacherB.insertId, email: 'test_p4s2_teacherb@oeps.edu', role: 'teacher' };

    // 4. Seed Active Student
    const [resActStudent] = await conn.query(
      'INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, "student", "active")',
      ['Test P4 Active Student', 'test_p4s2_student_act@oeps.edu', salt]
    );
    activeStudent = { id: resActStudent.insertId, email: 'test_p4s2_student_act@oeps.edu', role: 'student' };

    // 5. Seed Pending Student
    const [resPendStudent] = await conn.query(
      'INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, "student", "pending")',
      ['Test P4 Pending Student', 'test_p4s2_student_pend@oeps.edu', salt]
    );
    pendingStudent = { id: resPendStudent.insertId, email: 'test_p4s2_student_pend@oeps.edu', role: 'student' };

    // 6. Seed verification for active student
    await conn.query(
      'INSERT INTO student_verifications (student_id, id_card_filename, id_card_mime, status) VALUES (?, ?, ?, "approved")',
      [activeStudent.id, 'active_card.jpg', 'image/jpeg']
    );

    // 7. Seed verification for pending student
    await conn.query(
      'INSERT INTO student_verifications (student_id, id_card_filename, id_card_mime, status) VALUES (?, ?, ?, "pending")',
      [pendingStudent.id, 'pending_card.jpg', 'image/jpeg']
    );

    // 8. Seed Exams for Teacher A
    // Exam A1: Upcoming exam
    const [resExamA1] = await conn.query(
      `INSERT INTO exams 
       (teacher_id, title, description, subject, start_time, end_time, duration_minutes, total_marks, passing_marks, allowed_languages, status)
       VALUES (?, 'P4 Algorithms Final', 'Algorithms Test', 'Computer Science', DATE_ADD(NOW(), INTERVAL 48 HOUR), DATE_ADD(NOW(), INTERVAL 50 HOUR), 120, 100, 40, '["python"]', 'scheduled')`,
      [teacherA.id]
    );
    seededExamA1 = resExamA1.insertId;

    // Exam A2: Completed exam
    const [resExamA2] = await conn.query(
      `INSERT INTO exams 
       (teacher_id, title, description, subject, start_time, end_time, duration_minutes, total_marks, passing_marks, allowed_languages, status)
       VALUES (?, 'P4 Algorithms Quiz 1', 'Past Quiz', 'Computer Science', DATE_SUB(NOW(), INTERVAL 72 HOUR), DATE_SUB(NOW(), INTERVAL 71 HOUR), 60, 50, 20, '["python"]', 'completed')`,
      [teacherA.id]
    );
    seededExamA2 = resExamA2.insertId;

    // 9. Seed Exam for Teacher B
    const [resExamB1] = await conn.query(
      `INSERT INTO exams 
       (teacher_id, title, description, subject, start_time, end_time, duration_minutes, total_marks, passing_marks, allowed_languages, status)
       VALUES (?, 'P4 Discrete Math', 'Math Exam', 'Mathematics', DATE_ADD(NOW(), INTERVAL 120 HOUR), DATE_ADD(NOW(), INTERVAL 122 HOUR), 120, 100, 40, '["python"]', 'scheduled')`,
      [teacherB.id]
    );
    seededExamB1 = resExamB1.insertId;

    // 10. Assign activeStudent to Exam A1 (upcoming) and Exam A2 (completed)
    await conn.query(
      'INSERT INTO exam_assignments (exam_id, student_id) VALUES (?, ?)',
      [seededExamA1, activeStudent.id]
    );
    await conn.query(
      'INSERT INTO exam_assignments (exam_id, student_id) VALUES (?, ?)',
      [seededExamA2, activeStudent.id]
    );

    // 11. Seed attempt and result for activeStudent on Exam A2
    const [resAttempt] = await conn.query(
      `INSERT INTO exam_attempts (exam_id, student_id, started_at, submitted_at, status)
       VALUES (?, ?, DATE_SUB(NOW(), INTERVAL 72 HOUR), DATE_SUB(NOW(), INTERVAL 71 HOUR), 'evaluated')`,
      [seededExamA2, activeStudent.id]
    );
    const attemptId = resAttempt.insertId;

    await conn.query(
      `INSERT INTO exam_results (attempt_id, student_id, exam_id, mcq_marks, coding_marks, total_obtained, percentage, grade, passed)
       VALUES (?, ?, ?, 20, 25, 45, 90.00, 'A', 1)`,
      [attemptId, activeStudent.id, seededExamA2]
    );

    console.log('Test fixtures seeded successfully.');
  } finally {
    conn.release();
  }

  return new Promise((resolve) => {
    server = app.listen(TEST_PORT, () => {
      console.log(`[2/4] Test HTTP server listening on ${TEST_PORT}`);
      resolve();
    });
  });
}

async function teardown() {
  console.log('[4/4] Cleaning up test fixtures...');
  const conn = await pool.getConnection();
  try {
    await conn.query('DELETE FROM users WHERE email LIKE "test_p4s2_%"');
  } finally {
    conn.release();
  }
  if (server) {
    server.close();
  }
  await pool.end();
}

async function runTests() {
  let passed = 0;
  let failed = 0;

  function assert(condition, testName) {
    if (condition) {
      console.log(`  [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${testName}`);
      failed++;
    }
  }

  console.log('[3/4] Running Dashboard APIs & RBAC Test Suite...\n');

  const adminToken = generateToken(adminUser);
  const teacherAToken = generateToken(teacherA);
  const teacherBToken = generateToken(teacherB);
  const activeStudentToken = generateToken(activeStudent);
  const pendingStudentToken = generateToken(pendingStudent);

  // ----------------------------------------------------------------------
  // SECTION 1: Admin Dashboard Statistics (GET /api/admin/dashboard/stats)
  // ----------------------------------------------------------------------
  console.log('--- Section 1: Admin Dashboard Analytics ---');

  // Test 1: Admin accesses stats successfully
  const adminRes = await makeRequest('GET', '/api/admin/dashboard/stats', {
    Authorization: `Bearer ${adminToken}`
  });
  assert(
    adminRes.status === 200 &&
      typeof adminRes.data.metrics.total_students === 'number' &&
      typeof adminRes.data.metrics.total_teachers === 'number' &&
      typeof adminRes.data.metrics.total_exams === 'number' &&
      typeof adminRes.data.metrics.pass_percentage === 'number' &&
      Array.isArray(adminRes.data.recent_activity.registrations) &&
      Array.isArray(adminRes.data.recent_activity.verifications) &&
      Array.isArray(adminRes.data.recent_activity.submissions),
    '1. Admin retrieves dashboard metrics and recent activity with HTTP 200'
  );

  // Test 2: Teacher blocked from Admin stats (HTTP 403)
  const teacherOnAdminRes = await makeRequest('GET', '/api/admin/dashboard/stats', {
    Authorization: `Bearer ${teacherAToken}`
  });
  assert(teacherOnAdminRes.status === 403, '2. RBAC: Teacher forbidden from Admin stats (HTTP 403)');

  // Test 3: Student blocked from Admin stats (HTTP 403)
  const studentOnAdminRes = await makeRequest('GET', '/api/admin/dashboard/stats', {
    Authorization: `Bearer ${activeStudentToken}`
  });
  assert(studentOnAdminRes.status === 403, '3. RBAC: Student forbidden from Admin stats (HTTP 403)');

  // Test 4: Unauthenticated request blocked from Admin stats (HTTP 401)
  const unauthAdminRes = await makeRequest('GET', '/api/admin/dashboard/stats');
  assert(unauthAdminRes.status === 401, '4. Unauthenticated request to Admin stats rejected with HTTP 401');

  // ----------------------------------------------------------------------
  // SECTION 2: Teacher Dashboard Statistics (GET /api/teacher/dashboard/stats)
  // ----------------------------------------------------------------------
  console.log('\n--- Section 2: Teacher Dashboard Analytics ---');

  // Test 5: Teacher A accesses their dashboard stats successfully
  const teacherARes = await makeRequest('GET', '/api/teacher/dashboard/stats', {
    Authorization: `Bearer ${teacherAToken}`
  });
  assert(
    teacherARes.status === 200 &&
      teacherARes.data.metrics.total_exams_created === 2 &&
      teacherARes.data.metrics.completed_exams === 1 &&
      teacherARes.data.metrics.total_distinct_students === 1 &&
      teacherARes.data.recent_exams.length === 2 &&
      teacherARes.data.recent_submissions.length === 1,
    '5. Teacher A retrieves scoped metrics: total_exams_created=2, completed=1, distinct_students=1'
  );

  // Test 6: Teacher B accesses stats: strictly scoped to Teacher B
  const teacherBRes = await makeRequest('GET', '/api/teacher/dashboard/stats', {
    Authorization: `Bearer ${teacherBToken}`
  });
  assert(
    teacherBRes.status === 200 &&
      teacherBRes.data.metrics.total_exams_created === 1 &&
      teacherBRes.data.metrics.completed_exams === 0 &&
      teacherBRes.data.metrics.total_distinct_students === 0 &&
      teacherBRes.data.recent_submissions.length === 0,
    '6. Teacher Scoping Verified: Teacher B metrics isolated from Teacher A (total_exams_created=1, students=0)'
  );

  // Test 7: Admin blocked from Teacher dashboard (HTTP 403)
  const adminOnTeacherRes = await makeRequest('GET', '/api/teacher/dashboard/stats', {
    Authorization: `Bearer ${adminToken}`
  });
  assert(adminOnTeacherRes.status === 403, '7. RBAC: Admin forbidden from Teacher dashboard (HTTP 403)');

  // Test 8: Student blocked from Teacher dashboard (HTTP 403)
  const studentOnTeacherRes = await makeRequest('GET', '/api/teacher/dashboard/stats', {
    Authorization: `Bearer ${activeStudentToken}`
  });
  assert(studentOnTeacherRes.status === 403, '8. RBAC: Student forbidden from Teacher dashboard (HTTP 403)');

  // ----------------------------------------------------------------------
  // SECTION 3: Student Dashboard Summary (GET /api/student/dashboard/summary)
  // ----------------------------------------------------------------------
  console.log('\n--- Section 3: Student Dashboard Summary ---');

  // Test 9: Active Student accesses dashboard summary successfully
  const studentRes = await makeRequest('GET', '/api/student/dashboard/summary', {
    Authorization: `Bearer ${activeStudentToken}`
  });
  assert(
    studentRes.status === 200 &&
      studentRes.data.verification.status === 'approved' &&
      studentRes.data.metrics.upcoming_count === 1 &&
      studentRes.data.metrics.completed_attempts_count === 1 &&
      studentRes.data.metrics.passed_results_count === 1 &&
      studentRes.data.upcoming_exams.length === 1 &&
      studentRes.data.recent_results.length === 1 &&
      studentRes.data.recent_results[0].passed === 1,
    '9. Active Student retrieves summary: upcoming_count=1, completed_attempts=1, passed_results=1'
  );

  // Test 10: Consistency between upcoming_count and upcoming_exams array
  assert(
    studentRes.data.metrics.upcoming_count === studentRes.data.upcoming_exams.length,
    '10. Consistency Check: Student upcoming_count strictly equals upcoming_exams list count'
  );

  // Test 11: Pending Student blocked from dashboard summary (HTTP 403 AccountPendingVerification)
  const pendingStudentRes = await makeRequest('GET', '/api/student/dashboard/summary', {
    Authorization: `Bearer ${pendingStudentToken}`
  });
  assert(
    pendingStudentRes.status === 403 &&
      pendingStudentRes.data.error === 'AccountPendingVerification',
    '11. Pending Student strictly blocked from dashboard summary with HTTP 403 AccountPendingVerification'
  );

  // Test 12: Admin blocked from Student dashboard summary (HTTP 403)
  const adminOnStudentRes = await makeRequest('GET', '/api/student/dashboard/summary', {
    Authorization: `Bearer ${adminToken}`
  });
  assert(adminOnStudentRes.status === 403, '12. RBAC: Admin forbidden from Student dashboard (HTTP 403)');

  // Test 13: Teacher blocked from Student dashboard summary (HTTP 403)
  const teacherOnStudentRes = await makeRequest('GET', '/api/student/dashboard/summary', {
    Authorization: `Bearer ${teacherAToken}`
  });
  assert(teacherOnStudentRes.status === 403, '13. RBAC: Teacher forbidden from Student dashboard (HTTP 403)');

  // Test 14: Completed attempts vs graded results separation
  // Graded results must have calculated_at, total_obtained, and percentage
  assert(
    studentRes.data.recent_results[0].result_id !== undefined &&
      studentRes.data.recent_results[0].grade === 'A' &&
      studentRes.data.recent_results[0].percentage === '90.00',
    '14. Separation Verified: Graded results contain calculated grade and percentage distinct from attempt status'
  );

  console.log('\n========================================================');
  console.log(` Test Results: ${passed} PASSED | ${failed} FAILED`);
  console.log('========================================================');

  if (failed > 0) {
    process.exitCode = 1;
  }
}

(async () => {
  try {
    await setup();
    await runTests();
  } catch (err) {
    console.error('Fatal error during test execution:', err);
    process.exitCode = 1;
  } finally {
    await teardown();
  }
})();
