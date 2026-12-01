const jwt = require('jsonwebtoken');
const { pool } = require('../config/database');

// In-memory state per exam
// examId (number) => Map(studentId => { socketId, student, camActive, micActive, attemptId })
const examStudentSessions = new Map();
// examId (number) => Set(socketId)
const examProctors = new Map();

/**
 * Configure authenticated WebRTC signaling & real-time proctoring for Socket.IO
 */
function setupProctoringSocket(io) {
  // 1. Socket Authentication Middleware using existing JWT & database user status
  io.use(async (socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization;
      const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
      const token = socket.handshake.auth?.token || bearerToken;

      if (!token) {
        return next(new Error('Authentication error: Missing token.'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (!decoded || !decoded.id) {
        return next(new Error('Authentication error: Invalid token payload.'));
      }

      // Query database for active user record
      const [users] = await pool.query(
        'SELECT id, name, email, role, status FROM users WHERE id = ? LIMIT 1',
        [decoded.id]
      );

      if (users.length === 0) {
        return next(new Error('Authentication error: User not found.'));
      }

      const user = users[0];
      if (user.status !== 'active') {
        return next(new Error('Authentication error: Account is not active.'));
      }

      socket.user = user;
      return next();
    } catch (err) {
      console.warn('[Socket Auth] Connection rejected:', err.message);
      return next(new Error('Authentication error: Invalid or expired token.'));
    }
  });

  // 2. Connection Event Handlers
  io.on('connection', (socket) => {
    // Current joined room tracking on socket
    socket.currentExamId = null;

    // Join exam room with strict database authorization
    socket.on('join_exam', async (data, callback) => {
      const examId = Number(data?.exam_id);
      const camActive = Boolean(data?.cam_active ?? true);
      const micActive = Boolean(data?.mic_active ?? true);

      if (!examId || isNaN(examId)) {
        if (typeof callback === 'function') callback({ success: false, error: 'Invalid exam ID.' });
        return;
      }

      let connection;
      try {
        connection = await pool.getConnection();

        // STUDENT ROLE AUTHORIZATION
        if (socket.user.role === 'student') {
          // Verify student is assigned to this exam
          const [assignments] = await connection.query(
            'SELECT id FROM exam_assignments WHERE exam_id = ? AND student_id = ? LIMIT 1',
            [examId, socket.user.id]
          );

          if (assignments.length === 0) {
            if (typeof callback === 'function') {
              callback({ success: false, error: 'You are not assigned to this exam.' });
            }
            return;
          }

          // Verify active attempt exists
          const [attempts] = await connection.query(
            `SELECT id, status FROM exam_attempts 
             WHERE exam_id = ? AND student_id = ? AND status = 'in_progress' 
             LIMIT 1`,
            [examId, socket.user.id]
          );

          if (attempts.length === 0) {
            if (typeof callback === 'function') {
              callback({ success: false, error: 'No active in-progress attempt found.' });
            }
            return;
          }

          const attemptId = attempts[0].id;

          // Join Socket room for this exam
          const examRoom = `exam:${examId}`;
          socket.join(examRoom);
          socket.currentExamId = examId;

          // Save student session in memory
          if (!examStudentSessions.has(examId)) {
            examStudentSessions.set(examId, new Map());
          }
          const sessions = examStudentSessions.get(examId);
          sessions.set(socket.user.id, {
            socketId: socket.id,
            studentId: socket.user.id,
            name: socket.user.name,
            email: socket.user.email,
            camActive,
            micActive,
            attemptId,
            joinedAt: new Date().toISOString()
          });

          // Notify proctors in the room that this student is online and streaming
          socket.to(examRoom).emit('student_online', {
            student_id: socket.user.id,
            student_name: socket.user.name,
            student_email: socket.user.email,
            socket_id: socket.id,
            cam_active: camActive,
            mic_active: micActive,
            attempt_id: attemptId
          });

          if (typeof callback === 'function') {
            callback({ success: true, role: 'student', exam_id: examId, attempt_id: attemptId });
          }
          return;
        }

        // TEACHER ROLE AUTHORIZATION
        if (socket.user.role === 'teacher') {
          // Verify exam ownership
          const [exams] = await connection.query(
            'SELECT id, title, subject FROM exams WHERE id = ? AND teacher_id = ? LIMIT 1',
            [examId, socket.user.id]
          );

          if (exams.length === 0) {
            if (typeof callback === 'function') {
              callback({ success: false, error: 'You are not the designated instructor for this exam.' });
            }
            return;
          }

          const examRoom = `exam:${examId}`;
          socket.join(examRoom);
          socket.currentExamId = examId;

          if (!examProctors.has(examId)) {
            examProctors.set(examId, new Set());
          }
          examProctors.get(examId).add(socket.id);

          // Get all currently active student sessions in this exam
          const currentSessions = examStudentSessions.get(examId);
          const activeStudents = currentSessions ? Array.from(currentSessions.values()) : [];

          if (typeof callback === 'function') {
            callback({
              success: true,
              role: 'teacher',
              exam: exams[0],
              active_students: activeStudents
            });
          }
          return;
        }

        // ADMIN ROLE AUTHORIZATION
        if (socket.user.role === 'admin') {
          const [exams] = await connection.query(
            'SELECT id, title, subject FROM exams WHERE id = ? LIMIT 1',
            [examId]
          );

          if (exams.length === 0) {
            if (typeof callback === 'function') {
              callback({ success: false, error: 'Exam not found.' });
            }
            return;
          }

          const examRoom = `exam:${examId}`;
          socket.join(examRoom);
          socket.currentExamId = examId;

          if (!examProctors.has(examId)) {
            examProctors.set(examId, new Set());
          }
          examProctors.get(examId).add(socket.id);

          const currentSessions = examStudentSessions.get(examId);
          const activeStudents = currentSessions ? Array.from(currentSessions.values()) : [];

          if (typeof callback === 'function') {
            callback({
              success: true,
              role: 'admin',
              exam: exams[0],
              active_students: activeStudents
            });
          }
          return;
        }

        if (typeof callback === 'function') {
          callback({ success: false, error: 'Unauthorized role for proctoring.' });
        }
      } catch (err) {
        console.error('[Socket join_exam] Error:', err);
        if (typeof callback === 'function') {
          callback({ success: false, error: 'Internal server error while joining exam room.' });
        }
      } finally {
        if (connection) connection.release();
      }
    });

    // WebRTC Offer Relay: Sender sends SDP offer to target_socket_id
    socket.on('webrtc_offer', (data) => {
      const { target_socket_id, offer, exam_id } = data || {};
      if (!target_socket_id || !offer || !exam_id) return;

      // Security: Validate sender is authorized in this exam room
      if (socket.currentExamId !== Number(exam_id)) return;

      io.to(target_socket_id).emit('webrtc_offer', {
        sender_socket_id: socket.id,
        sender_user: {
          id: socket.user.id,
          name: socket.user.name,
          email: socket.user.email,
          role: socket.user.role
        },
        offer,
        exam_id
      });
    });

    // WebRTC Answer Relay: Target sends SDP answer back to sender
    socket.on('webrtc_answer', (data) => {
      const { target_socket_id, answer, exam_id } = data || {};
      if (!target_socket_id || !answer || !exam_id) return;

      if (socket.currentExamId !== Number(exam_id)) return;

      io.to(target_socket_id).emit('webrtc_answer', {
        sender_socket_id: socket.id,
        answer,
        exam_id
      });
    });

    // ICE Candidate Relay
    socket.on('ice_candidate', (data) => {
      const { target_socket_id, candidate, exam_id } = data || {};
      if (!target_socket_id || !candidate || !exam_id) return;

      if (socket.currentExamId !== Number(exam_id)) return;

      io.to(target_socket_id).emit('ice_candidate', {
        sender_socket_id: socket.id,
        candidate,
        exam_id
      });
    });

    // Student Media Status Change (Camera toggled on/off, mic muted/unmuted)
    socket.on('media_status_change', (data) => {
      const examId = socket.currentExamId;
      if (!examId || socket.user.role !== 'student') return;

      const camActive = Boolean(data?.cam_active);
      const micActive = Boolean(data?.mic_active);

      const sessions = examStudentSessions.get(examId);
      if (sessions && sessions.has(socket.user.id)) {
        const session = sessions.get(socket.user.id);
        session.camActive = camActive;
        session.micActive = micActive;
      }

      socket.to(`exam:${examId}`).emit('student_media_status', {
        student_id: socket.user.id,
        socket_id: socket.id,
        cam_active: camActive,
        mic_active: micActive
      });
    });

    // Student Submitted Exam
    socket.on('student_submitted', () => {
      const examId = socket.currentExamId;
      if (!examId || socket.user.role !== 'student') return;

      const sessions = examStudentSessions.get(examId);
      if (sessions) {
        sessions.delete(socket.user.id);
      }

      socket.to(`exam:${examId}`).emit('student_status_submitted', {
        student_id: socket.user.id,
        socket_id: socket.id
      });
    });

    // Disconnect & Cleanup
    socket.on('disconnect', () => {
      const examId = socket.currentExamId;
      if (!examId) return;

      const examRoom = `exam:${examId}`;

      if (socket.user.role === 'student') {
        const sessions = examStudentSessions.get(examId);
        if (sessions && sessions.has(socket.user.id)) {
          sessions.delete(socket.user.id);
          if (sessions.size === 0) examStudentSessions.delete(examId);
        }

        socket.to(examRoom).emit('student_offline', {
          student_id: socket.user.id,
          socket_id: socket.id
        });
      } else if (socket.user.role === 'teacher' || socket.user.role === 'admin') {
        const proctors = examProctors.get(examId);
        if (proctors) {
          proctors.delete(socket.id);
          if (proctors.size === 0) examProctors.delete(examId);
        }
      }
    });
  });
}

module.exports = {
  setupProctoringSocket,
  examStudentSessions,
  examProctors
};
