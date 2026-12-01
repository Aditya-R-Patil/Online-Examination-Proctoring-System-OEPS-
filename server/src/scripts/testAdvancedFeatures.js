/**
 * OEPS Advanced Features Test Suite
 * Tests Server-Side Exam Timeout, Start/End Window Validation,
 * Suspicious Activity Telemetry (tab_switch, focus_loss, fullscreen_exit, camera_off, connection_loss),
 * and Proctoring Logs Review for Teachers and Administrators.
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
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function runTests() {
  console.log('\n===============================================================');
  console.log('   OEPS ADVANCED FEATURES: SERVER TIMEOUT & PROCTORING LOGS');
  console.log('===============================================================\n');

  let connection;
  try {
    connection = await pool.getConnection();

    const testHash = await bcrypt.hash(STRONG_TEST_PASSWORD, 10);
    const suffix = Date.now();

    // 1. Create Teacher
    const teacherEmail = `adv_teacher_${suffix}@oeps.edu`;
    const [tRes] = await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'teacher', 'active')`,
      ['Adv Teacher', teacherEmail, testHash]
    );
    const teacherId = tRes.insertId;

    // 2. Create Student
    const studentEmail = `adv_student_${suffix}@oeps.edu`;
    const [sRes] = await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'student', 'active')`,
      ['Adv Student', studentEmail, testHash]
    );
    const studentId = sRes.insertId;

    // Approved verification
    await connection.query(
      `INSERT INTO student_verifications (student_id, id_card_filename, id_card_mime, status)
       VALUES (?, 'adv_dummy.png', 'image/png', 'approved')`,
      [studentId]
    );

    // 3. Create Admin
    const adminEmail = `adv_admin_${suffix}@oeps.edu`;
    const [aRes] = await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'admin', 'active')`,
      ['Adv Admin', adminEmail, testHash]
    );
    const adminId = aRes.insertId;

    // Start ephemeral server
    server = http.createServer(app);
    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });

    // Login Teacher
    const tLogin = await request('POST', '/api/auth/login', {}, { email: teacherEmail, password: STRONG_TEST_PASSWORD });
    const teacherToken = tLogin.data.token;
    const tAuth = { Authorization: `Bearer ${teacherToken}` };

    // Login Student
    const sLogin = await request('POST', '/api/auth/login', {}, { email: studentEmail, password: STRONG_TEST_PASSWORD });
    const studentToken = sLogin.data.token;
    const sAuth = { Authorization: `Bearer ${studentToken}` };

    // Login Admin
    const aLogin = await request('POST', '/api/auth/login', {}, { email: adminEmail, password: STRONG_TEST_PASSWORD });
    const adminToken = aLogin.data.token;
    const aAuth = { Authorization: `Bearer ${adminToken}` };

    // --- TEST 1: Scheduled Start Window Validation ---
    const [futureExamRes] = await connection.query(
      `INSERT INTO exams (teacher_id, title, subject, duration_minutes, total_marks, passing_marks, status, start_time, end_time, allowed_languages)
       VALUES (?, 'Future Exam', 'Physics', 60, 100, 40, 'active', NOW() + INTERVAL 1 HOUR, NOW() + INTERVAL 2 HOUR, '["python"]')`,
      [teacherId]
    );
    const futureExamId = futureExamRes.insertId;

    await connection.query(
      `INSERT INTO exam_assignments (exam_id, student_id) VALUES (?, ?)`,
      [futureExamId, studentId]
    );

    const futureStartRes = await request('POST', `/api/student/exams/${futureExamId}/start`, sAuth);
    assert(
      futureStartRes.status === 400 && futureStartRes.data.message?.includes('not started yet'),
      '1. Start Window: Student cannot start exam before start_time (HTTP 400)',
      JSON.stringify(futureStartRes.data)
    );

    // --- TEST 2: Scheduled End Window Validation ---
    const [pastExamRes] = await connection.query(
      `INSERT INTO exams (teacher_id, title, subject, duration_minutes, total_marks, passing_marks, status, start_time, end_time, allowed_languages)
       VALUES (?, 'Past Exam', 'History', 60, 100, 40, 'active', NOW() - INTERVAL 2 HOUR, NOW() - INTERVAL 1 HOUR, '["python"]')`,
      [teacherId]
    );
    const pastExamId = pastExamRes.insertId;

    await connection.query(
      `INSERT INTO exam_assignments (exam_id, student_id) VALUES (?, ?)`,
      [pastExamId, studentId]
    );

    const pastStartRes = await request('POST', `/api/student/exams/${pastExamId}/start`, sAuth);
    assert(
      pastStartRes.status === 400 && pastStartRes.data.message.includes('ended'),
      '2. End Window: Student cannot start exam after end_time (HTTP 400)'
    );

    // --- TEST 3: Active Exam & Question Creation for Timeout Testing ---
    const [activeExamRes] = await connection.query(
      `INSERT INTO exams (teacher_id, title, subject, duration_minutes, total_marks, passing_marks, status, start_time, end_time, allowed_languages)
       VALUES (?, 'Timed Assessment', 'Algorithms', 1, 10, 5, 'active', NOW() - INTERVAL 1 MINUTE, NOW() + INTERVAL 1 DAY, '["python"]')`,
      [teacherId]
    );
    const examId = activeExamRes.insertId;

    await connection.query(
      `INSERT INTO exam_assignments (exam_id, student_id) VALUES (?, ?)`,
      [examId, studentId]
    );

    // Add Question
    const [qRes] = await connection.query(
      `INSERT INTO questions (exam_id, type, question_text, marks) VALUES (?, 'mcq', 'What is time complexity of binary search?', 10)`,
      [examId]
    );
    const questionId = qRes.insertId;

    const [optRes] = await connection.query(
      `INSERT INTO mcq_options (question_id, option_text, is_correct, order_index) VALUES (?, 'O(log n)', 1, 0)`,
      [questionId]
    );
    const correctOptId = optRes.insertId;

    // --- TEST 4: Student Starts Exam ---
    const startRes = await request('POST', `/api/student/exams/${examId}/start`, sAuth);
    assert(startRes.status === 200 && startRes.data.attempt_id, '3. Student starts timed exam');
    const attemptId = startRes.data.attempt_id;

    // --- TEST 5: Suspicious Activity Telemetry Recording ---
    // A: Tab switch
    const tabRes = await request('POST', `/api/student/exams/${examId}/proctoring/events`, sAuth, {
      event_type: 'tab_switch',
      metadata: { action: 'visibility_hidden' }
    });
    assert(tabRes.status === 201 && tabRes.data.event_type === 'tab_switch', '4. Telemetry: Tab switch event recorded');

    // B: Focus loss
    const focusRes = await request('POST', `/api/student/exams/${examId}/proctoring/events`, sAuth, {
      event_type: 'focus_loss',
      metadata: { action: 'window_blur' }
    });
    assert(focusRes.status === 201 && focusRes.data.event_type === 'focus_loss', '5. Telemetry: Focus loss event recorded');

    // C: Fullscreen exit
    const fsRes = await request('POST', `/api/student/exams/${examId}/proctoring/events`, sAuth, {
      event_type: 'fullscreen_exit',
      metadata: { action: 'fullscreen_exit' }
    });
    assert(fsRes.status === 201 && fsRes.data.event_type === 'fullscreen_exit', '6. Telemetry: Fullscreen exit event recorded');

    // D: Camera/Mic status change
    const camRes = await request('POST', `/api/student/exams/${examId}/proctoring/events`, sAuth, {
      event_type: 'camera_off',
      metadata: { action: 'device_muted' }
    });
    assert(camRes.status === 201 && camRes.data.event_type === 'camera_off', '7. Telemetry: Camera/Mic disable event recorded');

    // E: Invalid event rejected
    const badRes = await request('POST', `/api/student/exams/${examId}/proctoring/events`, sAuth, {
      event_type: 'cheat_hack',
      metadata: {}
    });
    assert(badRes.status === 400, '8. Telemetry: Invalid event type strictly rejected (HTTP 400)');

    // --- TEST 6: Teacher Proctoring Logs Review ---
    const teacherLogsRes = await request('GET', `/api/teacher/exams/${examId}/proctoring/logs`, tAuth);
    assert(
      teacherLogsRes.status === 200 &&
      Array.isArray(teacherLogsRes.data.logs) &&
      teacherLogsRes.data.logs.length >= 4,
      '9. Teacher Audit: Teacher reviews proctoring logs for their exam'
    );

    // --- TEST 7: Admin Proctoring Logs Review ---
    const adminLogsRes = await request('GET', `/api/admin/exams/${examId}/proctoring/logs`, aAuth);
    assert(
      adminLogsRes.status === 200 &&
      Array.isArray(adminLogsRes.data.logs) &&
      adminLogsRes.data.logs.length >= 4,
      '10. Admin Audit: Admin reviews institutional proctoring telemetry'
    );

    // --- TEST 8: Student Security & Role Isolation ---
    const studentSnoop = await request('GET', `/api/teacher/exams/${examId}/proctoring/logs`, sAuth);
    assert(studentSnoop.status === 403, '11. Security: Student forbidden from reviewing teacher proctoring logs (HTTP 403)');

    // Save one valid answer before timeout
    await request('POST', `/api/student/exams/${examId}/answers`, sAuth, {
      question_id: questionId,
      selected_option_id: correctOptId,
      is_marked_for_review: false
    });

    // --- TEST 9: Server-Side Duration Timeout Enforcement ---
    // Simulate elapsed time: update started_at to 3 minutes ago (duration is 1 min)
    await connection.query(
      `UPDATE exam_attempts SET started_at = NOW() - INTERVAL 180 SECOND WHERE id = ?`,
      [attemptId]
    );

    // Attempt to save answer after expiration
    const expiredAnswerRes = await request('POST', `/api/student/exams/${examId}/answers`, sAuth, {
      question_id: questionId,
      selected_option_id: correctOptId
    });

    assert(
      expiredAnswerRes.status === 403 &&
      expiredAnswerRes.data.error === 'ExamExpired' &&
      expiredAnswerRes.data.expired === true,
      '12. Timeout: Server rejects answer after duration exceeded with 403 ExamExpired'
    );

    // --- TEST 10: Automatic Server Finalization & Auto-Submitted Flag ---
    const [attemptRows] = await connection.query(
      `SELECT status, auto_submitted, submitted_at FROM exam_attempts WHERE id = ?`,
      [attemptId]
    );
    assert(
      attemptRows[0].status === 'evaluated' &&
      attemptRows[0].auto_submitted === 1,
      '13. Server-Side Finalization: Attempt auto-submitted flag=1 and status=evaluated'
    );

    // --- TEST 11: Auto-Evaluated Results Stored in MySQL ---
    const [resultRows] = await connection.query(
      `SELECT mcq_marks, percentage, passed FROM exam_results WHERE attempt_id = ?`,
      [attemptId]
    );
    assert(
      resultRows.length > 0 &&
      Number(resultRows[0].mcq_marks) === 10 &&
      resultRows[0].passed === 1,
      '14. Auto-Evaluation: Expired attempt answers scored and saved to exam_results (10/10 Passed)'
    );

    // --- TEST 12: Duplicate Submission Rejection ---
    const dupSubmitRes = await request('POST', `/api/student/exams/${examId}/submit`, sAuth);
    assert(
      dupSubmitRes.status === 400 &&
      dupSubmitRes.data.error === 'BadRequest',
      '15. Concurrency: Duplicate submission on finalized attempt rejected (HTTP 400)'
    );

    // Clean up test data
    await connection.query(`DELETE FROM users WHERE id IN (?, ?, ?)`, [teacherId, studentId, adminId]);

  } catch (err) {
    console.error('Test execution error:', err);
    failed++;
  } finally {
    if (connection) connection.release();
    if (server) server.close();
  }

  console.log('\n---------------------------------------------------------------');
  console.log(`ADVANCED FEATURES RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('---------------------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
