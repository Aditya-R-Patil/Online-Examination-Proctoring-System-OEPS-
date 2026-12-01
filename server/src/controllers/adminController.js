const bcrypt = require('bcryptjs');
const { pool } = require('../config/database');
const { validatePassword, validateEmail, validateName } = require('../utils/validators');

/**
 * POST /api/admin/teachers
 * Admin creates a new Teacher account
 * Enforces strong password policy, forces role='teacher' and status='active', returns 409 on duplicate
 */
async function createTeacher(req, res) {
  const { name, email, password } = req.body || {};

  // 1. Validate name
  if (!validateName(name)) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Name must be a valid string between 2 and 100 characters.'
    });
  }

  // 2. Validate email
  if (!validateEmail(email)) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'A valid email address is required.'
    });
  }

  // 3. Validate password complexity
  const passwordCheck = validatePassword(password);
  if (!passwordCheck.isValid) {
    return res.status(400).json({
      error: 'BadRequest',
      message: passwordCheck.message
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const trimmedName = name.trim();

  let connection;
  try {
    connection = await pool.getConnection();

    // 4. Check for duplicate email
    const [existing] = await connection.query(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        error: 'Conflict',
        message: 'An account with this email address already exists.'
      });
    }

    // 5. Hash password with bcrypt (12 salt rounds)
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // 6. Insert new teacher - strictly force role='teacher' and status='active'
    const [result] = await connection.query(
      'INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, "teacher", "active")',
      [trimmedName, normalizedEmail, passwordHash]
    );

    return res.status(201).json({
      message: 'Teacher account created successfully.',
      teacher: {
        id: result.insertId,
        name: trimmedName,
        email: normalizedEmail,
        role: 'teacher',
        status: 'active'
      }
    });
  } catch (error) {
    console.error('[AdminController] Teacher creation error occurred.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'An unexpected error occurred while creating teacher account.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * GET /api/admin/teachers
 * Admin retrieves Teacher accounts with optional pagination, search, and status filtering
 */
async function getTeachers(req, res) {
  const { page, limit, search, status } = req.query;

  let connection;
  try {
    connection = await pool.getConnection();

    let whereConditions = ['role = "teacher"'];
    let queryParams = [];

    if (status && ['active', 'suspended', 'deleted'].includes(status)) {
      whereConditions.push('status = ?');
      queryParams.push(status);
    } else if (!status) {
      whereConditions.push('status != "deleted"');
    }

    if (search && typeof search === 'string' && search.trim().length > 0) {
      whereConditions.push('(name LIKE ? OR email LIKE ?)');
      const term = `%${search.trim()}%`;
      queryParams.push(term, term);
    }

    const whereClause = `WHERE ${whereConditions.join(' AND ')}`;

    // If page or limit is provided, apply pagination
    if (page || limit) {
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
      const offset = (pageNum - 1) * limitNum;

      const [countResult] = await connection.query(
        `SELECT COUNT(*) AS total FROM users ${whereClause}`,
        queryParams
      );
      const total = Number(countResult[0]?.total || 0);

      const [rows] = await connection.query(
        `SELECT id, name, email, role, status, created_at, updated_at 
         FROM users 
         ${whereClause} 
         ORDER BY id DESC 
         LIMIT ? OFFSET ?`,
        [...queryParams, limitNum, offset]
      );

      return res.status(200).json({
        teachers: rows,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(total / limitNum) || 1
        }
      });
    }

    // Default: if no pagination params, return all matching teachers (backward compatible with testAccountCreation.js)
    const [rows] = await connection.query(
      `SELECT id, name, email, role, status, created_at, updated_at FROM users ${whereClause} ORDER BY id DESC`,
      queryParams
    );

    return res.status(200).json({
      teachers: rows,
      pagination: {
        total: rows.length,
        page: 1,
        limit: rows.length,
        totalPages: 1
      }
    });
  } catch (error) {
    console.error('[AdminController] Error retrieving teacher accounts.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'An unexpected error occurred while fetching teacher accounts.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * GET /api/admin/teachers/:teacherId
 * Admin retrieves single Teacher details and aggregated stats
 */
async function getTeacherDetails(req, res) {
  const teacherId = parseInt(req.params.teacherId, 10);
  if (!Number.isSafeInteger(teacherId) || teacherId <= 0) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Invalid teacher ID.'
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    const [rows] = await connection.query(
      `SELECT 
         u.id, 
         u.name, 
         u.email, 
         u.role, 
         u.status, 
         u.created_at, 
         u.updated_at,
         (SELECT COUNT(*) FROM exams WHERE teacher_id = u.id AND status NOT IN ('deleted', 'archived')) AS total_exams,
         (SELECT COUNT(DISTINCT ea.student_id) FROM exam_attempts ea JOIN exams e ON ea.exam_id = e.id WHERE e.teacher_id = u.id) AS total_students
       FROM users u
       WHERE u.id = ? AND u.role = 'teacher'
       LIMIT 1`,
      [teacherId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        error: 'NotFound',
        message: 'Teacher account not found.'
      });
    }

    const row = rows[0];
    return res.status(200).json({
      teacher: {
        id: row.id,
        name: row.name,
        email: row.email,
        role: row.role,
        status: row.status,
        created_at: row.created_at,
        updated_at: row.updated_at,
        total_exams: Number(row.total_exams) || 0,
        total_students: Number(row.total_students) || 0
      }
    });
  } catch (error) {
    console.error('[AdminController] Error retrieving teacher details.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve teacher details.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * PATCH /api/admin/teachers/:teacherId/status
 * Admin activates or suspends a Teacher account
 */
async function updateTeacherStatus(req, res) {
  const teacherId = parseInt(req.params.teacherId, 10);
  const { status } = req.body || {};

  if (!Number.isSafeInteger(teacherId) || teacherId <= 0) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Invalid teacher ID.'
    });
  }

  if (!status || !['active', 'suspended'].includes(status)) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Status must be either "active" or "suspended".'
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // Check teacher exists
    const [existing] = await connection.query(
      'SELECT id, name, email, role, status FROM users WHERE id = ? AND role = "teacher" LIMIT 1',
      [teacherId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        error: 'NotFound',
        message: 'Teacher account not found.'
      });
    }

    // Update status
    await connection.query(
      'UPDATE users SET status = ? WHERE id = ? AND role = "teacher"',
      [status, teacherId]
    );

    return res.status(200).json({
      message: `Teacher account status updated to '${status}'.`,
      teacher: {
        id: teacherId,
        name: existing[0].name,
        email: existing[0].email,
        role: 'teacher',
        status
      }
    });
  } catch (error) {
    console.error('[AdminController] Error updating teacher status.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to update teacher status.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * GET /api/admin/dashboard/stats
 * Admin retrieves platform-wide metrics and recent activity
 */
async function getAdminDashboardStats(req, res) {
  let connection;
  try {
    connection = await pool.getConnection();

    // 1. Single round-trip scalar metrics query (strictly filters active, non-deleted, non-test accounts)
    const [metricRows] = await connection.query(`
      SELECT
        (SELECT COUNT(*) FROM users 
         WHERE role = 'student' 
           AND status = 'active' 
           AND email NOT LIKE 'mvp_%' 
           AND email NOT LIKE 'test_%' 
           AND email NOT LIKE 'adv_%'
           AND email NOT LIKE 'p8_%') AS total_students,
        (SELECT COUNT(*) FROM users 
         WHERE role = 'teacher' 
           AND status = 'active' 
           AND email NOT LIKE 'mvp_%' 
           AND email NOT LIKE 'test_%' 
           AND email NOT LIKE 'adv_%'
           AND email NOT LIKE 'p8_%') AS total_teachers,
        (SELECT COUNT(*) FROM exams WHERE status != 'deleted') AS total_exams,
        (SELECT COUNT(DISTINCT ea.id) FROM exam_attempts ea 
         JOIN exams e ON ea.exam_id = e.id 
         JOIN users u ON ea.student_id = u.id 
         WHERE ea.status IN ('submitted', 'evaluated') 
           AND u.email NOT LIKE 'mvp_%' 
           AND u.email NOT LIKE 'test_%' 
           AND u.email NOT LIKE 'adv_%'
           AND u.email NOT LIKE 'p8_%') AS total_submissions,
        (SELECT COUNT(*) FROM student_verifications sv 
         JOIN users u ON sv.student_id = u.id 
         WHERE sv.status = 'pending' 
           AND u.email NOT LIKE 'mvp_%' 
           AND u.email NOT LIKE 'test_%' 
           AND u.email NOT LIKE 'adv_%'
           AND u.email NOT LIKE 'p8_%') AS pending_verifications,
        (SELECT ROUND(COALESCE((SUM(CASE WHEN er.passed = 1 THEN 1 ELSE 0 END) / NULLIF(COUNT(DISTINCT er.id), 0)) * 100, 0), 2) 
         FROM exam_results er 
         JOIN users u ON er.student_id = u.id 
         WHERE u.email NOT LIKE 'mvp_%' 
           AND u.email NOT LIKE 'test_%' 
           AND u.email NOT LIKE 'adv_%'
           AND u.email NOT LIKE 'p8_%') AS pass_percentage
    `);

    // 2. Recent 5 registrations (never expose password_hash; excludes test accounts and deleted users)
    const [recentRegistrations] = await connection.query(`
      SELECT id, name, email, role, status, created_at
      FROM users
      WHERE status != 'deleted' 
        AND email NOT LIKE 'mvp_%' 
        AND email NOT LIKE 'test_%' 
        AND email NOT LIKE 'adv_%'
        AND email NOT LIKE 'p8_%'
      ORDER BY created_at DESC
      LIMIT 5
    `);

    // 3. Recent 5 verifications (excludes test accounts)
    const [recentVerifications] = await connection.query(`
      SELECT sv.id, sv.student_id, u.name AS student_name, u.email AS student_email, sv.status, sv.updated_at
      FROM student_verifications sv
      JOIN users u ON sv.student_id = u.id
      WHERE u.email NOT LIKE 'mvp_%' 
        AND u.email NOT LIKE 'test_%' 
        AND u.email NOT LIKE 'adv_%'
        AND u.email NOT LIKE 'p8_%'
      ORDER BY sv.updated_at DESC
      LIMIT 5
    `);

    // 4. Recent 5 submissions (excludes test accounts)
    const [recentSubmissions] = await connection.query(`
      SELECT ea.id, e.title AS exam_title, u.name AS student_name, ea.status, ea.submitted_at
      FROM exam_attempts ea
      JOIN exams e ON ea.exam_id = e.id
      JOIN users u ON ea.student_id = u.id
      WHERE ea.status IN ('submitted', 'evaluated')
        AND u.email NOT LIKE 'mvp_%' 
        AND u.email NOT LIKE 'test_%' 
        AND u.email NOT LIKE 'adv_%'
        AND u.email NOT LIKE 'p8_%'
      ORDER BY ea.submitted_at DESC
      LIMIT 5
    `);

    const metrics = metricRows[0] || {};

    return res.status(200).json({
      metrics: {
        total_students: Number(metrics.total_students) || 0,
        total_teachers: Number(metrics.total_teachers) || 0,
        total_exams: Number(metrics.total_exams) || 0,
        total_submissions: Number(metrics.total_submissions) || 0,
        pass_percentage: Number(metrics.pass_percentage) || 0,
        pending_verifications: Number(metrics.pending_verifications) || 0
      },
      recent_activity: {
        registrations: recentRegistrations || [],
        verifications: recentVerifications || [],
        submissions: recentSubmissions || []
      }
    });
  } catch (error) {
    console.error('[AdminController] Error fetching dashboard statistics.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve dashboard statistics.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * GET /api/admin/exams
 * Institutional exam overview for administrators
 */
async function getAdminExams(req, res) {
  const includeArchived = req.query.include_archived === 'true' || req.query.status === 'archived';
  const statusFilter = includeArchived
    ? (req.query.status === 'archived' ? "WHERE e.status = 'archived'" : "WHERE e.status NOT IN ('deleted')")
    : "WHERE e.status NOT IN ('deleted', 'archived')";

  let connection;
  try {
    connection = await pool.getConnection();
    const [rows] = await connection.query(`
      SELECT 
        e.id,
        e.title,
        e.subject,
        e.start_time,
        e.end_time,
        e.duration_minutes,
        e.total_marks,
        e.passing_marks,
        e.status,
        e.created_at,
        u.name AS teacher_name,
        u.email AS teacher_email,
        (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) AS question_count,
        (SELECT COUNT(*) FROM exam_assignments ea WHERE ea.exam_id = e.id) AS assigned_students_count,
        (SELECT COUNT(*) FROM exam_attempts att WHERE att.exam_id = e.id) AS attempt_count
      FROM exams e
      JOIN users u ON e.teacher_id = u.id
      ${statusFilter}
      ORDER BY e.created_at DESC
    `);
    return res.status(200).json({ exams: rows });
  } catch (error) {
    console.error('[AdminController] Error fetching institutional exams:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve institutional exams.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * GET /api/admin/exams/:examId/proctoring/logs
 * Institutional supervision of proctoring events
 */
async function getAdminExamProctoringLogs(req, res) {
  const examId = parseInt(req.params.examId, 10);

  if (!Number.isSafeInteger(examId) || examId <= 0) {
    return res.status(400).json({ error: 'BadRequest', message: 'Invalid exam ID.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    const [exams] = await connection.query(
      `SELECT e.id, e.title, e.subject, u.name AS teacher_name 
       FROM exams e 
       JOIN users u ON e.teacher_id = u.id 
       WHERE e.id = ? 
       LIMIT 1`,
      [examId]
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
    console.error('[AdminController] Error fetching proctoring logs:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve proctoring logs.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * DELETE /api/admin/teachers/:teacherId
 * Admin deletes a Teacher account.
 * Safeguards historical academic records:
 * - If teacher has created exams or evaluated records, performs a safe soft deactivation
 *   (status='deleted', deleted_at=NOW()) so foreign keys and student historical attempts are preserved.
 * - If no linked academic records exist, performs a permanent hard delete.
 */
async function deleteTeacher(req, res) {
  const teacherId = parseInt(req.params.teacherId, 10);

  if (!Number.isSafeInteger(teacherId) || teacherId <= 0) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Invalid teacher ID.'
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // Verify teacher exists
    const [existing] = await connection.query(
      'SELECT id, name, email, role, status FROM users WHERE id = ? AND role = "teacher" LIMIT 1',
      [teacherId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        error: 'NotFound',
        message: 'Teacher account not found.'
      });
    }

    const teacher = existing[0];

    // Check for linked exams
    const [examCountRows] = await connection.query(
      'SELECT COUNT(*) AS total_exams FROM exams WHERE teacher_id = ?',
      [teacherId]
    );
    const totalExams = examCountRows[0].total_exams || 0;

    // Check for linked verifications reviewed by this teacher
    const [verifCountRows] = await connection.query(
      'SELECT COUNT(*) AS total_verifs FROM student_verifications WHERE reviewed_by = ?',
      [teacherId]
    );
    const totalVerifs = verifCountRows[0].total_verifs || 0;

    if (totalExams === 0 && totalVerifs === 0) {
      // Hard delete: No historical academic records linked
      await connection.query('DELETE FROM users WHERE id = ? AND role = "teacher"', [teacherId]);

      return res.status(200).json({
        message: `Teacher account '${teacher.name}' permanently deleted. No linked academic records existed.`,
        mode: 'hard_delete',
        teacher_id: teacherId
      });
    }

    // Soft deactivation: Historical academic records exist
    await connection.query(
      'UPDATE users SET status = "deleted", deleted_at = NOW(), updated_at = NOW() WHERE id = ? AND role = "teacher"',
      [teacherId]
    );

    // Cancel / archive any unstarted exams (draft or scheduled) so students cannot start them
    await connection.query(
      `UPDATE exams 
       SET status = 'archived', updated_at = NOW() 
       WHERE teacher_id = ? AND status IN ('draft', 'scheduled')`,
      [teacherId]
    );

    return res.status(200).json({
      message: `Teacher account '${teacher.name}' safely deactivated. ${totalExams} historical exam(s) and student records have been preserved.`,
      mode: 'soft_delete',
      teacher_id: teacherId,
      historical_exams_preserved: totalExams
    });
  } catch (error) {
    console.error('[AdminController] Error deleting teacher:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to delete teacher account.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * DELETE /api/admin/exams/:examId
 * Admin deletes an examination.
 * Safeguards historical student attempts and results:
 * - If student attempts or submissions exist, safely archives the exam (status='archived', deleted_at=NOW())
 *   so academic history is preserved and the exam is removed from student portals.
 * - If no attempts exist, permanently deletes the exam.
 */
async function deleteAdminExam(req, res) {
  const examId = parseInt(req.params.examId, 10);

  if (!Number.isSafeInteger(examId) || examId <= 0) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Invalid exam ID.'
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    const [existing] = await connection.query(
      'SELECT id, title, status FROM exams WHERE id = ? LIMIT 1',
      [examId]
    );

    if (existing.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Exam not found.' });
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
      // Hard delete: No student has attempted this exam
      // Clean up child tables to avoid orphan records
      await connection.query('DELETE FROM questions WHERE exam_id = ?', [examId]);
      await connection.query('DELETE FROM exam_assignments WHERE exam_id = ?', [examId]);
      await connection.query('DELETE FROM exams WHERE id = ?', [examId]);
      return res.status(200).json({
        message: `Exam '${exam.title}' deleted permanently.`,
        mode: 'hard_delete',
        exam_id: examId,
        status: 'deleted'
      });
    }

    // Soft delete / archive: Protect student academic history
    await connection.query(
      'UPDATE exams SET status = "archived", deleted_at = NOW(), updated_at = NOW() WHERE id = ?',
      [examId]
    );

    return res.status(200).json({
      message: `Exam '${exam.title}' safely archived. ${totalAttempts} student attempt(s) and results have been preserved.`,
      mode: 'archived',
      exam_id: examId,
      status: 'archived',
      historical_attempts_preserved: totalAttempts
    });
  } catch (error) {
    console.error('[AdminController] Error deleting exam:', error);
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to delete exam.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

module.exports = {
  createTeacher,
  getTeachers,
  getTeacherDetails,
  updateTeacherStatus,
  deleteTeacher,
  getAdminDashboardStats,
  getAdminExams,
  deleteAdminExam,
  getAdminExamProctoringLogs
};
