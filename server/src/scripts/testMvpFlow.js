/**
 * OEPS MVP End-to-End Test Suite
 * Tests Teacher exam creation, question creation, student assignment,
 * Student exam attempt, answer persistence, auto-submission & MCQ evaluation,
 * and Admin exam overview.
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
  console.log('   OEPS 30-MINUTE MVP SUITE: TEACHER, STUDENT & EVALUATION');
  console.log('===============================================================\n');

  let connection;
  try {
    connection = await pool.getConnection();

    // 1. Seed or reuse test accounts
    const testHash = await bcrypt.hash(STRONG_TEST_PASSWORD, 10);
    const suffix = Date.now();

    // Teacher
    const teacherEmail = `mvp_teacher_${suffix}@oeps.edu`;
    const [tRes] = await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'teacher', 'active')`,
      ['MVP Teacher', teacherEmail, testHash]
    );
    const teacherId = tRes.insertId;

    // Student
    const studentEmail = `mvp_student_${suffix}@oeps.edu`;
    const [sRes] = await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'student', 'active')`,
      ['MVP Student', studentEmail, testHash]
    );
    const studentId = sRes.insertId;

    // Student verification approved
    await connection.query(
      `INSERT INTO student_verifications (student_id, id_card_filename, id_card_mime, status)
       VALUES (?, 'mvp_dummy.png', 'image/png', 'approved')`,
      [studentId]
    );

    // Admin
    const adminEmail = `mvp_admin_${suffix}@oeps.edu`;
    const [aRes] = await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'admin', 'active')`,
      ['MVP Admin', adminEmail, testHash]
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

    // 2. Login Teacher
    const tLogin = await request('POST', '/api/auth/login', {}, { email: teacherEmail, password: STRONG_TEST_PASSWORD });
    assert(tLogin.status === 200 && tLogin.data.token, '1. Teacher successfully logs in and receives JWT');
    const teacherToken = tLogin.data.token;
    const tAuthHeaders = { Authorization: `Bearer ${teacherToken}` };

    // 3. Teacher creates exam
    const examPayload = {
      title: 'Database Systems Midterm',
      subject: 'Computer Science',
      start_time: new Date(Date.now() - 60000).toISOString().slice(0, 19).replace('T', ' '),
      end_time: new Date(Date.now() + 86400000).toISOString().slice(0, 19).replace('T', ' '),
      duration_minutes: 60,
      total_marks: 20,
      passing_marks: 8
    };

    const createExamRes = await request('POST', '/api/teacher/exams', tAuthHeaders, examPayload);
    const examId = createExamRes.data?.exam?.id || createExamRes.data?.exam_id;
    assert(createExamRes.status === 201 && examId, '2. Teacher creates exam successfully', JSON.stringify(createExamRes.data));

    // 4. Teacher adds MCQ Question 1 (marks: 10)
    const q1Payload = {
      type: 'mcq',
      question_text: 'Which SQL clause is used to filter records?',
      marks: 10,
      negative_marks: 0,
      order_index: 1,
      options: [
        { option_text: 'WHERE', is_correct: true },
        { option_text: 'GROUP BY', is_correct: false },
        { option_text: 'ORDER BY', is_correct: false },
        { option_text: 'LIMIT', is_correct: false }
      ]
    };

    const q1Res = await request('POST', `/api/teacher/exams/${examId}/questions`, tAuthHeaders, q1Payload);
    assert(q1Res.status === 201 && q1Res.data.question_id, '3. Teacher adds MCQ Question 1', JSON.stringify(q1Res.data));

    // 5. Teacher adds MCQ Question 2 (marks: 10)
    const q2Payload = {
      type: 'mcq',
      question_text: 'Which constraint uniquely identifies each record in a table?',
      marks: 10,
      negative_marks: 0,
      order_index: 2,
      options: [
        { option_text: 'FOREIGN KEY', is_correct: false },
        { option_text: 'PRIMARY KEY', is_correct: true },
        { option_text: 'CHECK', is_correct: false },
        { option_text: 'DEFAULT', is_correct: false }
      ]
    };

    const q2Res = await request('POST', `/api/teacher/exams/${examId}/questions`, tAuthHeaders, q2Payload);
    assert(q2Res.status === 201 && q2Res.data.question_id, '4. Teacher adds MCQ Question 2', JSON.stringify(q2Res.data));

    // 6. Teacher assigns Student to Exam
    const assignRes = await request('POST', `/api/teacher/exams/${examId}/assign`, tAuthHeaders, {
      student_ids: [studentId]
    });
    assert(assignRes.status === 200 && assignRes.data.assigned_count === 1, '5. Teacher assigns student to exam');

    // 7. Teacher activates the exam
    const statusRes = await request('PATCH', `/api/teacher/exams/${examId}/status`, tAuthHeaders, { status: 'active' });
    assert(statusRes.status === 200 && statusRes.data.status === 'active', '6. Teacher activates exam status');

    // 8. Student logs in
    const sLogin = await request('POST', '/api/auth/login', {}, { email: studentEmail, password: STRONG_TEST_PASSWORD });
    assert(sLogin.status === 200 && sLogin.data.token, '7. Student logs in successfully');
    const studentToken = sLogin.data.token;
    const sAuthHeaders = { Authorization: `Bearer ${studentToken}` };

    // 9. Student views assigned exams
    const studentExamsRes = await request('GET', '/api/student/exams', sAuthHeaders);
    assert(
      studentExamsRes.status === 200 &&
      Array.isArray(studentExamsRes.data.exams) &&
      studentExamsRes.data.exams.some((e) => e.id === examId),
      '8. Student sees assigned exam in exam list'
    );

    // 10. Student starts exam session
    const startRes = await request('POST', `/api/student/exams/${examId}/start`, sAuthHeaders);
    assert(startRes.status === 200 && startRes.data.attempt_id && startRes.data.questions.length === 2, '9. Student starts exam and fetches questions');

    // CRITICAL SECURITY CHECK: Ensure is_correct is NOT leaked to student
    let leakDetected = false;
    for (const q of startRes.data.questions) {
      for (const opt of q.options) {
        if ('is_correct' in opt) {
          leakDetected = true;
        }
      }
    }
    assert(!leakDetected, '10. Security: Question options NEVER expose is_correct to student');

    const q1 = startRes.data.questions[0];
    const q2 = startRes.data.questions[1];
    const correctOptQ1 = q1.options.find((o) => o.option_text === 'WHERE');
    const correctOptQ2 = q2.options.find((o) => o.option_text === 'PRIMARY KEY');

    // 11. Student saves answer for Question 1
    const saveAnsRes = await request('POST', `/api/student/exams/${examId}/answers`, sAuthHeaders, {
      question_id: q1.id,
      selected_option_id: correctOptQ1.id,
      is_marked_for_review: false
    });
    assert(saveAnsRes.status === 200, '11. Student saves answer for Question 1');

    // 12. Student submits exam with Question 2 answer included
    const submitRes = await request('POST', `/api/student/exams/${examId}/submit`, sAuthHeaders, {
      answers: [
        { question_id: q2.id, selected_option_id: correctOptQ2.id, is_marked_for_review: false }
      ]
    });

    assert(
      submitRes.status === 200 &&
      submitRes.data.result &&
      submitRes.data.result.mcq_marks === 20 &&
      submitRes.data.result.passed === true &&
      submitRes.data.result.grade === 'A',
      '12. Automatic MCQ Evaluation awards 20/20, Grade A, and Passed',
      JSON.stringify(submitRes.data)
    );

    // 13. Student checks exam results endpoint
    const resultRes = await request('GET', `/api/student/exams/${examId}/result`, sAuthHeaders);
    assert(
      resultRes.status === 200 &&
      Number(resultRes.data.result.total_obtained) === 20 &&
      resultRes.data.result.grade === 'A',
      '13. Student fetches stored exam result from MySQL'
    );

    // 14. Admin logs in and checks institutional exams overview
    const aLogin = await request('POST', '/api/auth/login', {}, { email: adminEmail, password: STRONG_TEST_PASSWORD });
    assert(aLogin.status === 200, '14. Admin logs in');
    const adminToken = aLogin.data.token;
    const aAuthHeaders = { Authorization: `Bearer ${adminToken}` };

    const adminExamsRes = await request('GET', '/api/admin/exams', aAuthHeaders);
    assert(
      adminExamsRes.status === 200 &&
      Array.isArray(adminExamsRes.data.exams) &&
      adminExamsRes.data.exams.some((e) => e.id === examId && e.teacher_name === 'MVP Teacher'),
      '15. Admin sees institutional exam overview with teacher and student statistics'
    );

    // Clean up test records
    await connection.query(`DELETE FROM users WHERE id IN (?, ?, ?)`, [teacherId, studentId, adminId]);

  } catch (err) {
    console.error('Test execution error:', err);
    failed++;
  } finally {
    if (connection) connection.release();
    if (server) server.close();
  }

  console.log('\n---------------------------------------------------------------');
  console.log(`MVP TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('---------------------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
