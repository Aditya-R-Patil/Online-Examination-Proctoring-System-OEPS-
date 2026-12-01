const fs = require('fs');
const path = require('path');
const { pool } = require('../config/database');
const { validateFileBuffer } = require('../utils/fileSignature');
const {
  saveCollegeIdFile,
  deleteCollegeIdFile,
  getCollegeIdFilePath,
  collegeIdFileExists
} = require('../services/storageService');

/**
 * POST /api/student/verification/upload
 * Student uploads or re-uploads College ID document
 * Enforces magic-byte check, randomized UUID storage, and failure-safe replacement
 */
async function uploadCollegeId(req, res) {
  const studentId = req.user.id;
  const fileBuffer = req.file?.buffer;

  if (!fileBuffer) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'No file uploaded. Please upload a College ID file.'
    });
  }

  // 1. Inspect actual binary magic bytes
  const validation = await validateFileBuffer(fileBuffer);
  if (!validation.isValid) {
    return res.status(400).json({
      error: 'BadRequest',
      message: validation.error
    });
  }

  let connection;
  let newFilename = null;

  try {
    connection = await pool.getConnection();

    // Check existing verification status
    const [existingRows] = await connection.query(
      'SELECT id, id_card_filename, status FROM student_verifications WHERE student_id = ? LIMIT 1',
      [studentId]
    );

    const existingRecord = existingRows[0] || null;

    if (existingRecord && existingRecord.status === 'approved') {
      return res.status(400).json({
        error: 'BadRequest',
        message: 'Your verification has already been approved. Re-upload is not permitted.'
      });
    }

    // 2. Failure-safe Step A: Save new file to private disk first
    newFilename = await saveCollegeIdFile(fileBuffer, validation.ext);

    // 3. Failure-safe Step B: Update or insert database record
    if (existingRecord) {
      await connection.query(
        `UPDATE student_verifications 
         SET id_card_filename = ?, id_card_mime = ?, status = 'pending', rejection_reason = NULL, reviewed_by = NULL, reviewed_at = NULL 
         WHERE student_id = ?`,
        [newFilename, validation.mime, studentId]
      );

      // Failure-safe Step C: Delete old file only after DB update succeeds
      if (existingRecord.id_card_filename) {
        await deleteCollegeIdFile(existingRecord.id_card_filename);
      }
    } else {
      await connection.query(
        `INSERT INTO student_verifications (student_id, id_card_filename, id_card_mime, status) 
         VALUES (?, ?, ?, 'pending')`,
        [studentId, newFilename, validation.mime]
      );
    }

    return res.status(201).json({
      message: 'College ID uploaded successfully. Verification is pending review.',
      status: 'pending'
    });
  } catch (error) {
    // If anything failed after saving the new file, clean up the orphaned new file immediately
    if (newFilename) {
      await deleteCollegeIdFile(newFilename);
    }
    console.error('[VerificationController] Upload error occurred.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'An unexpected error occurred while processing the upload.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * GET /api/student/verification/status
 * Student queries their own verification status
 */
async function getStudentVerificationStatus(req, res) {
  const studentId = req.user.id;

  let connection;
  try {
    connection = await pool.getConnection();

    const [rows] = await connection.query(
      'SELECT status, rejection_reason, created_at, updated_at FROM student_verifications WHERE student_id = ? LIMIT 1',
      [studentId]
    );

    if (rows.length === 0) {
      return res.status(200).json({
        status: 'not_uploaded',
        rejection_reason: null,
        submitted_at: null
      });
    }

    const record = rows[0];
    return res.status(200).json({
      status: record.status,
      rejection_reason: record.rejection_reason,
      submitted_at: record.created_at,
      updated_at: record.updated_at
    });
  } catch (error) {
    console.error('[VerificationController] Status retrieval error.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve verification status.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * GET /api/admin/verifications
 * Admin lists student verifications with pagination and filters
 */
async function listVerifications(req, res) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
  const offset = (page - 1) * limit;

  const { status, name, email, date_from, date_to } = req.query;

  let connection;
  try {
    connection = await pool.getConnection();

    let whereConditions = [];
    let queryParams = [];

    if (status && ['pending', 'approved', 'rejected'].includes(status)) {
      whereConditions.push('v.status = ?');
      queryParams.push(status);
    }

    if (name && typeof name === 'string' && name.trim().length > 0) {
      whereConditions.push('u.name LIKE ?');
      queryParams.push(`%${name.trim()}%`);
    }

    if (email && typeof email === 'string' && email.trim().length > 0) {
      whereConditions.push('u.email LIKE ?');
      queryParams.push(`%${email.trim().toLowerCase()}%`);
    }

    if (date_from && !isNaN(Date.parse(date_from))) {
      let parsedFrom = new Date(date_from);
      if (typeof date_from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date_from.trim())) {
        const [year, month, day] = date_from.trim().split('-').map(Number);
        parsedFrom = new Date(year, month - 1, day, 0, 0, 0, 0);
      }
      whereConditions.push('v.created_at >= ?');
      queryParams.push(parsedFrom);
    }

    if (date_to && !isNaN(Date.parse(date_to))) {
      let parsedTo = new Date(date_to);
      if (typeof date_to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date_to.trim())) {
        const [year, month, day] = date_to.trim().split('-').map(Number);
        parsedTo = new Date(year, month - 1, day, 23, 59, 59, 999);
      } else if (parsedTo.getHours() === 0 && parsedTo.getMinutes() === 0 && parsedTo.getSeconds() === 0) {
        parsedTo.setHours(23, 59, 59, 999);
      }
      whereConditions.push('v.created_at <= ?');
      queryParams.push(parsedTo);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

    // Total count for pagination
    const countSql = `
      SELECT COUNT(*) AS total 
      FROM student_verifications v
      JOIN users u ON v.student_id = u.id
      ${whereClause}
    `;
    const [countResult] = await connection.query(countSql, queryParams);
    const total = Number(countResult[0]?.total || 0);

    // Paginated list
    const listSql = `
      SELECT 
        v.id,
        v.student_id,
        u.name AS student_name,
        u.email AS student_email,
        v.id_card_mime,
        v.status,
        v.rejection_reason,
        v.reviewed_by,
        v.reviewed_at,
        v.created_at,
        v.updated_at
      FROM student_verifications v
      JOIN users u ON v.student_id = u.id
      ${whereClause}
      ORDER BY v.created_at DESC
      LIMIT ? OFFSET ?
    `;

    const [rows] = await connection.query(listSql, [...queryParams, limit, offset]);

    return res.status(200).json({
      verifications: rows,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1
      }
    });
  } catch (error) {
    console.error('[VerificationController] Listing error.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve verification list.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * GET /api/admin/verifications/:studentId
 * Admin gets single student verification record details
 */
async function getVerificationDetails(req, res) {
  const studentId = parseInt(req.params.studentId, 10);
  if (!Number.isSafeInteger(studentId) || studentId <= 0) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Invalid student ID.'
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    const [rows] = await connection.query(
      `SELECT 
         v.id,
         v.student_id,
         u.name AS student_name,
         u.email AS student_email,
         v.id_card_mime,
         v.status,
         v.rejection_reason,
         v.reviewed_by,
         v.reviewed_at,
         v.created_at,
         v.updated_at
       FROM student_verifications v
       JOIN users u ON v.student_id = u.id
       WHERE v.student_id = ?
       LIMIT 1`,
      [studentId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        error: 'NotFound',
        message: 'Verification record not found for this student.'
      });
    }

    return res.status(200).json({
      verification: rows[0]
    });
  } catch (error) {
    console.error('[VerificationController] Detail retrieval error.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to retrieve verification details.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * GET /api/admin/verifications/:studentId/document
 * Securely streams the private document to an authenticated Administrator
 * Enforces nosniff, cache control, safe disposition, and never leaks disk paths
 */
async function streamDocument(req, res) {
  const studentId = parseInt(req.params.studentId, 10);
  if (!Number.isSafeInteger(studentId) || studentId <= 0) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Invalid student ID.'
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    const [rows] = await connection.query(
      'SELECT id_card_filename, id_card_mime FROM student_verifications WHERE student_id = ? LIMIT 1',
      [studentId]
    );

    if (rows.length === 0 || !rows[0].id_card_filename) {
      return res.status(404).json({
        error: 'NotFound',
        message: 'No document on file for this student.'
      });
    }

    const { id_card_filename, id_card_mime } = rows[0];
    const filePath = getCollegeIdFilePath(id_card_filename);

    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({
        error: 'NotFound',
        message: 'Document file could not be found on server.'
      });
    }

    const ext = id_card_filename.split('.').pop() || 'bin';

    // Strict security response headers
    res.setHeader('Content-Type', id_card_mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Content-Disposition', `inline; filename="student-id-document.${ext}"`);

    const readStream = fs.createReadStream(filePath);
    readStream.on('error', () => {
      if (!res.headersSent) {
        res.status(500).json({
          error: 'InternalServerError',
          message: 'Error streaming document.'
        });
      }
    });

    readStream.pipe(res);
  } catch (error) {
    console.error('[VerificationController] Streaming error.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to access document.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * PATCH /api/admin/verifications/:studentId/approve
 * Approves a pending verification record in a database transaction
 * Sets student_verifications.status='approved' and users.status='active'
 */
async function approveVerification(req, res) {
  const studentId = parseInt(req.params.studentId, 10);
  const adminId = req.user.id;

  if (!Number.isSafeInteger(studentId) || studentId <= 0) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Invalid student ID.'
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // 1. Lock and check verification record concurrency
    const [rows] = await connection.query(
      'SELECT id, status FROM student_verifications WHERE student_id = ? FOR UPDATE',
      [studentId]
    );

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        error: 'NotFound',
        message: 'Verification record not found.'
      });
    }

    if (rows[0].status !== 'pending') {
      await connection.rollback();
      return res.status(409).json({
        error: 'Conflict',
        message: `Only pending verifications can be approved. Current status: '${rows[0].status}'.`
      });
    }

    // 2. Update verification record
    await connection.query(
      `UPDATE student_verifications 
       SET status = 'approved', rejection_reason = NULL, reviewed_by = ?, reviewed_at = NOW() 
       WHERE student_id = ?`,
      [adminId, studentId]
    );

    // 3. Update user status to active
    await connection.query(
      'UPDATE users SET status = "active" WHERE id = ?',
      [studentId]
    );

    await connection.commit();

    return res.status(200).json({
      message: 'Student verification approved successfully. Student account is now active.',
      student_id: studentId,
      status: 'approved'
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('[VerificationController] Approval transaction error.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'An error occurred during verification approval.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * PATCH /api/admin/verifications/:studentId/reject
 * Rejects a pending verification record with a mandatory reason
 */
async function rejectVerification(req, res) {
  const studentId = parseInt(req.params.studentId, 10);
  const adminId = req.user.id;
  const { rejection_reason } = req.body || {};

  if (!Number.isSafeInteger(studentId) || studentId <= 0) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Invalid student ID.'
    });
  }

  // Mandatory rejection reason validation (reject empty or whitespace-only)
  if (
    !rejection_reason ||
    typeof rejection_reason !== 'string' ||
    rejection_reason.trim().length < 5 ||
    rejection_reason.trim().length > 500
  ) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'A rejection reason between 5 and 500 characters is required.'
    });
  }

  const trimmedReason = rejection_reason.trim();

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // 1. Lock and check verification record concurrency
    const [rows] = await connection.query(
      'SELECT id, status FROM student_verifications WHERE student_id = ? FOR UPDATE',
      [studentId]
    );

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        error: 'NotFound',
        message: 'Verification record not found.'
      });
    }

    if (rows[0].status !== 'pending') {
      await connection.rollback();
      return res.status(409).json({
        error: 'Conflict',
        message: `Only pending verifications can be rejected. Current status: '${rows[0].status}'.`
      });
    }

    // 2. Update verification record with rejection details
    await connection.query(
      `UPDATE student_verifications 
       SET status = 'rejected', rejection_reason = ?, reviewed_by = ?, reviewed_at = NOW() 
       WHERE student_id = ?`,
      [trimmedReason, adminId, studentId]
    );

    // Keep user status as pending
    await connection.query(
      'UPDATE users SET status = "pending" WHERE id = ?',
      [studentId]
    );

    await connection.commit();

    return res.status(200).json({
      message: 'Student verification rejected.',
      student_id: studentId,
      status: 'rejected',
      rejection_reason: trimmedReason
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('[VerificationController] Rejection transaction error.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'An error occurred during verification rejection.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * DELETE /api/admin/students/:studentId
 * Admin deletes a student account with explicit physical file cleanup
 */
async function deleteStudent(req, res) {
  const studentId = parseInt(req.params.studentId, 10);

  if (!Number.isSafeInteger(studentId) || studentId <= 0) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Invalid student ID.'
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // 1. Fetch file name before deletion
    const [verifRows] = await connection.query(
      'SELECT id_card_filename FROM student_verifications WHERE student_id = ?',
      [studentId]
    );

    const filename = verifRows[0]?.id_card_filename || null;

    // 2. Delete user record (foreign keys cascade)
    const [result] = await connection.query(
      'DELETE FROM users WHERE id = ? AND role = "student"',
      [studentId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        error: 'NotFound',
        message: 'Student account not found.'
      });
    }

    // 3. Explicit physical file cleanup
    if (filename) {
      await deleteCollegeIdFile(filename);
    }

    return res.status(200).json({
      message: 'Student account and private documents deleted successfully.'
    });
  } catch (error) {
    console.error('[VerificationController] Delete student error.');
    return res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to delete student account.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

module.exports = {
  uploadCollegeId,
  getStudentVerificationStatus,
  listVerifications,
  getVerificationDetails,
  streamDocument,
  approveVerification,
  rejectVerification,
  deleteStudent
};
