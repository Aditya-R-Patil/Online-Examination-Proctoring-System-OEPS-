const { pool } = require('../config/database');
const {
  checkDockerAvailability,
  evaluateSubmissionAgainstTestCases,
  executeCodeInSandbox
} = require('../services/dockerExecutionService');

/**
 * GET /api/student/dashboard/summary
 * Student retrieves dashboard summary scoped strictly to their authenticated student ID
 */
async function getStudentDashboardSummary(req, res) {
  const studentId = req.user.id;

  let connection;
  try {
    connection = await pool.getConnection();

    // 1. Verification status
    const [verificationRows] = await connection.query(
      `
      SELECT status, rejection_reason, updated_at
      FROM student_verifications
      WHERE student_id = ?
      LIMIT 1
      `,
      [studentId]
    );

    const verification = verificationRows[0] || {
      status: 'approved',
      rejection_reason: null,
      updated_at: null
    };

    // 2. Aggregate metrics
    const [metricRows] = await connection.query(
      `
      SELECT
        (SELECT COUNT(DISTINCT e.id)
         FROM exam_assignments ea
         JOIN exams e ON ea.exam_id = e.id
         WHERE ea.student_id = ?
           AND e.start_time > NOW()
           AND e.status IN ('scheduled', 'active')
           AND NOT EXISTS (
             SELECT 1 FROM exam_attempts att
             WHERE att.exam_id = e.id AND att.student_id = ? AND att.status IN ('submitted', 'evaluated')
           )
        ) AS upcoming_count,
        (SELECT COUNT(DISTINCT e.id)
         FROM exam_assignments ea
         JOIN exams e ON ea.exam_id = e.id
         LEFT JOIN exam_attempts att ON att.exam_id = e.id AND att.student_id = ?
         WHERE ea.student_id = ?
           AND e.status = 'active'
           AND NOW() BETWEEN e.start_time AND e.end_time
           AND (att.id IS NULL OR att.status = 'in_progress')
        ) AS ongoing_count,
        (SELECT COUNT(*)
         FROM exam_attempts
         WHERE student_id = ? AND status IN ('submitted', 'evaluated')
        ) AS completed_attempts_count,
        (SELECT COUNT(*)
         FROM exam_results
         WHERE student_id = ? AND passed = 1
        ) AS passed_results_count
      `,
      [studentId, studentId, studentId, studentId, studentId, studentId]
    );

    // 3. Ongoing exams list
    const [ongoingExams] = await connection.query(
      `
      SELECT e.id, e.title, e.subject, e.start_time, e.end_time, e.duration_minutes
      FROM exam_assignments ea
      JOIN exams e ON ea.exam_id = e.id
      LEFT JOIN exam_attempts att ON att.exam_id = e.id AND att.student_id = ea.student_id
      WHERE ea.student_id = ?
        AND e.status = 'active'
        AND NOW() BETWEEN e.start_time AND e.end_time
        AND (att.id IS NULL OR att.status = 'in_progress')
      ORDER BY e.end_time ASC
      LIMIT 5
      `,
      [studentId]
    );

    // 4. Upcoming exams list
    const [upcomingExams] = await connection.query(
      `
      SELECT e.id, e.title, e.subject, e.start_time, e.end_time, e.duration_minutes
      FROM exam_assignments ea
      JOIN exams e ON ea.exam_id = e.id
      WHERE ea.student_id = ?
        AND e.start_time > NOW()
        AND e.status IN ('scheduled', 'active')
        AND NOT EXISTS (
          SELECT 1 FROM exam_attempts att
          WHERE att.exam_id = e.id AND att.student_id = ? AND att.status IN ('submitted', 'evaluated')
        )
      ORDER BY e.start_time ASC
      LIMIT 5
      `,
      [studentId, studentId]
    );

    // 5. Recent 5 graded outcomes
    const [recentResults] = await connection.query(
      `
      SELECT r.id, r.id AS result_id, e.title AS exam_title, r.total_obtained, e.total_marks, r.percentage, r.grade, r.passed, r.calculated_at
      FROM exam_results r
      JOIN exams e ON r.exam_id = e.id
      WHERE r.student_id = ?
      ORDER BY r.calculated_at DESC
      LIMIT 5
      `,
      [studentId]
    );

    const metrics = metricRows[0] || {};

    return res.status(200).json({
      verification: {
        status: verification.status || 'approved',
        rejection_reason: verification.rejection_reason || null,
        updated_at: verification.updated_at || null
      },
      metrics: {
        upcoming_count: Number(metrics.upcoming_count) || 0,
        ongoing_count: Number(metrics.ongoing_count) || 0,
        completed_attempts_count: Number(metrics.completed_attempts_count) || 0,
        passed_results_count: Number(metrics.passed_results_count) || 0
      },
      ongoing_exams: ongoingExams || [],
      upcoming_exams: upcomingExams || [],
      recent_results: recentResults || []
    });
  } catch (error) {
    console.error('[StudentController] Error fetching dashboard summary.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve student dashboard summary.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * Helper: Automatically evaluate student answers and finalize attempt in database
 */
async function evaluateAndFinalizeAttempt(connection, attemptId, examId, studentId, exam, autoSubmitted = false) {
  const totalMarks = Number(exam.total_marks) || 100;
  const passingMarks = Number(exam.passing_marks) || 40;

  // 1. Fetch questions and correct option IDs
  const [questions] = await connection.query(
    `
    SELECT q.id, q.marks, q.negative_marks, o.id AS correct_option_id
    FROM questions q
    LEFT JOIN mcq_options o ON o.question_id = q.id AND o.is_correct = 1
    WHERE q.exam_id = ?
    `,
    [examId]
  );

  // 2. Fetch saved student answers
  const [savedAnswers] = await connection.query(
    `SELECT question_id, selected_option_id FROM student_answers WHERE attempt_id = ?`,
    [attemptId]
  );

  const answerMap = new Map();
  savedAnswers.forEach((a) => answerMap.set(a.question_id, a.selected_option_id));

  // 3. Score MCQ answers
  let mcqMarks = 0;
  for (const q of questions) {
    const selected = answerMap.get(q.id);
    if (selected !== undefined && selected !== null) {
      if (Number(selected) === Number(q.correct_option_id)) {
        mcqMarks += Number(q.marks) || 0;
      } else if (Number(q.negative_marks) > 0) {
        mcqMarks -= Number(q.negative_marks);
      }
    }
  }

  if (mcqMarks < 0) mcqMarks = 0;

  // 3b. Score Coding questions: take the maximum score achieved for each distinct coding question
  const [codingSubmissions] = await connection.query(
    `
    SELECT question_id, MAX(score) AS max_score
    FROM coding_submissions
    WHERE attempt_id = ?
    GROUP BY question_id
    `,
    [attemptId]
  );
  let codingMarks = 0;
  codingSubmissions.forEach((cs) => {
    codingMarks += Number(cs.max_score) || 0;
  });

  const totalObtained = Math.round((mcqMarks + codingMarks) * 100) / 100;
  const percentage = totalMarks > 0 ? Math.round(((totalObtained / totalMarks) * 100) * 100) / 100 : 0;
  const passed = totalObtained >= passingMarks;

  let grade = 'F';
  if (percentage >= 90) grade = 'A';
  else if (percentage >= 80) grade = 'B';
  else if (percentage >= 70) grade = 'C';
  else if (percentage >= 60) grade = 'D';
  else if (passed) grade = 'E';

  // 4. Upsert exam_results
  await connection.query(
    `
    INSERT INTO exam_results (
      attempt_id, student_id, exam_id, mcq_marks, coding_marks, total_obtained, percentage, grade, passed, calculated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
    ON DUPLICATE KEY UPDATE
      mcq_marks = VALUES(mcq_marks),
      coding_marks = VALUES(coding_marks),
      total_obtained = VALUES(total_obtained),
      percentage = VALUES(percentage),
      grade = VALUES(grade),
      passed = VALUES(passed),
      calculated_at = NOW()
    `,
    [attemptId, studentId, examId, mcqMarks, codingMarks, totalObtained, percentage, grade, passed ? 1 : 0]
  );

  // 5. Update exam_attempts
  await connection.query(
    `UPDATE exam_attempts SET status = 'evaluated', submitted_at = NOW(), auto_submitted = ? WHERE id = ?`,
    [autoSubmitted ? 1 : 0, attemptId]
  );

  return {
    attempt_id: attemptId,
    exam_id: examId,
    mcq_marks: mcqMarks,
    coding_marks: codingMarks,
    total_obtained: totalObtained,
    total_marks: totalMarks,
    passing_marks: passingMarks,
    percentage,
    grade,
    passed,
    auto_submitted: Boolean(autoSubmitted)
  };
}

/**
 * Helper: Reliability sweep to finalize any expired in_progress attempts
 */
async function finalizeExpiredAttempts(connection) {
  try {
    const [expiredRows] = await connection.query(
      `
      SELECT att.id AS attempt_id, att.exam_id, att.student_id, e.total_marks, e.passing_marks
      FROM exam_attempts att
      JOIN exams e ON att.exam_id = e.id
      WHERE att.status = 'in_progress'
        AND (
          TIMESTAMPDIFF(SECOND, att.started_at, NOW()) > (e.duration_minutes * 60 + 30)
          OR (e.end_time IS NOT NULL AND NOW() > (e.end_time + INTERVAL 30 SECOND))
        )
      LIMIT 25
      `
    );

    for (const row of expiredRows) {
      await evaluateAndFinalizeAttempt(
        connection,
        row.attempt_id,
        row.exam_id,
        row.student_id,
        { total_marks: row.total_marks, passing_marks: row.passing_marks },
        true
      );
    }
  } catch (err) {
    console.error('[StudentController] Error auto-finalizing expired attempts:', err);
  }
}

/**
 * GET /api/student/exams
 * List all exams assigned to the authenticated student
 */
async function getStudentExams(req, res) {
  const studentId = req.user.id;
  let connection;
  try {
    connection = await pool.getConnection();

    // Finalize any expired attempts first
    await finalizeExpiredAttempts(connection);

    const [exams] = await connection.query(
      `
      SELECT 
        e.id,
        e.title,
        e.subject,
        e.start_time,
        e.end_time,
        e.duration_minutes,
        e.total_marks,
        e.passing_marks,
        e.status AS exam_status,
        u.name AS teacher_name,
        (SELECT COUNT(*) FROM questions WHERE exam_id = e.id) AS total_questions,
        att.id AS attempt_id,
        att.status AS attempt_status,
        att.started_at,
        att.submitted_at,
        att.auto_submitted,
        res.mcq_marks,
        res.total_obtained,
        res.percentage,
        res.grade,
        res.passed
      FROM exam_assignments ea
      JOIN exams e ON ea.exam_id = e.id
      JOIN users u ON e.teacher_id = u.id
      LEFT JOIN exam_attempts att ON att.exam_id = e.id AND att.student_id = ea.student_id
      LEFT JOIN exam_results res ON res.attempt_id = att.id
      WHERE ea.student_id = ? AND e.status NOT IN ('archived', 'deleted')
      ORDER BY e.start_time DESC, e.id DESC
      `,
      [studentId]
    );

    return res.status(200).json({ exams });
  } catch (error) {
    console.error('[StudentController] Error fetching assigned exams:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve assigned exams.'
    });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * GET /api/student/exams/:examId
 * Get details of an assigned exam
 */
async function getStudentExamDetails(req, res) {
  const studentId = req.user.id;
  const examId = Number(req.params.examId);

  if (!examId || isNaN(examId)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Valid exam ID is required.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // Finalize any expired attempts
    await finalizeExpiredAttempts(connection);

    // Verify assignment
    const [assigned] = await connection.query(
      `SELECT id FROM exam_assignments WHERE exam_id = ? AND student_id = ? LIMIT 1`,
      [examId, studentId]
    );

    if (assigned.length === 0) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'You are not assigned to this exam.'
      });
    }

    const [rows] = await connection.query(
      `
      SELECT 
        e.id,
        e.title,
        e.subject,
        e.start_time,
        e.end_time,
        e.duration_minutes,
        e.total_marks,
        e.passing_marks,
        e.status AS exam_status,
        u.name AS teacher_name,
        (SELECT COUNT(*) FROM questions WHERE exam_id = e.id) AS total_questions,
        att.id AS attempt_id,
        att.status AS attempt_status,
        att.started_at,
        att.submitted_at,
        att.auto_submitted,
        res.mcq_marks,
        res.total_obtained,
        res.percentage,
        res.grade,
        res.passed
      FROM exams e
      JOIN users u ON e.teacher_id = u.id
      LEFT JOIN exam_attempts att ON att.exam_id = e.id AND att.student_id = ?
      LEFT JOIN exam_results res ON res.attempt_id = att.id
      WHERE e.id = ?
      LIMIT 1
      `,
      [studentId, examId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Exam not found.' });
    }

    return res.status(200).json({ exam: rows[0] });
  } catch (error) {
    console.error('[StudentController] Error fetching exam details:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve exam details.'
    });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * POST /api/student/exams/:examId/start
 * Start or resume taking an exam with strict window and duration checks
 */
async function startStudentExam(req, res) {
  const studentId = req.user.id;
  const examId = Number(req.params.examId);

  if (!examId || isNaN(examId)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Valid exam ID is required.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // 1. Verify student is assigned
    const [assigned] = await connection.query(
      `SELECT id FROM exam_assignments WHERE exam_id = ? AND student_id = ? LIMIT 1`,
      [examId, studentId]
    );
    if (assigned.length === 0) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'You are not assigned to take this exam.'
      });
    }

    // 2. Verify student verification status
    const [verification] = await connection.query(
      `SELECT status FROM student_verifications WHERE student_id = ? LIMIT 1`,
      [studentId]
    );
    if (verification.length > 0 && verification[0].status !== 'approved') {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Your student account must be approved before you can attempt exams.'
      });
    }

    // 3. Verify exam exists and is scheduled/active
    const [examRows] = await connection.query(
      `
      SELECT id, title, subject, duration_minutes, total_marks, passing_marks, status, start_time, end_time,
             (start_time IS NOT NULL AND start_time > NOW()) AS is_future,
             (end_time IS NOT NULL AND end_time < NOW()) AS is_past_end
      FROM exams 
      WHERE id = ? 
      LIMIT 1
      `,
      [examId]
    );
    if (examRows.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Exam not found.' });
    }
    const exam = examRows[0];
    if (['draft', 'archived', 'deleted'].includes(exam.status)) {
      return res.status(400).json({ error: 'BadRequest', message: 'This exam is not available for testing.' });
    }

    // Validate start window: cannot start before scheduled start_time
    if (exam.is_future) {
      return res.status(400).json({
        error: 'BadRequest',
        message: 'This examination has not started yet.'
      });
    }

    // 4. Check existing attempt
    let attemptId;
    const [attempts] = await connection.query(
      `
      SELECT att.id, att.status, att.started_at,
             (TIMESTAMPDIFF(SECOND, att.started_at, NOW()) > (e.duration_minutes * 60 + 30)) AS is_duration_expired,
             (e.end_time IS NOT NULL AND NOW() > (e.end_time + INTERVAL 30 SECOND)) AS is_past_end
      FROM exam_attempts att
      JOIN exams e ON att.exam_id = e.id
      WHERE att.exam_id = ? AND att.student_id = ? 
      LIMIT 1
      `,
      [examId, studentId]
    );

    if (attempts.length > 0) {
      const attempt = attempts[0];
      if (attempt.status === 'submitted' || attempt.status === 'evaluated') {
        return res.status(400).json({
          error: 'BadRequest',
          message: 'You have already submitted this exam.'
        });
      }

      // Check if attempt duration has expired on server
      if (attempt.is_duration_expired || attempt.is_past_end) {
        // Auto-finalize and evaluate
        const outcome = await evaluateAndFinalizeAttempt(connection, attempt.id, examId, studentId, exam, true);
        return res.status(403).json({
          error: 'ExamExpired',
          message: 'Your allocated time for this examination has expired. Your responses have been automatically submitted and evaluated.',
          attempt_id: attempt.id,
          expired: true,
          result: outcome
        });
      }

      attemptId = attempt.id;
    } else {
      // Validate end window before creating brand new attempt
      if (exam.is_past_end) {
        return res.status(400).json({
          error: 'BadRequest',
          message: 'The scheduled window for this examination has ended.'
        });
      }

      // Create new attempt
      const [insertRes] = await connection.query(
        `INSERT INTO exam_attempts (exam_id, student_id, started_at, status) VALUES (?, ?, NOW(), 'in_progress')`,
        [examId, studentId]
      );
      attemptId = insertRes.insertId;
    }

    // 5. Fetch questions (never select is_correct, never expose hidden test cases)
    const [questions] = await connection.query(
      `
      SELECT id, type, question_text, marks, negative_marks, order_index
      FROM questions
      WHERE exam_id = ?
      ORDER BY order_index ASC, id ASC
      `,
      [examId]
    );

    if (questions.length > 0) {
      const questionIds = questions.map((q) => q.id);

      // Fetch MCQ options (no is_correct)
      const [options] = await connection.query(
        `
        SELECT id, question_id, option_text, order_index
        FROM mcq_options
        WHERE question_id IN (?)
        ORDER BY order_index ASC, id ASC
        `,
        [questionIds]
      );

      const optionMap = {};
      options.forEach((opt) => {
        if (!optionMap[opt.question_id]) optionMap[opt.question_id] = [];
        optionMap[opt.question_id].push({
          id: opt.id,
          option_text: opt.option_text,
          order_index: opt.order_index
        });
      });

      // Fetch coding problem details & ONLY sample/public test cases (is_hidden = 0)
      const [codingProblems] = await connection.query(
        `SELECT id, question_id, problem_statement, constraints, sample_input, sample_output,
                time_limit_ms, memory_limit_mb, allowed_languages
         FROM coding_problems
         WHERE question_id IN (?)`,
        [questionIds]
      );

      const codingProblemIds = codingProblems.map((cp) => cp.id);
      let sampleTestCasesMap = {};

      if (codingProblemIds.length > 0) {
        // STRICT SECURITY: Never select is_hidden = 1 for students!
        const [sampleTc] = await connection.query(
          `SELECT id, coding_problem_id, input_data, expected_output, is_hidden, order_index
           FROM coding_test_cases
           WHERE coding_problem_id IN (?) AND is_hidden = 0
           ORDER BY order_index ASC, id ASC`,
          [codingProblemIds]
        );

        sampleTc.forEach((tc) => {
          if (!sampleTestCasesMap[tc.coding_problem_id]) sampleTestCasesMap[tc.coding_problem_id] = [];
          sampleTestCasesMap[tc.coding_problem_id].push(tc);
        });
      }

      const codingMap = {};
      codingProblems.forEach((cp) => {
        codingMap[cp.question_id] = {
          ...cp,
          sample_test_cases: sampleTestCasesMap[cp.id] || []
        };
      });

      questions.forEach((q) => {
        q.options = optionMap[q.id] || [];
        q.coding_details = codingMap[q.id] || null;
      });
    }

    // 6. Fetch existing student answers (both MCQ and code drafts)
    const [answers] = await connection.query(
      `SELECT question_id, selected_option_id, code_content, is_marked_for_review FROM student_answers WHERE attempt_id = ?`,
      [attemptId]
    );

    // 7. Fetch existing coding submissions for this attempt
    const [submissions] = await connection.query(
      `SELECT id, question_id, language, source_code, status, score, test_cases_passed, test_cases_total, submitted_at
       FROM coding_submissions
       WHERE attempt_id = ?
       ORDER BY id DESC`,
      [attemptId]
    );

    return res.status(200).json({
      attempt_id: attemptId,
      exam,
      questions,
      saved_answers: answers,
      saved_submissions: submissions || []
    });
  } catch (error) {
    console.error('[StudentController] Error starting exam:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to start exam session.'
    });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * POST /api/student/exams/:examId/answers
 * Auto-save student's MCQ answer with server-side timeout enforcement
 */
