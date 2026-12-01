const { pool } = require('../config/database');

/**
 * GET /api/teacher/dashboard/stats
 * Teacher retrieves dashboard analytics scoped strictly to their authenticated teacher ID
 */
async function getTeacherDashboardStats(req, res) {
  const teacherId = req.user.id;

  let connection;
  try {
    connection = await pool.getConnection();

    // 1. Single round-trip scalar metrics query (scoped strictly to teacherId)
    // Completed exams: status = 'completed' OR (status IN ('scheduled', 'active') AND end_time < NOW())
    // Draft exams are never counted as completed
    const [metricRows] = await connection.query(
      `
      SELECT
        (SELECT COUNT(*) FROM exams WHERE teacher_id = ? AND status NOT IN ('deleted', 'archived')) AS total_exams_created,
        (SELECT COUNT(*) FROM exams WHERE teacher_id = ? AND status = 'active' AND NOW() BETWEEN start_time AND end_time) AS active_exams,
        (SELECT COUNT(*) FROM exams WHERE teacher_id = ? AND (status = 'completed' OR (status IN ('scheduled', 'active') AND end_time < NOW()))) AS completed_exams,
        (SELECT COUNT(DISTINCT ea.student_id) FROM exam_assignments ea JOIN exams e ON ea.exam_id = e.id WHERE e.teacher_id = ? AND e.status NOT IN ('deleted', 'archived')) AS total_distinct_students
      `,
      [teacherId, teacherId, teacherId, teacherId]
    );

    // 2. Recent exams created by this teacher (never exposes questions or test cases)
    const [recentExams] = await connection.query(
      `
      SELECT id, title, subject, duration_minutes, total_marks, passing_marks, status, start_time, end_time, created_at
      FROM exams
      WHERE teacher_id = ? AND status NOT IN ('deleted', 'archived')
      ORDER BY created_at DESC
      LIMIT 5
      `,
      [teacherId]
    );

    // 3. Recent student submissions on teacher's exams (clean 1:1 join without GROUP BY, compliant with ONLY_FULL_GROUP_BY)
    const [recentSubmissions] = await connection.query(
      `
      SELECT
        ea.id AS attempt_id, e.title AS exam_title, u.name AS student_name, u.email AS student_email,
        ea.status, er.total_obtained, er.percentage, er.passed, ea.submitted_at
      FROM exam_attempts ea
      JOIN exams e ON ea.exam_id = e.id
      JOIN users u ON ea.student_id = u.id
      LEFT JOIN exam_results er ON er.attempt_id = ea.id
      WHERE e.teacher_id = ? AND ea.status IN ('submitted', 'evaluated')
      ORDER BY ea.submitted_at DESC
      LIMIT 5
      `,
      [teacherId]
    );

    const metrics = metricRows[0] || {};

    return res.status(200).json({
      metrics: {
        total_exams_created: Number(metrics.total_exams_created) || 0,
        active_exams: Number(metrics.active_exams) || 0,
        completed_exams: Number(metrics.completed_exams) || 0,
        total_distinct_students: Number(metrics.total_distinct_students) || 0
      },
      recent_exams: recentExams || [],
      recent_submissions: recentSubmissions || []
    });
  } catch (error) {
    console.error('[TeacherController] Error fetching dashboard statistics.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve teacher dashboard statistics.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * GET /api/teacher/exams
 * List all exams created by the authenticated teacher
 */
async function getTeacherExams(req, res) {
  const teacherId = req.user.id;
  const includeArchived = req.query.include_archived === 'true' || req.query.status === 'archived';
  const statusFilter = includeArchived
    ? (req.query.status === 'archived' ? "AND e.status = 'archived'" : "AND e.status NOT IN ('deleted')")
    : "AND e.status NOT IN ('deleted', 'archived')";

  let connection;
  try {
    connection = await pool.getConnection();
    const [rows] = await connection.query(
      `SELECT 
         e.id, e.title, e.description, e.subject, e.start_time, e.end_time,
         e.duration_minutes, e.total_marks, e.passing_marks, e.status, e.created_at,
         (SELECT COUNT(*) FROM questions WHERE exam_id = e.id) AS question_count,
         (SELECT COUNT(*) FROM exam_assignments WHERE exam_id = e.id) AS student_count
       FROM exams e
       WHERE e.teacher_id = ? ${statusFilter}
       ORDER BY e.created_at DESC`,
      [teacherId]
    );

    return res.status(200).json({ exams: rows });
  } catch (error) {
    console.error('[TeacherController] Error fetching exams:', error);
    return res.status(500).json({ error: 'InternalServerError', message: 'Failed to fetch exams.' });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * POST /api/teacher/exams
 * Create a new exam
 */
async function createTeacherExam(req, res) {
  const teacherId = req.user.id;
  const {
    title,
    description,
    subject,
    start_time,
    end_time,
    duration_minutes,
    total_marks,
    passing_marks,
    status = 'active'
  } = req.body || {};

  if (!title || !subject || !duration_minutes) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Title, subject, and duration are required.'
    });
  }

  // Safe default date handling if not provided: set start 60s in past to avoid Node/DB clock skew
  const now = new Date();
  const startTime = start_time ? new Date(start_time) : new Date(now.getTime() - 60000);
  const endTime = end_time ? new Date(end_time) : new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 days later

  let connection;
  try {
    connection = await pool.getConnection();
    const [result] = await connection.query(
      `INSERT INTO exams (
         teacher_id, title, description, subject, start_time, end_time,
         duration_minutes, total_marks, passing_marks, allowed_languages, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        teacherId,
        title.trim(),
        description || '',
        subject.trim(),
        startTime,
        endTime,
        parseInt(duration_minutes, 10),
        parseFloat(total_marks) || 100,
        parseFloat(passing_marks) || 40,
        JSON.stringify(['python', 'java', 'cpp']),
        status
      ]
    );

    const examId = result.insertId;
    return res.status(201).json({
      message: 'Exam created successfully.',
      exam: {
        id: examId,
        title: title.trim(),
        subject: subject.trim(),
        status
      }
    });
  } catch (error) {
    console.error('[TeacherController] Error creating exam:', error);
    return res.status(500).json({ error: 'InternalServerError', message: 'Failed to create exam.' });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * GET /api/teacher/exams/:examId
 * Get detailed exam info with questions and assignments
 */
async function getExamDetails(req, res) {
  const teacherId = req.user.id;
  const examId = parseInt(req.params.examId, 10);

  if (!Number.isSafeInteger(examId) || examId <= 0) {
    return res.status(400).json({ error: 'BadRequest', message: 'Invalid exam ID.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // Verify ownership
    const [examRows] = await connection.query(
      `SELECT * FROM exams WHERE id = ? AND teacher_id = ? LIMIT 1`,
      [examId, teacherId]
    );

    if (examRows.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Exam not found.' });
    }

    const exam = examRows[0];

    // Get questions with options
    const [questionRows] = await connection.query(
      `SELECT q.id, q.type, q.question_text, q.marks, q.negative_marks, q.order_index
       FROM questions q
       WHERE q.exam_id = ?
       ORDER BY q.order_index ASC, q.id ASC`,
      [examId]
    );

    // Fetch options for MCQ questions
    const questionIds = questionRows.map((q) => q.id);
    let optionsMap = {};
    let codingMap = {};

    if (questionIds.length > 0) {
      const [optionRows] = await connection.query(
        `SELECT id, question_id, option_text, is_correct, order_index
         FROM mcq_options
         WHERE question_id IN (?)
         ORDER BY order_index ASC`,
        [questionIds]
      );

      for (const opt of optionRows) {
        if (!optionsMap[opt.question_id]) optionsMap[opt.question_id] = [];
        optionsMap[opt.question_id].push(opt);
      }

      // Fetch coding problems and test cases for teacher
      const [codingRows] = await connection.query(
        `SELECT id, question_id, problem_statement, constraints, sample_input, sample_output,
                time_limit_ms, memory_limit_mb, allowed_languages
         FROM coding_problems
         WHERE question_id IN (?)`,
        [questionIds]
      );

      const codingProblemIds = codingRows.map((cp) => cp.id);
      let testCasesMap = {};
      if (codingProblemIds.length > 0) {
        const [tcRows] = await connection.query(
          `SELECT id, coding_problem_id, input_data, expected_output, is_hidden, order_index
           FROM coding_test_cases
           WHERE coding_problem_id IN (?)
           ORDER BY order_index ASC, id ASC`,
          [codingProblemIds]
        );
        for (const tc of tcRows) {
          if (!testCasesMap[tc.coding_problem_id]) testCasesMap[tc.coding_problem_id] = [];
          testCasesMap[tc.coding_problem_id].push(tc);
        }
      }

      for (const cp of codingRows) {
        codingMap[cp.question_id] = {
          ...cp,
          test_cases: testCasesMap[cp.id] || []
        };
      }
    }

    const questions = questionRows.map((q) => ({
      ...q,
      options: optionsMap[q.id] || [],
      coding_details: codingMap[q.id] || null
    }));

    // Get assigned students
    const [assignedRows] = await connection.query(
      `SELECT u.id, u.name, u.email, ea.assigned_at
       FROM exam_assignments ea
       JOIN users u ON ea.student_id = u.id
       WHERE ea.exam_id = ?
       ORDER BY u.name ASC`,
      [examId]
    );

    return res.status(200).json({
      exam,
      questions,
      assigned_students: assignedRows
    });
  } catch (error) {
    console.error('[TeacherController] Error fetching exam details:', error);
    return res.status(500).json({ error: 'InternalServerError', message: 'Failed to fetch exam details.' });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * POST /api/teacher/exams/:examId/questions
 * Add an MCQ question to an exam
 */
async function addExamQuestion(req, res) {
  const teacherId = req.user.id;
  const examId = parseInt(req.params.examId, 10);
  const { question_text, marks = 1, options = [] } = req.body || {};

  if (!question_text || typeof question_text !== 'string' || question_text.trim().length === 0) {
    return res.status(400).json({ error: 'BadRequest', message: 'Question text is required.' });
  }

  if (!Array.isArray(options) || options.length < 2) {
    return res.status(400).json({ error: 'BadRequest', message: 'At least 2 options are required for MCQ.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Verify ownership
    const [examRows] = await connection.query(
      `SELECT id FROM exams WHERE id = ? AND teacher_id = ? LIMIT 1`,
      [examId, teacherId]
    );

    if (examRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'NotFound', message: 'Exam not found.' });
    }

    // Insert question
    const [qResult] = await connection.query(
      `INSERT INTO questions (exam_id, type, question_text, marks) VALUES (?, 'mcq', ?, ?)`,
      [examId, question_text.trim(), parseFloat(marks) || 1]
    );

    const questionId = qResult.insertId;

    // Insert options
    for (let i = 0; i < options.length; i++) {
      const opt = options[i];
      await connection.query(
        `INSERT INTO mcq_options (question_id, option_text, is_correct, order_index)
         VALUES (?, ?, ?, ?)`,
        [questionId, opt.option_text?.trim() || '', opt.is_correct ? 1 : 0, i]
      );
    }

    await connection.commit();

    return res.status(201).json({
      message: 'Question added successfully.',
      question_id: questionId
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error('[TeacherController] Error adding question:', error);
    return res.status(500).json({ error: 'InternalServerError', message: 'Failed to add question.' });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * GET /api/teacher/students
 * Get all active verified students available to assign
 */
async function getActiveStudents(req, res) {
  let connection;
  try {
    connection = await pool.getConnection();
    const [rows] = await connection.query(
      `SELECT id, name, email FROM users WHERE role = 'student' AND status = 'active' ORDER BY name ASC`
    );
    return res.status(200).json({ students: rows });
  } catch (error) {
    console.error('[TeacherController] Error fetching active students:', error);
    return res.status(500).json({ error: 'InternalServerError', message: 'Failed to fetch students.' });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * POST /api/teacher/exams/:examId/assign
 * Assign students to an exam
 */
async function assignStudentsToExam(req, res) {
  const teacherId = req.user.id;
  const examId = parseInt(req.params.examId, 10);
  const { student_ids } = req.body || {};

  if (!Array.isArray(student_ids) || student_ids.length === 0) {
    return res.status(400).json({ error: 'BadRequest', message: 'Provide an array of student_ids.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Verify exam ownership
    const [examRows] = await connection.query(
      `SELECT id FROM exams WHERE id = ? AND teacher_id = ? LIMIT 1`,
      [examId, teacherId]
    );

    if (examRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'NotFound', message: 'Exam not found.' });
    }

    // Insert assignments (ignore duplicates)
    for (const sid of student_ids) {
      await connection.query(
        `INSERT IGNORE INTO exam_assignments (exam_id, student_id) VALUES (?, ?)`,
        [examId, sid]
      );
    }

    await connection.commit();

    return res.status(200).json({
      message: `Assigned ${student_ids.length} student(s) successfully.`,
      assigned_count: student_ids.length
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error('[TeacherController] Error assigning students:', error);
    return res.status(500).json({ error: 'InternalServerError', message: 'Failed to assign students.' });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * PATCH /api/teacher/exams/:examId/status
 * Publish or update exam status
 */
async function updateTeacherExamStatus(req, res) {
  const teacherId = req.user.id;
  const examId = parseInt(req.params.examId, 10);
  const { status } = req.body || {};

  if (!['draft', 'scheduled', 'active', 'completed'].includes(status)) {
    return res.status(400).json({ error: 'BadRequest', message: 'Invalid exam status.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // Verify exam exists and is not archived or deleted
    const [existing] = await connection.query(
      'SELECT id, status FROM exams WHERE id = ? AND teacher_id = ? LIMIT 1',
      [examId, teacherId]
    );

    if (existing.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Exam not found or access denied.' });
    }

    if (['archived', 'deleted'].includes(existing[0].status)) {
      return res.status(400).json({
        error: 'BadRequest',
        message: 'Cannot modify status of an archived or deleted exam.'
      });
    }

    const [result] = await connection.query(
      `UPDATE exams SET status = ? WHERE id = ? AND teacher_id = ?`,
      [status, examId, teacherId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Exam not found.' });
    }

    return res.status(200).json({ message: `Exam status updated to '${status}'.`, status });
  } catch (error) {
    console.error('[TeacherController] Error updating exam status:', error);
    return res.status(500).json({ error: 'InternalServerError', message: 'Failed to update exam status.' });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * GET /api/teacher/exams/:examId/proctoring/logs
 * Retrieve proctoring logs for an exam authored by the authenticated teacher
 */
async function getExamProctoringLogs(req, res) {
  const teacherId = req.user.id;
  const examId = parseInt(req.params.examId, 10);

  if (!Number.isSafeInteger(examId) || examId <= 0) {
    return res.status(400).json({ error: 'BadRequest', message: 'Invalid exam ID.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // Verify ownership
    const [exams] = await connection.query(
      `SELECT id, title, subject FROM exams WHERE id = ? AND teacher_id = ? LIMIT 1`,
      [examId, teacherId]
    );

    if (exams.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Exam not found.' });
    }

    const [logs] = await connection.query(
      `
      SELECT 
        pl.id,
        pl.attempt_id,
        pl.student_id,
        u.name AS student_name,
        u.email AS student_email,
        pl.event_type,
        pl.event_metadata,
        pl.timestamp,
        att.status AS attempt_status,
        att.auto_submitted
      FROM proctoring_logs pl
      JOIN exam_attempts att ON pl.attempt_id = att.id
      JOIN users u ON pl.student_id = u.id
      WHERE att.exam_id = ?
      ORDER BY pl.timestamp DESC
      `,
      [examId]
    );

    return res.status(200).json({
      exam: exams[0],
      logs
    });
  } catch (error) {
    console.error('[TeacherController] Error fetching proctoring logs:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve proctoring logs.'
    });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * POST /api/teacher/exams/:examId/coding-questions
 * Add a coding question with problem statement, constraints, time/memory limits and test cases
 */
async function addCodingQuestion(req, res) {
  const teacherId = req.user.id;
  const examId = parseInt(req.params.examId, 10);
  const {
    question_text,
    marks = 10,
    problem_statement,
    constraints = '',
    sample_input = '',
    sample_output = '',
    time_limit_ms = 3000,
    memory_limit_mb = 256,
    allowed_languages = ['python', 'java', 'cpp'],
    test_cases = []
  } = req.body || {};

  if (!question_text || typeof question_text !== 'string' || question_text.trim().length === 0) {
    return res.status(400).json({ error: 'BadRequest', message: 'Question title/text is required.' });
  }

  if (!problem_statement || typeof problem_statement !== 'string' || problem_statement.trim().length === 0) {
    return res.status(400).json({ error: 'BadRequest', message: 'Problem statement is required.' });
  }

  const parsedMarks = parseFloat(marks);
  if (isNaN(parsedMarks) || parsedMarks <= 0) {
    return res.status(400).json({ error: 'BadRequest', message: 'Marks must be a positive number.' });
  }

  const parsedTimeLimit = parseInt(time_limit_ms, 10);
  if (isNaN(parsedTimeLimit) || parsedTimeLimit < 500 || parsedTimeLimit > 10000) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Time limit must be between 500 ms and 10000 ms.'
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Verify exam ownership and status
    const [examRows] = await connection.query(
      `SELECT id, status FROM exams WHERE id = ? AND teacher_id = ? LIMIT 1`,
      [examId, teacherId]
    );

    if (examRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'NotFound', message: 'Exam not found.' });
    }

    if (examRows[0].status === 'completed') {
      await connection.rollback();
      return res.status(400).json({
        error: 'BadRequest',
        message: 'Cannot add questions to a completed exam.'
      });
    }

    // 1. Insert question record
    const [qResult] = await connection.query(
      `INSERT INTO questions (exam_id, type, question_text, marks, negative_marks) VALUES (?, 'coding', ?, ?, 0.00)`,
      [examId, question_text.trim(), parsedMarks]
    );
    const questionId = qResult.insertId;

    // 2. Insert coding_problems record
    const safeAllowedLangs = Array.isArray(allowed_languages) && allowed_languages.length > 0
      ? allowed_languages
      : ['python', 'java', 'cpp'];

    const [cpResult] = await connection.query(
      `INSERT INTO coding_problems (
        question_id, problem_statement, constraints, sample_input, sample_output,
        time_limit_ms, memory_limit_mb, allowed_languages
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        questionId,
        problem_statement.trim(),
        constraints ? String(constraints).trim() : null,
        sample_input ? String(sample_input).trim() : null,
        sample_output ? String(sample_output).trim() : null,
        parsedTimeLimit,
        parseInt(memory_limit_mb, 10) || 256,
        JSON.stringify(safeAllowedLangs)
      ]
    );
    const codingProblemId = cpResult.insertId;

    // 3. Insert test cases
    if (Array.isArray(test_cases) && test_cases.length > 0) {
      for (let i = 0; i < test_cases.length; i++) {
        const tc = test_cases[i];
        if (tc && typeof tc.input_data === 'string' && typeof tc.expected_output === 'string') {
          await connection.query(
            `INSERT INTO coding_test_cases (
              coding_problem_id, input_data, expected_output, is_hidden, order_index
            ) VALUES (?, ?, ?, ?, ?)`,
            [
              codingProblemId,
              tc.input_data,
              tc.expected_output,
              tc.is_hidden ? 1 : 0,
              i + 1
            ]
          );
        }
      }
    }

    await connection.commit();

    return res.status(201).json({
      message: 'Coding question created successfully.',
      question_id: questionId,
      coding_problem_id: codingProblemId
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error('[TeacherController] Error adding coding question:', error);
    return res.status(500).json({ error: 'InternalServerError', message: 'Failed to create coding question.' });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * PUT /api/teacher/exams/:examId/coding-questions/:questionId
 * Update coding question and test cases
 */
async function updateCodingQuestion(req, res) {
  const teacherId = req.user.id;
  const examId = parseInt(req.params.examId, 10);
  const questionId = parseInt(req.params.questionId, 10);
  const {
    question_text,
    marks,
    problem_statement,
    constraints,
    sample_input,
    sample_output,
    time_limit_ms,
    memory_limit_mb,
    allowed_languages,
    test_cases
  } = req.body || {};

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Verify ownership and question existence
    const [qRows] = await connection.query(
      `SELECT q.id, e.status, cp.id AS coding_problem_id
       FROM questions q
       JOIN exams e ON q.exam_id = e.id
       LEFT JOIN coding_problems cp ON cp.question_id = q.id
       WHERE q.id = ? AND q.exam_id = ? AND e.teacher_id = ?
       LIMIT 1`,
      [questionId, examId, teacherId]
    );

    if (qRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'NotFound', message: 'Coding question not found.' });
    }

    if (qRows[0].status === 'completed') {
      await connection.rollback();
      return res.status(400).json({
        error: 'BadRequest',
        message: 'Cannot edit questions of a completed exam.'
      });
    }

    const codingProblemId = qRows[0].coding_problem_id;

    // 1. Update questions table
    if (question_text || marks !== undefined) {
      const updates = [];
      const params = [];
      if (question_text) {
        updates.push('question_text = ?');
        params.push(question_text.trim());
      }
      if (marks !== undefined) {
        updates.push('marks = ?');
        params.push(parseFloat(marks) || 10);
      }
      params.push(questionId);
      await connection.query(`UPDATE questions SET ${updates.join(', ')} WHERE id = ?`, params);
    }

    // 2. Update coding_problems
    if (problem_statement || constraints !== undefined || time_limit_ms !== undefined) {
      await connection.query(
        `UPDATE coding_problems SET
          problem_statement = COALESCE(?, problem_statement),
          constraints = COALESCE(?, constraints),
          sample_input = COALESCE(?, sample_input),
          sample_output = COALESCE(?, sample_output),
          time_limit_ms = COALESCE(?, time_limit_ms),
          memory_limit_mb = COALESCE(?, memory_limit_mb),
          allowed_languages = COALESCE(?, allowed_languages)
         WHERE id = ?`,
        [
          problem_statement ? problem_statement.trim() : null,
          constraints !== undefined ? String(constraints).trim() : null,
          sample_input !== undefined ? String(sample_input).trim() : null,
          sample_output !== undefined ? String(sample_output).trim() : null,
          time_limit_ms ? parseInt(time_limit_ms, 10) : null,
          memory_limit_mb ? parseInt(memory_limit_mb, 10) : null,
          allowed_languages ? JSON.stringify(allowed_languages) : null,
          codingProblemId
        ]
      );
    }

    // 3. Update test cases if provided
    if (Array.isArray(test_cases)) {
      await connection.query(`DELETE FROM coding_test_cases WHERE coding_problem_id = ?`, [codingProblemId]);
      for (let i = 0; i < test_cases.length; i++) {
        const tc = test_cases[i];
        if (tc && typeof tc.input_data === 'string' && typeof tc.expected_output === 'string') {
          await connection.query(
            `INSERT INTO coding_test_cases (
              coding_problem_id, input_data, expected_output, is_hidden, order_index
            ) VALUES (?, ?, ?, ?, ?)`,
            [codingProblemId, tc.input_data, tc.expected_output, tc.is_hidden ? 1 : 0, i + 1]
          );
        }
      }
    }

    await connection.commit();
    return res.status(200).json({ message: 'Coding question updated successfully.' });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error('[TeacherController] Error updating coding question:', error);
    return res.status(500).json({ error: 'InternalServerError', message: 'Failed to update coding question.' });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * DELETE /api/teacher/exams/:examId/coding-questions/:questionId
 * Delete a coding question
 */
async function deleteCodingQuestion(req, res) {
  const teacherId = req.user.id;
  const examId = parseInt(req.params.examId, 10);
  const questionId = parseInt(req.params.questionId, 10);

  let connection;
  try {
    connection = await pool.getConnection();

    const [qRows] = await connection.query(
      `SELECT q.id, e.status
       FROM questions q
       JOIN exams e ON q.exam_id = e.id
       WHERE q.id = ? AND q.exam_id = ? AND e.teacher_id = ?
       LIMIT 1`,
      [questionId, examId, teacherId]
    );

    if (qRows.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Coding question not found.' });
    }

    if (qRows[0].status === 'completed') {
      return res.status(400).json({
        error: 'BadRequest',
        message: 'Cannot delete questions of a completed exam.'
      });
    }

    await connection.query(`DELETE FROM questions WHERE id = ?`, [questionId]);
    return res.status(200).json({ message: 'Coding question deleted successfully.' });
  } catch (error) {
    console.error('[TeacherController] Error deleting coding question:', error);
    return res.status(500).json({ error: 'InternalServerError', message: 'Failed to delete coding question.' });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * GET /api/teacher/exams/:examId/coding-submissions
 * View student coding submissions and evaluation summaries for an exam
 */
async function getExamCodingSubmissions(req, res) {
  const teacherId = req.user.id;
  const examId = parseInt(req.params.examId, 10);

  let connection;
  try {
    connection = await pool.getConnection();

    // Verify ownership
    const [examRows] = await connection.query(
      `SELECT id, title, total_marks FROM exams WHERE id = ? AND teacher_id = ? LIMIT 1`,
      [examId, teacherId]
    );

    if (examRows.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Exam not found.' });
    }

    const [submissions] = await connection.query(
      `SELECT cs.id, cs.attempt_id, cs.question_id, q.question_text, cs.language,
              cs.source_code, cs.status, cs.score, cs.test_cases_passed, cs.test_cases_total,
              cs.execution_time_ms, cs.error_message, cs.submitted_at,
              u.id AS student_id, u.name AS student_name, u.email AS student_email
       FROM coding_submissions cs
       JOIN questions q ON cs.question_id = q.id
       JOIN exam_attempts att ON cs.attempt_id = att.id
       JOIN users u ON att.student_id = u.id
       WHERE att.exam_id = ?
       ORDER BY cs.submitted_at DESC`,
      [examId]
    );

    return res.status(200).json({
      exam: examRows[0],
      submissions
    });
  } catch (error) {
    console.error('[TeacherController] Error fetching coding submissions:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve coding submissions.'
    });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * DELETE /api/teacher/exams/:examId
 * Teacher deletes their own exam.
 * - If no student has attempted this exam, performs a clean hard delete.
 * - If student attempts or submissions exist, performs safe archival (status='archived', deleted_at=NOW())
 *   preserving all student attempts, scores, and historical results.
 */
async function deleteTeacherExam(req, res) {
  const teacherId = req.user.id;
  const examId = parseInt(req.params.examId, 10);

  if (!Number.isSafeInteger(examId) || examId <= 0) {
    return res.status(400).json({ error: 'BadRequest', message: 'Invalid exam ID.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // Verify ownership
    const [existing] = await connection.query(
      'SELECT id, title, status FROM exams WHERE id = ? AND teacher_id = ? LIMIT 1',
      [examId, teacherId]
    );

    if (existing.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Exam not found or access denied.' });
    }

    const exam = existing[0];

    if (exam.status === 'archived' || exam.status === 'deleted') {
      return res.status(400).json({
        error: 'BadRequest',
        message: 'This exam is already archived or deleted.'
      });
    }

    // Check for student attempts
    const [attemptRows] = await connection.query(
      'SELECT COUNT(*) AS total_attempts FROM exam_attempts WHERE exam_id = ?',
      [examId]
    );
    const totalAttempts = attemptRows[0].total_attempts || 0;

    if (totalAttempts === 0) {
      // Hard delete: No student attempts linked
      // Clean up child tables to avoid orphan rows
      await connection.query('DELETE FROM questions WHERE exam_id = ?', [examId]);
      await connection.query('DELETE FROM exam_assignments WHERE exam_id = ?', [examId]);
      await connection.query('DELETE FROM exams WHERE id = ? AND teacher_id = ?', [examId, teacherId]);

      return res.status(200).json({
        message: `Exam '${exam.title}' deleted permanently.`,
        mode: 'hard_delete',
        exam_id: examId,
        status: 'deleted'
      });
    }

    // Soft delete / archive: Protect student academic history
    await connection.query(
      'UPDATE exams SET status = "archived", deleted_at = NOW(), updated_at = NOW() WHERE id = ? AND teacher_id = ?',
      [examId, teacherId]
    );

    return res.status(200).json({
      message: `Exam '${exam.title}' safely archived. ${totalAttempts} student attempt(s) and results have been preserved.`,
      mode: 'archived',
      exam_id: examId,
      status: 'archived',
      historical_attempts_preserved: totalAttempts
    });
  } catch (error) {
    console.error('[TeacherController] Error deleting exam:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to delete exam.'
    });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * PUT /api/teacher/exams/:examId/schedule
 * Teacher updates an existing exam schedule (start_time, end_time, duration_minutes)
 * Validates time ranges and protects active student attempts in progress.
 */
async function updateExamSchedule(req, res) {
  const teacherId = req.user.id;
  const examId = parseInt(req.params.examId, 10);
  const { start_time, end_time, duration_minutes } = req.body || {};

  if (!Number.isSafeInteger(examId) || examId <= 0) {
    return res.status(400).json({ error: 'BadRequest', message: 'Invalid exam ID.' });
  }

  if (!start_time || !end_time || !duration_minutes) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Start time, end time, and duration in minutes are required.'
    });
  }

  const parsedStart = new Date(start_time);
  const parsedEnd = new Date(end_time);
  const parsedDuration = parseInt(duration_minutes, 10);

  if (isNaN(parsedStart.getTime()) || isNaN(parsedEnd.getTime())) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Invalid start or end date/time format.'
    });
  }

  if (parsedStart >= parsedEnd) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Exam start time must be earlier than the end time.'
    });
  }

  if (!Number.isSafeInteger(parsedDuration) || parsedDuration < 1) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Duration must be at least 1 minute.'
    });
  }

  const windowMinutes = Math.floor((parsedEnd.getTime() - parsedStart.getTime()) / (60 * 1000));
  if (parsedDuration > windowMinutes) {
    return res.status(400).json({
      error: 'BadRequest',
      message: `Exam duration (${parsedDuration} mins) cannot exceed the scheduled availability window (${windowMinutes} mins).`
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // Verify ownership
    const [existing] = await connection.query(
      'SELECT id, title, start_time, end_time, duration_minutes, status FROM exams WHERE id = ? AND teacher_id = ? LIMIT 1',
      [examId, teacherId]
    );

    if (existing.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Exam not found or access denied.' });
    }

    const currentExam = existing[0];

    if (['archived', 'deleted'].includes(currentExam.status)) {
      return res.status(400).json({
        error: 'BadRequest',
        message: 'Cannot modify schedule of an archived or deleted exam.'
      });
    }

    // Check for active attempts currently in progress
    const [activeRows] = await connection.query(
      `SELECT COUNT(*) AS active_count,
              MAX(TIMESTAMPDIFF(MINUTE, started_at, NOW())) AS max_elapsed_minutes
       FROM exam_attempts 
       WHERE exam_id = ? AND status = 'in_progress'`,
      [examId]
    );
    const activeCount = activeRows[0].active_count || 0;
    const maxElapsed = activeRows[0].max_elapsed_minutes || 0;

    if (activeCount > 0) {
      // Protect active students: do not decrease duration below their current elapsed time
      if (parsedDuration < currentExam.duration_minutes && parsedDuration <= maxElapsed) {
        return res.status(409).json({
          error: 'Conflict',
          message: `Cannot decrease duration to ${parsedDuration} mins while ${activeCount} student(s) are actively testing (one has already spent ${maxElapsed} mins).`
        });
      }

      // Forbid moving end time earlier than now while active attempts are running
      if (parsedEnd < new Date()) {
        return res.status(409).json({
          error: 'Conflict',
          message: 'Cannot move exam end time to the past while active attempts are currently in progress.'
        });
      }
    }

    await connection.query(
      `UPDATE exams 
       SET start_time = ?, end_time = ?, duration_minutes = ?, updated_at = NOW() 
       WHERE id = ? AND teacher_id = ?`,
      [parsedStart, parsedEnd, parsedDuration, examId, teacherId]
    );

    return res.status(200).json({
      message: 'Exam schedule and duration updated successfully.',
      exam: {
        id: examId,
        title: currentExam.title,
        start_time: parsedStart.toISOString(),
        end_time: parsedEnd.toISOString(),
        duration_minutes: parsedDuration,
        active_attempts_protected: activeCount
      }
    });
  } catch (error) {
    console.error('[TeacherController] Error updating exam schedule:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to update exam schedule.'
    });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * GET /api/teacher/questions
 * Question Bank: Lists all questions authored by the teacher across exams.
 * Supports filtering by exam_id, question type ('mcq', 'coding'), and keyword search.
 */
async function getTeacherQuestions(req, res) {
  const teacherId = req.user.id;
  const { exam_id, type, search } = req.query;

  let connection;
  try {
    connection = await pool.getConnection();

    let whereConditions = ['e.teacher_id = ?', 'e.status NOT IN ("archived", "deleted")'];
    let queryParams = [teacherId];

    if (exam_id && parseInt(exam_id, 10) > 0) {
      whereConditions.push('q.exam_id = ?');
      queryParams.push(parseInt(exam_id, 10));
    }

    if (type && ['mcq', 'coding'].includes(type)) {
      whereConditions.push('q.type = ?');
      queryParams.push(type);
    }

    if (search && typeof search === 'string' && search.trim().length > 0) {
      whereConditions.push('(q.question_text LIKE ? OR e.title LIKE ? OR e.subject LIKE ?)');
      const term = `%${search.trim()}%`;
      queryParams.push(term, term, term);
    }

    const whereClause = `WHERE ${whereConditions.join(' AND ')}`;

    const [questions] = await connection.query(
      `SELECT 
         q.id,
         q.exam_id,
         e.title AS exam_title,
         e.subject,
         q.type,
         q.question_text,
         q.marks,
         q.negative_marks,
         q.order_index,
         q.created_at,
         (SELECT COUNT(*) FROM mcq_options mo WHERE mo.question_id = q.id) AS option_count,
         (SELECT COUNT(*) FROM coding_test_cases tc 
          JOIN coding_problems cp ON tc.coding_problem_id = cp.id 
          WHERE cp.question_id = q.id) AS test_case_count
       FROM questions q
       JOIN exams e ON q.exam_id = e.id
       ${whereClause}
       ORDER BY q.created_at DESC, q.id DESC`,
      queryParams
    );

    // Fetch MCQ options for MCQ questions
    const mcqQuestionIds = questions.filter((q) => q.type === 'mcq').map((q) => q.id);
    let optionsMap = {};
    if (mcqQuestionIds.length > 0) {
      const [optRows] = await connection.query(
        `SELECT id, question_id, option_text, is_correct, order_index 
         FROM mcq_options 
         WHERE question_id IN (?) 
         ORDER BY order_index ASC`,
        [mcqQuestionIds]
      );
      for (const opt of optRows) {
        if (!optionsMap[opt.question_id]) optionsMap[opt.question_id] = [];
        optionsMap[opt.question_id].push(opt);
      }
    }

    // Fetch coding problem details for coding questions
    const codingQuestionIds = questions.filter((q) => q.type === 'coding').map((q) => q.id);
    let codingMap = {};
    if (codingQuestionIds.length > 0) {
      const [codingRows] = await connection.query(
        `SELECT id, question_id, problem_statement, constraints, sample_input, sample_output,
                time_limit_ms, memory_limit_mb, allowed_languages
         FROM coding_problems
         WHERE question_id IN (?)`,
        [codingQuestionIds]
      );
      for (const cp of codingRows) {
        codingMap[cp.question_id] = cp;
      }
    }

    const enrichedQuestions = questions.map((q) => ({
      ...q,
      options: optionsMap[q.id] || [],
      coding_problem: codingMap[q.id] || null
    }));

    return res.status(200).json({ questions: enrichedQuestions });
  } catch (error) {
    console.error('[TeacherController] Error fetching question bank:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve question bank.'
    });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * GET /api/teacher/submissions
 * Submissions: Lists student submissions across the teacher's exams.
 * Supports filtering by exam_id, status ('submitted', 'evaluated'), and student name/email search.
 */
async function getTeacherSubmissions(req, res) {
  const teacherId = req.user.id;
  const { exam_id, status, search } = req.query;

  let connection;
  try {
    connection = await pool.getConnection();

    let whereConditions = ['e.teacher_id = ?'];
    let queryParams = [teacherId];

    if (exam_id && parseInt(exam_id, 10) > 0) {
      whereConditions.push('ea.exam_id = ?');
      queryParams.push(parseInt(exam_id, 10));
    }

    if (status && ['submitted', 'evaluated', 'in_progress'].includes(status)) {
      whereConditions.push('ea.status = ?');
      queryParams.push(status);
    } else {
      whereConditions.push('ea.status IN ("submitted", "evaluated")');
    }

    if (search && typeof search === 'string' && search.trim().length > 0) {
      whereConditions.push('(u.name LIKE ? OR u.email LIKE ? OR e.title LIKE ?)');
      const term = `%${search.trim()}%`;
      queryParams.push(term, term, term);
    }

    const whereClause = `WHERE ${whereConditions.join(' AND ')}`;

    const [submissions] = await connection.query(
      `SELECT 
         ea.id AS attempt_id,
         ea.exam_id,
         e.title AS exam_title,
         e.subject,
         e.total_marks AS exam_total_marks,
         e.passing_marks AS exam_passing_marks,
         ea.student_id,
         u.name AS student_name,
         u.email AS student_email,
         ea.status AS attempt_status,
         ea.started_at,
         ea.submitted_at,
         ea.auto_submitted,
         er.id AS result_id,
         er.mcq_marks,
         er.coding_marks,
         er.total_obtained,
         er.percentage,
         er.grade,
         er.passed,
         (SELECT COUNT(*) FROM student_answers sa WHERE sa.attempt_id = ea.id) AS answers_recorded,
         (SELECT COUNT(*) FROM proctoring_logs pl WHERE pl.attempt_id = ea.id) AS infractions_count
       FROM exam_attempts ea
       JOIN exams e ON ea.exam_id = e.id
       JOIN users u ON ea.student_id = u.id
       LEFT JOIN exam_results er ON er.attempt_id = ea.id
       ${whereClause}
       ORDER BY ea.submitted_at DESC, ea.id DESC`,
      queryParams
    );

    return res.status(200).json({ submissions });
  } catch (error) {
    console.error('[TeacherController] Error fetching submissions:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve submissions.'
    });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * GET /api/teacher/submissions/:attemptId
 * Details for a specific student attempt: MCQ responses, chosen options, correctness, and coding results.
 */
async function getSubmissionDetails(req, res) {
  const teacherId = req.user.id;
  const attemptId = parseInt(req.params.attemptId, 10);

  if (!Number.isSafeInteger(attemptId) || attemptId <= 0) {
    return res.status(400).json({ error: 'BadRequest', message: 'Invalid attempt ID.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // Verify attempt belongs to teacher's exam
    const [attemptRows] = await connection.query(
      `SELECT 
         ea.id AS attempt_id,
         ea.exam_id,
         e.title AS exam_title,
         e.subject,
         e.duration_minutes,
         e.total_marks AS exam_total_marks,
         e.passing_marks AS exam_passing_marks,
         ea.student_id,
         u.name AS student_name,
         u.email AS student_email,
         ea.status AS attempt_status,
         ea.started_at,
         ea.submitted_at,
         ea.auto_submitted,
         er.mcq_marks,
         er.coding_marks,
         er.total_obtained,
         er.percentage,
         er.grade,
         er.passed
       FROM exam_attempts ea
       JOIN exams e ON ea.exam_id = e.id
       JOIN users u ON ea.student_id = u.id
       LEFT JOIN exam_results er ON er.attempt_id = ea.id
       WHERE ea.id = ? AND e.teacher_id = ?
       LIMIT 1`,
      [attemptId, teacherId]
    );

    if (attemptRows.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Submission not found or access denied.' });
    }

    const attempt = attemptRows[0];

    // Fetch MCQ answers with selected options and correct options
    const [mcqAnswers] = await connection.query(
      `SELECT 
         sa.id AS answer_id,
         sa.question_id,
         q.question_text,
         q.marks AS question_marks,
         q.negative_marks,
         sa.selected_option_id,
         mo.option_text AS selected_option_text,
         mo.is_correct AS is_selected_correct,
         (SELECT mo2.id FROM mcq_options mo2 WHERE mo2.question_id = q.id AND mo2.is_correct = 1 LIMIT 1) AS correct_option_id,
         (SELECT mo2.option_text FROM mcq_options mo2 WHERE mo2.question_id = q.id AND mo2.is_correct = 1 LIMIT 1) AS correct_option_text
       FROM student_answers sa
       JOIN questions q ON sa.question_id = q.id
       LEFT JOIN mcq_options mo ON sa.selected_option_id = mo.id
       WHERE sa.attempt_id = ? AND q.type = 'mcq'
       ORDER BY q.order_index ASC, q.id ASC`,
      [attemptId]
    );

    // Fetch coding submissions
    const [codingSubmissions] = await connection.query(
      `SELECT 
         cs.id,
         cs.question_id,
         q.question_text,
         q.marks AS question_marks,
         cs.language,
         cs.source_code,
         cs.status,
         cs.score,
         cs.test_cases_passed,
         cs.test_cases_total,
         cs.execution_time_ms,
         cs.error_message,
         cs.submitted_at
       FROM coding_submissions cs
       JOIN questions q ON cs.question_id = q.id
       WHERE cs.attempt_id = ?
       ORDER BY cs.submitted_at DESC`,
      [attemptId]
    );

    // Fetch proctoring logs for this attempt
    const [logs] = await connection.query(
      `SELECT id, event_type, event_metadata, timestamp
       FROM proctoring_logs
       WHERE attempt_id = ?
       ORDER BY timestamp ASC`,
      [attemptId]
    );

    return res.status(200).json({
      attempt,
      mcq_answers: mcqAnswers,
      coding_submissions: codingSubmissions,
      proctoring_logs: logs
    });
  } catch (error) {
    console.error('[TeacherController] Error fetching submission details:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve submission details.'
    });
  } finally {
    if (connection) connection.release();
  }
}

module.exports = {
  getTeacherDashboardStats,
  getTeacherExams,
  createTeacherExam,
  deleteTeacherExam,
  updateExamSchedule,
  getExamDetails,
  getTeacherQuestions,
  addExamQuestion,
  addCodingQuestion,
  updateCodingQuestion,
  deleteCodingQuestion,
  getExamCodingSubmissions,
  getTeacherSubmissions,
  getSubmissionDetails,
  getActiveStudents,
  assignStudentsToExam,
  updateTeacherExamStatus,
  getExamProctoringLogs
};
