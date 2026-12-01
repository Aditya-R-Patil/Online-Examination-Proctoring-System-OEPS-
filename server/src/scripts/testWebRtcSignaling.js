/**
 * OEPS Phase 5: WebRTC Live Video/Audio Proctoring & Signaling Test Suite
 * Tests Socket.IO JWT authentication, room isolation, student assignment verification,
 * teacher exam ownership verification, admin global access, WebRTC offer/answer/candidate relays,
 * media status telemetry, and disconnection cleanup.
 */

const http = require('http');
const path = require('path');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const { io: ClientIO } = require('../../../client/node_modules/socket.io-client');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const { pool } = require('../config/database');
const app = require('../app');
const { setupProctoringSocket } = require('../socket/proctoringSocket');

const STRONG_TEST_PASSWORD = 'TestPassword@1234';

let server;
let ioServer;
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

function connectClient(token) {
  return new Promise((resolve, reject) => {
    const socket = ClientIO(baseUrl, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
      timeout: 3000
    });

    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => resolve({ error: err.message, socket }));
  });
}

async function runTests() {
  console.log('\n===============================================================');
  console.log('   OEPS PHASE 5: WEBRTC LIVE PROCTORING & SIGNALING TEST SUITE');
  console.log('===============================================================\n');

  let connection;
  const openSockets = [];

  try {
    connection = await pool.getConnection();

    const testHash = await bcrypt.hash(STRONG_TEST_PASSWORD, 10);
    const suffix = Date.now();

    // 1. Create Teacher A (Exam Owner)
    const [t1Res] = await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'teacher', 'active')`,
      ['Teacher Alpha', `webrtc_t1_${suffix}@oeps.edu`, testHash]
    );
    const teacher1Id = t1Res.insertId;

    // 2. Create Teacher B (Unrelated Teacher)
    const [t2Res] = await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'teacher', 'active')`,
      ['Teacher Beta', `webrtc_t2_${suffix}@oeps.edu`, testHash]
    );
    const teacher2Id = t2Res.insertId;

    // 3. Create Student 1 (Assigned)
    const [s1Res] = await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'student', 'active')`,
      ['Candidate One', `webrtc_s1_${suffix}@oeps.edu`, testHash]
    );
    const student1Id = s1Res.insertId;

    // 4. Create Student 2 (Unassigned)
    const [s2Res] = await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'student', 'active')`,
      ['Candidate Two', `webrtc_s2_${suffix}@oeps.edu`, testHash]
    );
    const student2Id = s2Res.insertId;

    // 5. Create Admin
    const [aRes] = await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'admin', 'active')`,
      ['Admin Supervisor', `webrtc_adm_${suffix}@oeps.edu`, testHash]
    );
    const adminId = aRes.insertId;

    // 6. Create Exam for Teacher 1
    const [examRes] = await connection.query(
      `INSERT INTO exams (teacher_id, title, subject, duration_minutes, total_marks, passing_marks, status, start_time, end_time, allowed_languages)
       VALUES (?, 'WebRTC Exam', 'Networking', 60, 100, 40, 'active', NOW() - INTERVAL 1 MINUTE, NOW() + INTERVAL 2 HOUR, '["python"]')`,
      [teacher1Id]
    );
    const examId = examRes.insertId;

    // Assign Student 1 only
    await connection.query(
      `INSERT INTO exam_assignments (exam_id, student_id) VALUES (?, ?)`,
      [examId, student1Id]
    );

    // Create in-progress attempt for Student 1
    const [attRes] = await connection.query(
      `INSERT INTO exam_attempts (exam_id, student_id, started_at, status) VALUES (?, ?, NOW(), 'in_progress')`,
      [examId, student1Id]
    );
    const attempt1Id = attRes.insertId;

    // Generate JWT tokens
    const jwtSecret = process.env.JWT_SECRET;
    const tokenT1 = jwt.sign({ id: teacher1Id, role: 'teacher' }, jwtSecret, { expiresIn: '1h' });
    const tokenT2 = jwt.sign({ id: teacher2Id, role: 'teacher' }, jwtSecret, { expiresIn: '1h' });
    const tokenS1 = jwt.sign({ id: student1Id, role: 'student' }, jwtSecret, { expiresIn: '1h' });
    const tokenS2 = jwt.sign({ id: student2Id, role: 'student' }, jwtSecret, { expiresIn: '1h' });
    const tokenAdmin = jwt.sign({ id: adminId, role: 'admin' }, jwtSecret, { expiresIn: '1h' });

    // Start ephemeral HTTP + Socket.IO server
    server = http.createServer(app);
    ioServer = new Server(server, {
      cors: { origin: '*', methods: ['GET', 'POST'] }
    });
    setupProctoringSocket(ioServer);

    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });

    // --- TEST 1: Reject unauthenticated or invalid token ---
    const invalidClient = await connectClient('invalid_corrupted_token');
    assert(
      invalidClient.error && invalidClient.error.includes('Authentication error'),
      '1. Socket Auth: Rejected connection with invalid JWT token'
    );
    if (invalidClient.socket) invalidClient.socket.close();

    // --- TEST 2: Student 1 connects successfully ---
    const socketS1 = await connectClient(tokenS1);
    openSockets.push(socketS1);
    assert(socketS1.connected, '2. Socket Auth: Authenticated Student 1 connected with valid JWT');

    // --- TEST 3: Student 2 (Unassigned) attempts to join exam room ---
    const socketS2 = await connectClient(tokenS2);
    openSockets.push(socketS2);
    const joinS2Res = await new Promise((resolve) => {
      socketS2.emit('join_exam', { exam_id: examId }, resolve);
    });
    assert(
      joinS2Res && joinS2Res.success === false && joinS2Res.error.includes('not assigned'),
      '3. Room Isolation: Unassigned Student 2 rejected from exam room'
    );

    // --- TEST 4: Teacher 2 (Unrelated) attempts to join Teacher 1's exam ---
    const socketT2 = await connectClient(tokenT2);
    openSockets.push(socketT2);
    const joinT2Res = await new Promise((resolve) => {
      socketT2.emit('join_exam', { exam_id: examId }, resolve);
    });
    assert(
      joinT2Res && joinT2Res.success === false && joinT2Res.error.includes('not the designated instructor'),
      '4. Ownership Isolation: Unauthorized Teacher 2 rejected from Teacher 1 exam'
    );

    // --- TEST 5: Teacher 1 (Owner) joins exam room as Proctor ---
    const socketT1 = await connectClient(tokenT1);
    openSockets.push(socketT1);
    const joinT1Res = await new Promise((resolve) => {
      socketT1.emit('join_exam', { exam_id: examId }, resolve);
    });
    assert(
      joinT1Res && joinT1Res.success === true && joinT1Res.role === 'teacher',
      '5. Proctor Access: Exam Owner Teacher 1 successfully enters exam monitoring room'
    );

    // --- TEST 6: Student 1 joins exam room ---
    // Teacher 1 should receive 'student_online' event
    const studentOnlinePromise = new Promise((resolve) => {
      socketT1.once('student_online', resolve);
    });

    const joinS1Res = await new Promise((resolve) => {
      socketS1.emit('join_exam', { exam_id: examId, cam_active: true, mic_active: true }, resolve);
    });

    assert(
      joinS1Res && joinS1Res.success === true && joinS1Res.role === 'student',
      '6. Candidate Access: Assigned Student 1 successfully joins live session'
    );

    const onlineEvent = await studentOnlinePromise;
    assert(
      onlineEvent && onlineEvent.student_id === student1Id && onlineEvent.cam_active === true,
      '7. Signaling Notification: Teacher 1 received real-time student_online notification'
    );

    // --- TEST 7: Admin joins exam room as Supervisor ---
    const socketAdmin = await connectClient(tokenAdmin);
    openSockets.push(socketAdmin);
    const joinAdminRes = await new Promise((resolve) => {
      socketAdmin.emit('join_exam', { exam_id: examId }, resolve);
    });
    assert(
      joinAdminRes && joinAdminRes.success === true && joinAdminRes.role === 'admin' && joinAdminRes.active_students.length >= 1,
      '8. Admin Access: Administrator enters exam room and receives active candidates list'
    );

    // --- TEST 8: WebRTC Offer Relay from Student 1 to Teacher 1 ---
    const offerPromise = new Promise((resolve) => {
      socketT1.once('webrtc_offer', resolve);
    });

    const dummyOffer = { type: 'offer', sdp: 'v=0\r\no=dummy 12345 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n' };
    socketS1.emit('webrtc_offer', {
      target_socket_id: socketT1.id,
      offer: dummyOffer,
      exam_id: examId
    });

    const receivedOffer = await offerPromise;
    assert(
      receivedOffer &&
      receivedOffer.sender_socket_id === socketS1.id &&
      receivedOffer.offer.sdp === dummyOffer.sdp,
      '9. WebRTC Signaling: SDP Offer relayed from Candidate to Proctor'
    );

    // --- TEST 9: WebRTC Answer Relay from Teacher 1 to Student 1 ---
    const answerPromise = new Promise((resolve) => {
      socketS1.once('webrtc_answer', resolve);
    });

    const dummyAnswer = { type: 'answer', sdp: 'v=0\r\no=dummy 67890 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n' };
    socketT1.emit('webrtc_answer', {
      target_socket_id: socketS1.id,
      answer: dummyAnswer,
      exam_id: examId
    });

    const receivedAnswer = await answerPromise;
    assert(
      receivedAnswer &&
      receivedAnswer.sender_socket_id === socketT1.id &&
      receivedAnswer.answer.sdp === dummyAnswer.sdp,
      '10. WebRTC Signaling: SDP Answer relayed from Proctor to Candidate'
    );

    // --- TEST 10: ICE Candidate Relay ---
    const icePromise = new Promise((resolve) => {
      socketT1.once('ice_candidate', resolve);
    });

    const dummyCandidate = { candidate: 'candidate:1 1 UDP 2122260223 127.0.0.1 50000 typ host', sdpMid: '0', sdpMLineIndex: 0 };
    socketS1.emit('ice_candidate', {
      target_socket_id: socketT1.id,
      candidate: dummyCandidate,
      exam_id: examId
    });

    const receivedIce = await icePromise;
    assert(
      receivedIce &&
      receivedIce.sender_socket_id === socketS1.id &&
      receivedIce.candidate.candidate === dummyCandidate.candidate,
      '11. WebRTC Signaling: ICE candidate relayed between peers'
    );

    // --- TEST 11: Media Status Telemetry Broadcast ---
    const mediaStatusPromise = new Promise((resolve) => {
      socketT1.once('student_media_status', resolve);
    });

    socketS1.emit('media_status_change', { cam_active: false, mic_active: true });
    const mediaStatus = await mediaStatusPromise;
    assert(
      mediaStatus &&
      mediaStatus.student_id === student1Id &&
      mediaStatus.cam_active === false &&
      mediaStatus.mic_active === true,
      '12. Media Telemetry: Camera toggle broadcast to Proctor'
    );

    // --- TEST 12: Student Exam Submission Broadcast ---
    const submittedPromise = new Promise((resolve) => {
      socketT1.once('student_status_submitted', resolve);
    });

    socketS1.emit('student_submitted');
    const submittedEvent = await submittedPromise;
    assert(
      submittedEvent && submittedEvent.student_id === student1Id,
      '13. Lifecycle Notification: Candidate submission broadcast to Proctor'
    );

    // --- TEST 13: Disconnect & Peer Cleanup Notification ---
    const offlinePromise = new Promise((resolve) => {
      socketT1.once('student_offline', resolve);
    });

    socketS1.disconnect();
    const offlineEvent = await offlinePromise;
    assert(
      offlineEvent && offlineEvent.student_id === student1Id,
      '14. Resource Management: Candidate disconnection cleaned up and broadcast to Proctor'
    );

    // Clean up test records
    await connection.query(`DELETE FROM users WHERE id IN (?, ?, ?, ?, ?)`, [teacher1Id, teacher2Id, student1Id, student2Id, adminId]);

  } catch (err) {
    console.error('Test execution error:', err);
    failed++;
  } finally {
    for (const s of openSockets) {
      if (s.connected) s.disconnect();
    }
    if (connection) connection.release();
    if (ioServer) ioServer.close();
    if (server) server.close();
  }

  console.log('\n---------------------------------------------------------------');
  console.log(`WEBRTC SIGNALING RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('---------------------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
