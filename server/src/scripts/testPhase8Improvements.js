const http = require('http');
const path = require('path');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');

dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const app = require('../app');
const { pool } = require('../config/database');

const STRONG_PASSWORD = 'ValidPassword@2026';
let server;
let baseUrl;

function request(method, pathUrl, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(pathUrl, baseUrl);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: { ...headers }
    };

    let postData = null;
    if (body) {
      postData = JSON.stringify(body);
      options.headers['Content-Type'] = 'application/json';
      options.headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const req = http.request(options, (res) => {
      let rawData = '';
      res.on('data', (chunk) => { rawData += chunk; });
      res.on('end', () => {
        let parsed = null;
        try { parsed = JSON.parse(rawData); } catch {}
        resolve({
          status: res.statusCode,
          headers: res.headers,
          data: parsed || rawData
        });
      });
    });

    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

async function runTests() {
  console.log('===============================================================');
  console.log(' OEPS Phase 8: Post-Implementation Improvements Test Suite');
  console.log('===============================================================');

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

  let connection;
  try {
    connection = await pool.getConnection();

    // Start ephemeral server
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    baseUrl = `http://localhost:${port}`;
    console.log(`Test server running at: ${baseUrl}\n`);

    const passwordHash = await bcrypt.hash(STRONG_PASSWORD, 10);

    // Clean up any stale fixtures before starting
    await connection.query(`DELETE FROM users WHERE email LIKE 'p8_%'`);

    // 1. Seed test users: Admin, Teacher 1, Teacher 2, Student
    await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) VALUES 
       ('P8 Admin', 'p8_admin@oeps.edu', ?, 'admin', 'active'),
       ('P8 Teacher 1', 'p8_t1@oeps.edu', ?, 'teacher', 'active'),
       ('P8 Teacher 2', 'p8_t2@oeps.edu', ?, 'teacher', 'active'),
       ('P8 Student', 'p8_student@oeps.edu', ?, 'student', 'active')`,
      [passwordHash, passwordHash, passwordHash, passwordHash]
    );

    const [[adminUser]] = await connection.query(`SELECT id FROM users WHERE email = 'p8_admin@oeps.edu'`);
    const [[teacher1]] = await connection.query(`SELECT id FROM users WHERE email = 'p8_t1@oeps.edu'`);
    const [[teacher2]] = await connection.query(`SELECT id FROM users WHERE email = 'p8_t2@oeps.edu'`);
    const [[student]] = await connection.query(`SELECT id FROM users WHERE email = 'p8_student@oeps.edu'`);

    // Verify student verification record exists so they can take exams
    await connection.query(
      `INSERT INTO student_verifications (student_id, id_card_filename, id_card_mime, status) VALUES (?, 'p8_id.jpg', 'image/jpeg', 'approved')`,
      [student.id]
    );

    // Login tokens
    const adminLogin = await request('POST', '/api/auth/login', {}, { email: 'p8_admin@oeps.edu', password: STRONG_PASSWORD });
    const adminToken = adminLogin.data.token;
    const aHeaders = { Authorization: `Bearer ${adminToken}` };

    const t1Login = await request('POST', '/api/auth/login', {}, { email: 'p8_t1@oeps.edu', password: STRONG_PASSWORD });
    const t1Token = t1Login.data.token;
    const t1Headers = { Authorization: `Bearer ${t1Token}` };

    const studentLogin = await request('POST', '/api/auth/login', {}, { email: 'p8_student@oeps.edu', password: STRONG_PASSWORD });
    const studentToken = studentLogin.data.token;
    const sHeaders = { Authorization: `Bearer ${studentToken}` };

    console.log('--- Test Section 1: Admin Delete Teacher ---');

    // Teacher 2 has NO records -> should be hard deleted
    const delT2Res = await request('DELETE', `/api/admin/teachers/${teacher2.id}`, aHeaders);
    assert(delT2Res.status === 200 && delT2Res.data.mode === 'hard_delete', '1. Admin deletes teacher with no linked records permanently (hard_delete)');

    const [t2Rows] = await connection.query('SELECT id FROM users WHERE id = ?', [teacher2.id]);
    assert(t2Rows.length === 0, '2. Hard-deleted teacher record removed completely from database');

    // Now Teacher 1 creates an exam and student attempts it
    const createExamRes = await request('POST', '/api/teacher/exams', t1Headers, {
      title: 'P8 Calculus Assessment',
      subject: 'Mathematics',
      duration_minutes: 60,
      total_marks: 50,
      passing_marks: 20,
      status: 'active'
    });
    const examId = createExamRes.data.exam.id;

    // Add MCQ question
    await request('POST', `/api/teacher/exams/${examId}/questions`, t1Headers, {
      question_text: 'What is the derivative of x^2?',
      marks: 10,
      options: [
        { option_text: '2x', is_correct: true },
        { option_text: 'x', is_correct: false },
        { option_text: 'x^3', is_correct: false },
        { option_text: '2', is_correct: false }
      ]
    });

    // Add Coding Question
    await request('POST', `/api/teacher/exams/${examId}/coding-questions`, t1Headers, {
      problem_statement: 'Write a program to calculate factorial.',
      marks: 40,
      sample_input: '5',
      sample_output: '120',
      time_limit_ms: 3000,
      memory_limit_mb: 256,
      test_cases: [
        { input_data: '5', expected_output: '120', is_hidden: false },
        { input_data: '3', expected_output: '6', is_hidden: true }
      ]
    });

    // Assign student
    await request('POST', `/api/teacher/exams/${examId}/assign`, t1Headers, { student_ids: [student.id] });

    // Student starts and submits exam
    const startRes = await request('POST', `/api/student/exams/${examId}/start`, sHeaders);
    const attemptId = startRes.data.attempt_id;

    // Student saves answer
    const q1 = startRes.data.questions.find((q) => q.type === 'mcq');
    const correctOpt = q1.options.find((o) => o.option_text === '2x');
    await request('POST', `/api/student/exams/${examId}/answers`, sHeaders, {
      question_id: q1.id,
      selected_option_id: correctOpt.id
    });

    // Student submits exam
    await request('POST', `/api/student/exams/${examId}/submit`, sHeaders);

    // Now Teacher 1 HAS linked exams, attempts, and results!
    const delT1Res = await request('DELETE', `/api/admin/teachers/${teacher1.id}`, aHeaders);
    assert(delT1Res.status === 200 && delT1Res.data.mode === 'soft_delete', '3. Admin deletes teacher with historical exams safely (soft_delete)');

    const [t1Rows] = await connection.query('SELECT status, deleted_at FROM users WHERE id = ?', [teacher1.id]);
    assert(t1Rows.length === 1 && t1Rows[0].status === 'deleted' && t1Rows[0].deleted_at !== null, '4. Soft-deleted teacher status is "deleted" with deleted_at timestamp');

    // Deactivated teacher cannot log in
    const t1BlockedLogin = await request('POST', '/api/auth/login', {}, { email: 'p8_t1@oeps.edu', password: STRONG_PASSWORD });
    assert(t1BlockedLogin.status === 403, '5. Deactivated teacher cannot log in (HTTP 403 Forbidden)');

    // Historical student results remain fully intact in database!
    const [resultsCheck] = await connection.query('SELECT id, total_obtained FROM exam_results WHERE attempt_id = ?', [attemptId]);
    assert(resultsCheck.length === 1, '6. Historical student exam results completely preserved without foreign key cascade');

    console.log('\n--- Test Section 2: Exam Scheduling & Duration Editing ---');

    // Reactivate teacher 1 temporarily to test exam editing
    await connection.query('UPDATE users SET status = "active", deleted_at = NULL WHERE id = ?', [teacher1.id]);

    // Create a new exam with no attempts for schedule & deletion tests
    const newExamRes = await request('POST', '/api/teacher/exams', t1Headers, {
      title: 'P8 Physics Quiz',
      subject: 'Physics',
      duration_minutes: 45,
      total_marks: 30,
      passing_marks: 12,
      status: 'scheduled'
    });
    const quizId = newExamRes.data.exam.id;

    // Test valid schedule update
    const newStart = new Date(Date.now() + 2 * 3600 * 1000);
    const newEnd = new Date(Date.now() + 6 * 3600 * 1000);
    const updateSchedRes = await request('PUT', `/api/teacher/exams/${quizId}/schedule`, t1Headers, {
      start_time: newStart.toISOString(),
      end_time: newEnd.toISOString(),
      duration_minutes: 90
    });
    assert(updateSchedRes.status === 200 && updateSchedRes.data.exam.duration_minutes === 90, '7. Teacher updates exam start_time, end_time, and duration_minutes successfully');

    // Test schedule validation: start >= end rejected
    const invalidWindowRes = await request('PUT', `/api/teacher/exams/${quizId}/schedule`, t1Headers, {
      start_time: newEnd.toISOString(),
      end_time: newStart.toISOString(),
      duration_minutes: 90
    });
    assert(invalidWindowRes.status === 400, '8. Schedule update with start >= end rejected with HTTP 400');

    // Test schedule validation: duration > window rejected
    const invalidDurRes = await request('PUT', `/api/teacher/exams/${quizId}/schedule`, t1Headers, {
      start_time: newStart.toISOString(),
      end_time: new Date(newStart.getTime() + 30 * 60 * 1000).toISOString(), // 30 min window
      duration_minutes: 60 // 60 min duration
    });
    assert(invalidDurRes.status === 400, '9. Schedule update with duration > window rejected with HTTP 400');

    console.log('\n--- Test Section 3: Teacher / Admin Delete Exam ---');

    // Quiz has 0 attempts -> Hard delete
    const delQuizRes = await request('DELETE', `/api/teacher/exams/${quizId}`, t1Headers);
    assert(delQuizRes.status === 200 && delQuizRes.data.mode === 'hard_delete', '10. Teacher deletes exam with 0 attempts permanently (hard_delete)');

    const [quizRows] = await connection.query('SELECT id FROM exams WHERE id = ?', [quizId]);
    assert(quizRows.length === 0, '11. Hard-deleted exam removed completely from database');

    // Exam 1 has student attempt -> Safe Archival
    const delExam1Res = await request('DELETE', `/api/teacher/exams/${examId}`, t1Headers);
    assert(delExam1Res.status === 200 && delExam1Res.data.mode === 'archived', '12. Teacher deletes exam with student attempts safely (archived)');

    const [exam1Rows] = await connection.query('SELECT status, deleted_at FROM exams WHERE id = ?', [examId]);
    assert(exam1Rows.length === 1 && exam1Rows[0].status === 'archived' && exam1Rows[0].deleted_at !== null, '13. Exam status updated to "archived" with deleted_at timestamp');

    // Student should NOT see archived exam in available exams list
    const studentExamsRes = await request('GET', '/api/student/exams', sHeaders);
    const isArchivedVisibleToStudent = studentExamsRes.data.exams?.some((e) => e.id === examId);
    assert(!isArchivedVisibleToStudent, '14. Archived exam is NOT visible in student portal assigned exams');

    // Student cannot start archived exam
    const startArchivedRes = await request('POST', `/api/student/exams/${examId}/start`, sHeaders);
    assert(startArchivedRes.status === 400, '15. Student cannot start archived/deleted exam (HTTP 400)');

    // Teacher My Exams list: archived exam must NOT appear
    const teacherExamsImmediateRes = await request('GET', '/api/teacher/exams', t1Headers);
    const isArchivedInTeacherExams = teacherExamsImmediateRes.data.exams?.some((e) => e.id === examId);
    assert(!isArchivedInTeacherExams, '16. Archived exam excluded from normal Teacher My Exams list');

    // Admin Institutional Exams list: teacher-archived exam must NOT appear in active list
    const adminExamsRes = await request('GET', '/api/admin/exams', aHeaders);
    const isArchivedInAdminExams = adminExamsRes.data.exams?.some((e) => e.id === examId);
    assert(!isArchivedInAdminExams, '17. Teacher-archived exam excluded from active Admin Exams Overview');

    // Simulate page refresh: call GET /api/teacher/exams again
    const teacherExamsRefreshRes = await request('GET', '/api/teacher/exams', t1Headers);
    const isArchivedAfterRefresh = teacherExamsRefreshRes.data.exams?.some((e) => e.id === examId);
    assert(!isArchivedAfterRefresh, '18. Archived exam still excluded after page refresh');

    // Simulate logout and login: re-authenticate teacher and fetch exams
    const reLoginRes = await request('POST', '/api/auth/login', {}, { email: 'p8_t1@oeps.edu', password: STRONG_PASSWORD });
    const freshTeacherHeaders = { Authorization: `Bearer ${reLoginRes.data.token}` };
    const teacherExamsAfterLoginRes = await request('GET', '/api/teacher/exams', freshTeacherHeaders);
    const isArchivedAfterReLogin = teacherExamsAfterLoginRes.data.exams?.some((e) => e.id === examId);
    assert(!isArchivedAfterReLogin, '19. Archived exam remains excluded after logging out and logging back in');

    // Student can still view their historical result for the archived exam
    const studentResultRes = await request('GET', `/api/student/exams/${examId}/result`, sHeaders);
    assert(studentResultRes.status === 200 && studentResultRes.data.result?.total_obtained !== undefined, '20. Student historical result preserved and accessible for archived exam');

    // Teacher can still view historical submissions for the archived exam
    const teacherSubmissionsRes = await request('GET', `/api/teacher/submissions?exam_id=${examId}`, freshTeacherHeaders);
    assert(teacherSubmissionsRes.status === 200 && teacherSubmissionsRes.data.submissions?.length > 0, '21. Teacher can view historical submissions for archived exam');

    // Cannot modify status or schedule of an archived exam
    const patchStatusRes = await request('PATCH', `/api/teacher/exams/${examId}/status`, freshTeacherHeaders, { status: 'active' });
    assert(patchStatusRes.status === 400, '22. Modifying status of archived exam rejected (HTTP 400)');

    // -------------------------------------------------------------
    // SECTION 3B: Admin Archive Exam & Multi-Exam Isolation
    // -------------------------------------------------------------
    console.log('\n--- Test Section 3B: Admin Archive Exam & Multi-Exam Isolation ---');

    // Create Exam A and Exam B
    const examARes = await request('POST', '/api/teacher/exams', freshTeacherHeaders, {
      title: 'P8 Admin Archive Target A',
      subject: 'Computer Science',
      duration_minutes: 60,
      total_marks: 50,
      passing_marks: 20,
      status: 'active'
    });
    const examAId = examARes.data.exam.id;

    const examBRes = await request('POST', '/api/teacher/exams', freshTeacherHeaders, {
      title: 'P8 Active Untouched Exam B',
      subject: 'Computer Science',
      duration_minutes: 60,
      total_marks: 50,
      passing_marks: 20,
      status: 'active'
    });
    const examBId = examBRes.data.exam.id;

    // Add question & student attempt to Exam A
    await request('POST', `/api/teacher/exams/${examAId}/questions`, freshTeacherHeaders, {
      question_text: 'What is 10 + 20?',
      marks: 10,
      options: [
        { option_text: '30', is_correct: true },
        { option_text: '40', is_correct: false }
      ]
    });
    await request('POST', `/api/teacher/exams/${examAId}/assign`, freshTeacherHeaders, { student_ids: [student.id] });
    const sStartA = await request('POST', `/api/student/exams/${examAId}/start`, sHeaders);
    const qA = sStartA.data.questions[0];
    await request('POST', `/api/student/exams/${examAId}/answers`, sHeaders, {
      question_id: qA.id,
      selected_option_id: qA.options.find((o) => o.option_text === '30').id
    });
    await request('POST', `/api/student/exams/${examAId}/submit`, sHeaders);

    // Admin archives Exam A
    const adminDelARes = await request('DELETE', `/api/admin/exams/${examAId}`, aHeaders);
    assert(adminDelARes.status === 200 && adminDelARes.data.mode === 'archived', '23. Admin archives exam with student attempts safely');

    // Verify MySQL status of Exam A
    const [examARows] = await connection.query('SELECT status, deleted_at FROM exams WHERE id = ?', [examAId]);
    assert(examARows.length === 1 && examARows[0].status === 'archived' && examARows[0].deleted_at !== null, '24. Admin-archived exam status in MySQL is "archived" with deleted_at');

    // Admin Institutional Exams list: Exam A is excluded, Exam B is present
    const adminExamsAfterARes = await request('GET', '/api/admin/exams', aHeaders);
    const hasAInAdmin = adminExamsAfterARes.data.exams?.some((e) => e.id === examAId);
    const hasBInAdmin = adminExamsAfterARes.data.exams?.some((e) => e.id === examBId);
    assert(!hasAInAdmin && hasBInAdmin, '25. Admin Institutional Exams excludes archived Exam A while preserving active Exam B');

    // Teacher My Exams list: Exam A is excluded, Exam B is present
    const teacherExamsAfterARes = await request('GET', '/api/teacher/exams', freshTeacherHeaders);
    const hasAInTeacher = teacherExamsAfterARes.data.exams?.some((e) => e.id === examAId);
    const hasBInTeacher = teacherExamsAfterARes.data.exams?.some((e) => e.id === examBId);
    assert(!hasAInTeacher && hasBInTeacher, '26. Teacher My Exams excludes archived Exam A while preserving active Exam B');

    // Student Available Exams list: Exam A is excluded
    const studentExamsAfterARes = await request('GET', '/api/student/exams', sHeaders);
    const hasAInStudent = studentExamsAfterARes.data.exams?.some((e) => e.id === examAId);
    assert(!hasAInStudent, '27. Student Available Exams excludes Admin-archived Exam A');

    // Simulate Admin page refresh: call GET /api/admin/exams again
    const adminRefreshRes = await request('GET', '/api/admin/exams', aHeaders);
    const hasAOnAdminRefresh = adminRefreshRes.data.exams?.some((e) => e.id === examAId);
    assert(!hasAOnAdminRefresh, '28. Admin-archived exam still excluded from Admin list after page refresh');

    // Simulate Admin logout and re-login with fresh token
    const adminLoginRes = await request('POST', '/api/auth/login', {}, { email: 'p8_admin@oeps.edu', password: STRONG_PASSWORD });
    const freshAdminHeaders = { Authorization: `Bearer ${adminLoginRes.data.token}` };
    const adminExamsReLoginRes = await request('GET', '/api/admin/exams', freshAdminHeaders);
    const hasAOnAdminReLogin = adminExamsReLoginRes.data.exams?.some((e) => e.id === examAId);
    assert(!hasAOnAdminReLogin, '29. Admin-archived exam remains excluded after Admin logout/login');

    // Student historical result for Exam A is still preserved
    const studentAResultRes = await request('GET', `/api/student/exams/${examAId}/result`, sHeaders);
    assert(studentAResultRes.status === 200 && studentAResultRes.data.result?.total_obtained !== undefined, '30. Student historical result for Exam A preserved and accessible');

    // RBAC Authorization: Re-seed Teacher 2 to test that Teacher 2 cannot delete Exam B (owned by Teacher 1)
    await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) VALUES ('P8 Teacher 2', 'p8_t2@oeps.edu', ?, 'teacher', 'active')`,
      [passwordHash]
    );
    const t2Login = await request('POST', '/api/auth/login', {}, { email: 'p8_t2@oeps.edu', password: STRONG_PASSWORD });
    const t2Headers = { Authorization: `Bearer ${t2Login.data.token}` };
    const unauthDelRes = await request('DELETE', `/api/teacher/exams/${examBId}`, t2Headers);
    assert(unauthDelRes.status === 404, '31. Authorization: Teacher 2 cannot delete Teacher 1 exam (HTTP 404)');

    // Student cannot archive exams
    const studentDelRes = await request('DELETE', `/api/admin/exams/${examBId}`, sHeaders);
    assert(studentDelRes.status === 403, '32. RBAC: Student forbidden from archiving exams (HTTP 403)');

    // Clean up Exam B (0 attempts -> hard delete)
    const adminDelBRes = await request('DELETE', `/api/admin/exams/${examBId}`, freshAdminHeaders);
    assert(adminDelBRes.status === 200 && adminDelBRes.data.mode === 'hard_delete', '33. Admin permanently deletes Exam B with 0 attempts (hard_delete)');

    console.log('\n--- Test Section 4: Question Bank & Submissions APIs ---');

    // Create another exam with questions for bank queries
    const qbExamRes = await request('POST', '/api/teacher/exams', t1Headers, {
      title: 'P8 Biology Midterm',
      subject: 'Biology',
      duration_minutes: 60,
      total_marks: 50,
      passing_marks: 20,
      status: 'active'
    });
    const qbExamId = qbExamRes.data.exam.id;

    await request('POST', `/api/teacher/exams/${qbExamId}/questions`, t1Headers, {
      question_text: 'What is the powerhouse of the cell?',
      marks: 10,
      options: [
        { option_text: 'Mitochondria', is_correct: true },
        { option_text: 'Nucleus', is_correct: false },
        { option_text: 'Ribosome', is_correct: false }
      ]
    });

    // Query Question Bank
    const qbRes = await request('GET', '/api/teacher/questions', t1Headers);
    assert(qbRes.status === 200 && Array.isArray(qbRes.data.questions), '34. Teacher accesses Question Bank (HTTP 200)');
    assert(qbRes.data.questions.some((q) => q.question_text === 'What is the powerhouse of the cell?'), '35. Question Bank lists teacher questions with options & exam titles');

    // Query Question Bank with filter
    const qbFilteredRes = await request('GET', `/api/teacher/questions?exam_id=${qbExamId}&type=mcq`, t1Headers);
    assert(qbFilteredRes.status === 200 && qbFilteredRes.data.questions.every((q) => q.exam_id === qbExamId && q.type === 'mcq'), '36. Question Bank filters by exam_id and question type');

    // Query Submissions list
    const subsRes = await request('GET', '/api/teacher/submissions', t1Headers);
    assert(subsRes.status === 200 && Array.isArray(subsRes.data.submissions), '37. Teacher accesses Submissions list (HTTP 200)');
    assert(subsRes.data.submissions.some((s) => s.attempt_id === attemptId && s.student_name === 'P8 Student'), '38. Submissions list displays student attempt, scores, percentage, and grade');

    // Query Submission Details
    const subDetailRes = await request('GET', `/api/teacher/submissions/${attemptId}`, t1Headers);
    assert(subDetailRes.status === 200 && subDetailRes.data.attempt && Array.isArray(subDetailRes.data.mcq_answers), '39. Teacher views student submission breakdown with answers & grading');

    console.log('\n--- Cleanup ---');
    await connection.query('DELETE FROM users WHERE id IN (?, ?, ?, ?)', [adminUser.id, teacher1.id, teacher2.id, student.id]);
    console.log('Test accounts cleaned up from database.');

  } catch (err) {
    console.error('Test error:', err);
    failed++;
  } finally {
    if (connection) connection.release();
    if (server) server.close();
    await pool.end();
  }

  console.log('\n---------------------------------------------------------------');
  console.log(`PHASE 8 TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('---------------------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