async function saveStudentAnswer(req, res) {
  const studentId = req.user.id;
  const examId = Number(req.params.examId);
  const { question_id, selected_option_id, is_marked_for_review } = req.body;

  if (!examId || !question_id) {
    return res.status(400).json({ error: 'ValidationError', message: 'Exam ID and Question ID are required.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // Verify active attempt and fetch exam limits
    const [attempts] = await connection.query(
      `
      SELECT att.id, att.started_at, e.duration_minutes, e.end_time, e.total_marks, e.passing_marks,
             (TIMESTAMPDIFF(SECOND, att.started_at, NOW()) > (e.duration_minutes * 60 + 30)) AS is_duration_expired,
             (e.end_time IS NOT NULL AND NOW() > (e.end_time + INTERVAL 30 SECOND)) AS is_past_end
      FROM exam_attempts att
      JOIN exams e ON att.exam_id = e.id
      WHERE att.exam_id = ? AND att.student_id = ? AND att.status = 'in_progress'
      LIMIT 1
      `,
      [examId, studentId]
    );

    if (attempts.length === 0) {
      return res.status(400).json({ error: 'BadRequest', message: 'No active exam attempt found.' });
    }

    const attempt = attempts[0];
    const attemptId = attempt.id;

    // Server-Side Exam Timeout Check via database calculation
    if (attempt.is_duration_expired || attempt.is_past_end) {
      // Auto-finalize and evaluate existing answers
      await evaluateAndFinalizeAttempt(connection, attemptId, examId, studentId, attempt, true);

      return res.status(403).json({
        error: 'ExamExpired',
        message: 'Examination time has expired. This answer was rejected and your exam has been automatically evaluated.',
        expired: true
      });
    }

    await connection.query(
      `
      INSERT INTO student_answers (attempt_id, question_id, selected_option_id, is_marked_for_review)
      VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        selected_option_id = VALUES(selected_option_id),
        is_marked_for_review = VALUES(is_marked_for_review),
        updated_at = NOW()
      `,
      [attemptId, question_id, selected_option_id || null, is_marked_for_review ? 1 : 0]
    );

    return res.status(200).json({ message: 'Answer saved successfully.' });
  } catch (error) {
    console.error('[StudentController] Error saving answer:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to save answer.'
    });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * POST /api/student/exams/:examId/submit
 * Submit exam & trigger automatic MCQ evaluation
 */
async function submitStudentExam(req, res) {
  const studentId = req.user.id;
  const examId = Number(req.params.examId);
  const { answers } = req.body; // Optional batch of answers

  if (!examId) {
    return res.status(400).json({ error: 'ValidationError', message: 'Exam ID is required.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // 1. Verify active attempt
    const [attempts] = await connection.query(
      `
      SELECT att.id, att.started_at, e.duration_minutes, e.end_time, e.total_marks, e.passing_marks,
             (TIMESTAMPDIFF(SECOND, att.started_at, NOW()) > (e.duration_minutes * 60 + 30)) AS is_duration_expired,
             (e.end_time IS NOT NULL AND NOW() > (e.end_time + INTERVAL 30 SECOND)) AS is_past_end
      FROM exam_attempts att
      JOIN exams e ON att.exam_id = e.id
      WHERE att.exam_id = ? AND att.student_id = ? AND att.status = 'in_progress'
      LIMIT 1
      `,
      [examId, studentId]
    );

    if (attempts.length === 0) {
      await connection.rollback();
      return res.status(400).json({ error: 'BadRequest', message: 'No active attempt found to submit.' });
    }

    const attempt = attempts[0];
    const attemptId = attempt.id;

    // Check if timeout elapsed via database calculation
    const autoSubmitted = Boolean(attempt.is_duration_expired || attempt.is_past_end);

    // 2. If client passed final answers batch and is not expired, persist them
    if (!autoSubmitted && Array.isArray(answers) && answers.length > 0) {
      for (const ans of answers) {
        if (ans.question_id) {
          await connection.query(
            `
            INSERT INTO student_answers (attempt_id, question_id, selected_option_id, is_marked_for_review)
            VALUES (?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
              selected_option_id = VALUES(selected_option_id),
              is_marked_for_review = VALUES(is_marked_for_review),
              updated_at = NOW()
            `,
            [attemptId, ans.question_id, ans.selected_option_id || null, ans.is_marked_for_review ? 1 : 0]
          );
        }
      }
    }

    // 3. Finalize and evaluate attempt
    const resultOutcome = await evaluateAndFinalizeAttempt(
      connection,
      attemptId,
      examId,
      studentId,
      attempt,
      autoSubmitted
    );

    await connection.commit();

    return res.status(200).json({
      message: 'Exam submitted and evaluated successfully.',
      result: resultOutcome
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error('[StudentController] Error submitting exam:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to submit and evaluate exam.'
    });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * GET /api/student/exams/:examId/result
 * Get evaluation result for an exam
 */
async function getStudentExamResult(req, res) {
  const studentId = req.user.id;
  const examId = Number(req.params.examId);

  if (!examId) {
    return res.status(400).json({ error: 'ValidationError', message: 'Exam ID is required.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    const [rows] = await connection.query(
      `
      SELECT 
        r.id,
        r.attempt_id,
        r.student_id,
        r.exam_id,
        r.mcq_marks,
        r.coding_marks,
        r.total_obtained,
        r.percentage,
        r.grade,
        r.passed,
        r.calculated_at,
        e.title AS exam_title,
        e.subject,
        e.total_marks,
        e.passing_marks,
        att.started_at,
        att.submitted_at,
        att.auto_submitted
      FROM exam_results r
      JOIN exams e ON r.exam_id = e.id
      JOIN exam_attempts att ON r.attempt_id = att.id
      WHERE r.exam_id = ? AND r.student_id = ?
      LIMIT 1
      `,
      [examId, studentId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Result not found for this exam.' });
    }

    return res.status(200).json({ result: rows[0] });
  } catch (error) {
    console.error('[StudentController] Error retrieving exam result:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve exam result.'
    });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * POST /api/student/exams/:examId/proctoring/events
 * Record suspicious activity telemetry (tab switches, focus loss, fullscreen exit, camera disable, connection loss)
 */
async function recordProctoringEvent(req, res) {
  const studentId = req.user.id;
  const examId = Number(req.params.examId);
  const { event_type, metadata } = req.body || {};

  const allowedTypes = ['tab_switch', 'focus_loss', 'fullscreen_exit', 'camera_off', 'connection_loss'];
  if (!allowedTypes.includes(event_type)) {
    return res.status(400).json({
      error: 'ValidationError',
      message: `Invalid event_type. Allowed types: ${allowedTypes.join(', ')}`
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // Verify active attempt for this student and exam
    const [attempts] = await connection.query(
      `SELECT id, status FROM exam_attempts WHERE exam_id = ? AND student_id = ? AND status = 'in_progress' LIMIT 1`,
      [examId, studentId]
    );

    if (attempts.length === 0) {
      return res.status(400).json({
        error: 'BadRequest',
        message: 'No active exam attempt found for logging proctoring events.'
      });
    }

    const attemptId = attempts[0].id;

    // Prevent excessive duplicates: throttle identical events within 2 seconds
    const [recent] = await connection.query(
      `
      SELECT id FROM proctoring_logs 
      WHERE attempt_id = ? AND event_type = ? AND timestamp >= NOW() - INTERVAL 2 SECOND 
      LIMIT 1
      `,
      [attemptId, event_type]
    );

    if (recent.length > 0) {
      return res.status(200).json({ message: 'Event throttled (duplicate).' });
    }

    const sanitizedMetadata = metadata && typeof metadata === 'object' ? JSON.stringify(metadata) : null;

    const [insertRes] = await connection.query(
      `
      INSERT INTO proctoring_logs (attempt_id, student_id, event_type, event_metadata, timestamp)
      VALUES (?, ?, ?, ?, NOW())
      `,
      [attemptId, studentId, event_type, sanitizedMetadata]
    );

    // Relay telemetry to supervisor room via Socket.IO
    try {
      const io = req.app.get('io');
      if (io) {
        io.to(`exam:${examId}`).emit('proctoring_telemetry', {
          student_id: studentId,
          student_name: req.user.name,
          student_email: req.user.email,
          event_type,
          metadata,
          timestamp: new Date().toISOString()
        });
      }
    } catch {}

    return res.status(201).json({
      message: 'Proctoring event logged successfully.',
      event_id: insertRes.insertId,
      event_type
    });
  } catch (error) {
    console.error('[StudentController] Error logging proctoring event:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to record proctoring telemetry.'
    });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * Helper to verify student active attempt and exam timing
 */
async function verifyActiveAttempt(connection, examId, studentId) {
  const [attempts] = await connection.query(
    `
    SELECT att.id AS attempt_id, att.status, att.started_at, e.duration_minutes, e.total_marks, e.passing_marks,
           (TIMESTAMPDIFF(SECOND, att.started_at, NOW()) > (e.duration_minutes * 60 + 30)) AS is_duration_expired,
           (e.end_time IS NOT NULL AND NOW() > (e.end_time + INTERVAL 30 SECOND)) AS is_past_end
    FROM exam_attempts att
    JOIN exams e ON att.exam_id = e.id
    WHERE att.exam_id = ? AND att.student_id = ?
    LIMIT 1
    `,
    [examId, studentId]
  );

  if (attempts.length === 0) {
    return { error: 'AttemptNotFound', status: 404, message: 'No examination attempt found.' };
  }

  const attempt = attempts[0];
  if (attempt.status === 'submitted' || attempt.status === 'evaluated') {
    return { error: 'ExamAlreadySubmitted', status: 400, message: 'You have already submitted this exam.' };
  }

  if (attempt.is_duration_expired || attempt.is_past_end) {
    return {
      error: 'ExamExpired',
      status: 403,
      message: 'Your allocated time for this examination has expired.',
      expired: true,
      attempt
    };
  }

  return { attempt };
}

/**
 * POST /api/student/exams/:examId/coding/:questionId/run
 * Run code against sample/public test cases only
 */
async function runStudentCodingSample(req, res) {
  const studentId = req.user.id;
  const examId = Number(req.params.examId);
  const questionId = Number(req.params.questionId);
  const { language, source_code } = req.body || {};

  if (!language || !source_code) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Language and source code are required.'
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // 1. Verify active attempt
    const attemptCheck = await verifyActiveAttempt(connection, examId, studentId);
    if (attemptCheck.error) {
      if (attemptCheck.expired) {
        await evaluateAndFinalizeAttempt(
          connection,
          attemptCheck.attempt.attempt_id,
          examId,
          studentId,
          attemptCheck.attempt,
          true
        );
      }
      return res.status(attemptCheck.status).json({
        error: attemptCheck.error,
        message: attemptCheck.message
      });
    }

    // 2. Fetch coding problem details & public test cases
    const [qRows] = await connection.query(
      `SELECT q.id, q.marks, cp.id AS coding_problem_id, cp.time_limit_ms, cp.memory_limit_mb, cp.allowed_languages
       FROM questions q
       JOIN coding_problems cp ON cp.question_id = q.id
       WHERE q.id = ? AND q.exam_id = ?
       LIMIT 1`,
      [questionId, examId]
    );

    if (qRows.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Coding question not found.' });
    }

    const problem = qRows[0];

    // Fetch sample/public test cases ONLY (is_hidden = 0)
    const [publicTestCases] = await connection.query(
      `SELECT id, input_data, expected_output
       FROM coding_test_cases
       WHERE coding_problem_id = ? AND is_hidden = 0
       ORDER BY order_index ASC, id ASC`,
      [problem.coding_problem_id]
    );

    // 3. Evaluate against public test cases
    const evalRes = await evaluateSubmissionAgainstTestCases({
      language,
      sourceCode: source_code,
      testCases: publicTestCases,
      timeLimitMs: problem.time_limit_ms,
      memoryLimitMb: problem.memory_limit_mb
    });

    if (evalRes.status === 'docker_unavailable') {
      return res.status(503).json({
        error: 'DockerUnavailable',
        message: evalRes.error_message
      });
    }

    return res.status(200).json({
      status: evalRes.status,
      test_cases_passed: evalRes.test_cases_passed,
      test_cases_total: evalRes.test_cases_total,
      execution_time_ms: evalRes.execution_time_ms,
      error_message: evalRes.error_message,
      results: evalRes.results
    });
  } catch (error) {
    console.error('[StudentController] Error running code against sample test cases:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to execute code.'
    });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * POST /api/student/exams/:examId/coding/:questionId/draft
 * Autosave student code draft to student_answers
 */
async function saveStudentCodingDraft(req, res) {
  const studentId = req.user.id;
  const examId = Number(req.params.examId);
  const questionId = Number(req.params.questionId);
  const { code_content } = req.body || {};

  let connection;
  try {
    connection = await pool.getConnection();

    const attemptCheck = await verifyActiveAttempt(connection, examId, studentId);
    if (attemptCheck.error) {
      return res.status(attemptCheck.status).json({
        error: attemptCheck.error,
        message: attemptCheck.message
      });
    }

    const attemptId = attemptCheck.attempt.attempt_id;

    await connection.query(
      `INSERT INTO student_answers (attempt_id, question_id, code_content)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE code_content = VALUES(code_content), updated_at = NOW()`,
      [attemptId, questionId, code_content || '']
    );

    return res.status(200).json({ message: 'Code draft autosaved successfully.' });
  } catch (error) {
    console.error('[StudentController] Error autosaving code draft:', error);
    return res.status(500).json({ error: 'InternalServerError', message: 'Failed to autosave code.' });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * POST /api/student/exams/:examId/coding/:questionId/submit
 * Submit code for official evaluation against both public and hidden test cases
 */
async function submitStudentCodingQuestion(req, res) {
  const studentId = req.user.id;
  const examId = Number(req.params.examId);
  const questionId = Number(req.params.questionId);
  const { language, source_code } = req.body || {};

  if (!language || !source_code) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Language and source code are required.'
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // 1. Verify active attempt and timing
    const attemptCheck = await verifyActiveAttempt(connection, examId, studentId);
    if (attemptCheck.error) {
      if (attemptCheck.expired) {
        await evaluateAndFinalizeAttempt(
          connection,
          attemptCheck.attempt.attempt_id,
          examId,
          studentId,
          attemptCheck.attempt,
          true
        );
      }
      return res.status(attemptCheck.status).json({
        error: attemptCheck.error,
        message: attemptCheck.message
      });
    }

    const attemptId = attemptCheck.attempt.attempt_id;

    // 2. Fetch coding problem details & ALL test cases (backend only!)
    const [qRows] = await connection.query(
      `SELECT q.id, q.marks, cp.id AS coding_problem_id, cp.time_limit_ms, cp.memory_limit_mb, cp.allowed_languages
       FROM questions q
       JOIN coding_problems cp ON cp.question_id = q.id
       WHERE q.id = ? AND q.exam_id = ?
       LIMIT 1`,
      [questionId, examId]
    );

    if (qRows.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Coding question not found.' });
    }

    const problem = qRows[0];

    const [allTestCases] = await connection.query(
      `SELECT id, input_data, expected_output, is_hidden
       FROM coding_test_cases
       WHERE coding_problem_id = ?
       ORDER BY order_index ASC, id ASC`,
      [problem.coding_problem_id]
    );

    // 3. Evaluate against all test cases
    const evalRes = await evaluateSubmissionAgainstTestCases({
      language,
      sourceCode: source_code,
      testCases: allTestCases,
      timeLimitMs: problem.time_limit_ms,
      memoryLimitMb: problem.memory_limit_mb
    });

    if (evalRes.status === 'docker_unavailable') {
      return res.status(503).json({
        error: 'DockerUnavailable',
        message: evalRes.error_message
      });
    }

    // 4. Calculate score
    const maxMarks = Number(problem.marks) || 10;
    const score =
      evalRes.test_cases_total > 0
        ? Math.round(((evalRes.test_cases_passed / evalRes.test_cases_total) * maxMarks) * 100) / 100
        : 0;

    // 5. Store in coding_submissions
    const [subResult] = await connection.query(
      `INSERT INTO coding_submissions (
        attempt_id, question_id, language, source_code, status, score,
        error_message, test_cases_passed, test_cases_total, execution_time_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        attemptId,
        questionId,
        language,
        source_code,
        evalRes.status,
        score,
        evalRes.error_message || null,
        evalRes.test_cases_passed,
        evalRes.test_cases_total,
        evalRes.execution_time_ms
      ]
    );
    const submissionId = subResult.insertId;

    // 6. Store individual test case results
    for (const r of evalRes.results) {
      await connection.query(
        `INSERT INTO coding_test_case_results (
          submission_id, test_case_id, status, actual_output, execution_time_ms
        ) VALUES (?, ?, ?, ?, ?)`,
        [submissionId, r.test_case_id, r.status, r.actual_output || '', r.execution_time_ms || 0]
      );
    }

    // 7. Also save source code draft to student_answers
    await connection.query(
      `INSERT INTO student_answers (attempt_id, question_id, code_content)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE code_content = VALUES(code_content), updated_at = NOW()`,
      [attemptId, questionId, source_code]
    );

    // 8. Construct sanitized output: NEVER expose hidden test case inputs or expected outputs!
    const publicTcMap = new Set(
      allTestCases.filter((tc) => tc.is_hidden === 0).map((tc) => tc.id)
    );

    let hiddenPassedCount = 0;
    let hiddenTotalCount = 0;
    const publicResults = [];

    evalRes.results.forEach((r) => {
      if (publicTcMap.has(r.test_case_id)) {
        publicResults.push({
          test_case_id: r.test_case_id,
          is_hidden: false,
          status: r.status,
          actual_output: r.actual_output,
          execution_time_ms: r.execution_time_ms
        });
      } else {
        hiddenTotalCount++;
        if (r.status === 'passed') hiddenPassedCount++;
      }
    });

    return res.status(200).json({
      message: 'Coding submission evaluated successfully.',
      submission_id: submissionId,
      status: evalRes.status,
      score,
      max_marks: maxMarks,
      test_cases_passed: evalRes.test_cases_passed,
      test_cases_total: evalRes.test_cases_total,
      execution_time_ms: evalRes.execution_time_ms,
      error_message: evalRes.error_message,
      public_results: publicResults,
      hidden_summary: {
        passed: hiddenPassedCount,
        total: hiddenTotalCount
      }
    });
  } catch (error) {
    console.error('[StudentController] Error submitting coding question:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to evaluate coding submission.'
    });
  } finally {
    if (connection) connection.release();
  }
}

/**
 * GET /api/student/exams/:examId/coding/:questionId/submission
 * Fetch latest submission status for a coding question
 */
async function getStudentCodingSubmission(req, res) {
  const studentId = req.user.id;
  const examId = Number(req.params.examId);
  const questionId = Number(req.params.questionId);

  let connection;
  try {
    connection = await pool.getConnection();

    const [rows] = await connection.query(
      `SELECT cs.id, cs.language, cs.source_code, cs.status, cs.score,
              cs.test_cases_passed, cs.test_cases_total, cs.execution_time_ms,
              cs.error_message, cs.submitted_at
       FROM coding_submissions cs
       JOIN exam_attempts att ON cs.attempt_id = att.id
       WHERE att.exam_id = ? AND att.student_id = ? AND cs.question_id = ?
       ORDER BY cs.id DESC
       LIMIT 1`,
      [examId, studentId, questionId]
    );

    if (rows.length === 0) {
      return res.status(200).json({ submission: null });
    }

    return res.status(200).json({ submission: rows[0] });
  } catch (error) {
    console.error('[StudentController] Error fetching coding submission:', error);
    return res.status(500).json({ error: 'InternalServerError', message: 'Failed to retrieve submission.' });
  } finally {
    if (connection) connection.release();
  }
}

module.exports = {
  getStudentDashboardSummary,
  getStudentExams,
  getStudentExamDetails,
  startStudentExam,
  saveStudentAnswer,
  submitStudentExam,
  getStudentExamResult,
  recordProctoringEvent,
  runStudentCodingSample,
  saveStudentCodingDraft,
  submitStudentCodingQuestion,
  getStudentCodingSubmission
};
