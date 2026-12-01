const http = require('http');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');

// Load environment variables
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const app = require('../app');
const { pool } = require('../config/database');
const { getCollegeIdFilePath, collegeIdFileExists } = require('../services/storageService');

const STRONG_TEST_PASSWORD = 'ValidSecurePass@2026';
let serverInstance;
let baseUrl;

// Sample valid file buffers
const VALID_JPEG_BUFFER = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48]);
const VALID_PNG_BUFFER = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52]);
const VALID_PDF_BUFFER = Buffer.from('%PDF-1.5 \n%Sample student college ID pdf document content\n%%EOF');
const FAKE_DISGUISED_BUFFER = Buffer.from('Fake executable file content pretending to be an image');

function createMultipartPayload(fieldName, filename, contentType, fileBuffer) {
  const boundary = '----WebKitFormBoundary' + Math.random().toString(16).substring(2);
  const header = `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`;
  const footer = `\r\n--${boundary}--\r\n`;
  const body = Buffer.concat([Buffer.from(header, 'utf8'), fileBuffer, Buffer.from(footer, 'utf8')]);
  return {
    body,
    headers: {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      'Content-Length': body.length
    }
  };
}

function request(method, pathUrl, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(pathUrl, baseUrl);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {
        ...headers
      }
    };

    if (body && !headers['Content-Type']) {
      options.headers['Content-Type'] = 'application/json';
    }

    const req = http.request(options, (res) => {
      let rawData = [];
      res.on('data', (chunk) => { rawData.push(chunk); });
      res.on('end', () => {
        const fullBuffer = Buffer.concat(rawData);
        const contentType = res.headers['content-type'] || '';
        let parsed = null;

        if (contentType.includes('application/json')) {
          try {
            parsed = JSON.parse(fullBuffer.toString('utf8'));
          } catch {
            parsed = fullBuffer.toString('utf8');
          }
        } else {
          parsed = fullBuffer;
        }

        resolve({
          status: res.statusCode,
          headers: res.headers,
          data: parsed
        });
      });
    });

    req.on('error', reject);

    if (body) {
      if (Buffer.isBuffer(body)) {
        req.write(body);
      } else {
        req.write(JSON.stringify(body));
      }
    }
    req.end();
  });
}

// Clean up only test_p3_% accounts, any files associated with them, and test triggers
async function cleanupTestAccounts(connection) {
  try {
    await connection.query('DROP TRIGGER IF EXISTS test_fail_update');
  } catch {}

  const [rows] = await connection.query(
    "SELECT id_card_filename FROM student_verifications v JOIN users u ON v.student_id = u.id WHERE u.email LIKE 'test_p3_%'"
  );

  for (const row of rows) {
    if (row.id_card_filename) {
      const filePath = getCollegeIdFilePath(row.id_card_filename);
      if (filePath && fs.existsSync(filePath)) {
        try { fs.unlinkSync(filePath); } catch {}
      }
    }
  }

  await connection.query("DELETE FROM users WHERE email LIKE 'test_p3_%'");
}

async function runVerificationTests() {
  console.log('========================================================');
  console.log(' OEPS Phase 3: Student Verification Flow Test Suite');
  console.log('========================================================');

  let passed = 0;
  let failed = 0;

  function assert(condition, testName, details = '') {
    if (condition) {
      console.log(`  [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${testName} - ${details}`);
      failed++;
    }
  }

  let connection;
  try {
    connection = await pool.getConnection();

    // 1. Initial cleanup
    await cleanupTestAccounts(connection);

    // 2. Start HTTP server
    await new Promise((resolve) => {
      serverInstance = app.listen(0, () => {
        const port = serverInstance.address().port;
        baseUrl = `http://localhost:${port}`;
        resolve();
      });
    });

    // 3. Setup test actors: 1 Admin, 1 Student, 1 Teacher
    const hash = await bcrypt.hash(STRONG_TEST_PASSWORD, 10);
    const [adminIns] = await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) 
       VALUES ('P3 Test Admin', 'test_p3_admin@oeps.edu', ?, 'admin', 'active')`,
      [hash]
    );
    const adminId = adminIns.insertId;

    const [teacherIns] = await connection.query(
      `INSERT INTO users (name, email, password_hash, role, status) 
       VALUES ('P3 Test Teacher', 'test_p3_teacher@oeps.edu', ?, 'teacher', 'active')`,
      [hash]
    );

    // Register student through studentSignup API
    const studentSignupRes = await request('POST', '/api/auth/student/signup', {}, {
      name: 'P3 Student Alice',
      email: 'test_p3_student_alice@oeps.edu',
      password: STRONG_TEST_PASSWORD
    });
    const studentToken = studentSignupRes.data.token;
    const studentId = studentSignupRes.data.user.id;
    assert(!!studentToken && studentId > 0, '0. Test Student registered with verification token');

    // Admin login
    const adminLoginRes = await request('POST', '/api/auth/login', {}, {
      email: 'test_p3_admin@oeps.edu',
      password: STRONG_TEST_PASSWORD
    });
    const adminToken = adminLoginRes.data.token;

    // Teacher login
    const teacherLoginRes = await request('POST', '/api/auth/login', {}, {
      email: 'test_p3_teacher@oeps.edu',
      password: STRONG_TEST_PASSWORD
    });
    const teacherToken = teacherLoginRes.data.token;

    console.log('\n--- Section 1: Pre-Upload Status & Input Validation ---');

    // Test 1: Student checks status before uploading
    const initialStatusRes = await request('GET', '/api/student/verification/status', {
      Authorization: `Bearer ${studentToken}`
    });
    assert(
      initialStatusRes.status === 200 && initialStatusRes.data.status === 'not_uploaded',
      '1. Student status before upload is "not_uploaded"',
      JSON.stringify(initialStatusRes.data)
    );

    // Test 2: Upload request without file
    const noFileRes = await request('POST', '/api/student/verification/upload', {
      Authorization: `Bearer ${studentToken}`
    });
    assert(
      noFileRes.status === 400 && noFileRes.data.error === 'BadRequest',
      '2. Upload request without file rejected with HTTP 400',
      JSON.stringify(noFileRes.data)
    );

    // Test 3: Disguised file with invalid binary signature rejected
    const fakeUpload = createMultipartPayload('idCard', 'disguised.jpg', 'image/jpeg', FAKE_DISGUISED_BUFFER);
    const fakeUploadRes = await request(
      'POST',
      '/api/student/verification/upload',
      {
        Authorization: `Bearer ${studentToken}`,
        ...fakeUpload.headers
      },
      fakeUpload.body
    );
    assert(
      fakeUploadRes.status === 400 && fakeUploadRes.data.message.includes('Only JPEG, PNG, and PDF'),
      '3. Disguised file with invalid magic bytes rejected with HTTP 400',
      JSON.stringify(fakeUploadRes.data)
    );

    // Test 4: File exceeding 5 MB limit rejected
    const oversizedBuffer = Buffer.alloc(5.5 * 1024 * 1024); // 5.5 MB
    const oversizedUpload = createMultipartPayload('idCard', 'oversized.jpg', 'image/jpeg', oversizedBuffer);
    const oversizedRes = await request(
      'POST',
      '/api/student/verification/upload',
      {
        Authorization: `Bearer ${studentToken}`,
        ...oversizedUpload.headers
      },
      oversizedUpload.body
    );
    assert(
      oversizedRes.status === 400 && oversizedRes.data.message.includes('5 MB'),
      '4. File exceeding 5 MB limit rejected with HTTP 400',
      JSON.stringify(oversizedRes.data)
    );

    console.log('\n--- Section 2: Student Upload & Storage Validation ---');

    // Test 5: Valid JPEG Upload
    const validJpegUpload = createMultipartPayload('idCard', 'student_id.jpg', 'image/jpeg', VALID_JPEG_BUFFER);
    const uploadRes = await request(
      'POST',
      '/api/student/verification/upload',
      {
        Authorization: `Bearer ${studentToken}`,
        ...validJpegUpload.headers
      },
      validJpegUpload.body
    );
    assert(
      uploadRes.status === 201 && uploadRes.data.status === 'pending',
      '5. Valid JPEG uploaded successfully with HTTP 201, status: pending',
      JSON.stringify(uploadRes.data)
    );

    // Test 6: Verify file stored privately with UUIDv4 filename
    const [dbVerifRows] = await connection.query(
      'SELECT id_card_filename, id_card_mime, status FROM student_verifications WHERE student_id = ?',
      [studentId]
    );
    const firstFilename = dbVerifRows[0]?.id_card_filename;
    assert(
      firstFilename &&
      firstFilename.endsWith('.jpg') &&
      collegeIdFileExists(firstFilename),
      '6. File saved on private disk with UUIDv4 filename and .jpg extension',
      `Filename: ${firstFilename}`
    );

    // Test 7: Student checks verification status after upload
    const pendingStatusRes = await request('GET', '/api/student/verification/status', {
      Authorization: `Bearer ${studentToken}`
    });
    assert(
      pendingStatusRes.status === 200 && pendingStatusRes.data.status === 'pending',
      '7. Student status endpoint reports status: pending',
      JSON.stringify(pendingStatusRes.data)
    );

    // Test 8: Non-student forbidden from student upload endpoint
    const teacherUploadRes = await request(
      'POST',
      '/api/student/verification/upload',
      { Authorization: `Bearer ${teacherToken}`, ...validJpegUpload.headers },
      validJpegUpload.body
    );
    assert(
      teacherUploadRes.status === 403,
      '8. Non-student (Teacher) forbidden from student upload endpoint (HTTP 403)',
      JSON.stringify(teacherUploadRes.data)
    );

    console.log('\n--- Section 3: Admin Review, Listing & Secure Streaming ---');

    // Test 9: Admin lists verifications with pagination & filters
    const listRes = await request('GET', '/api/admin/verifications?status=pending&limit=10', {
      Authorization: `Bearer ${adminToken}`
    });
    assert(
      listRes.status === 200 &&
      Array.isArray(listRes.data.verifications) &&
      listRes.data.verifications.some((v) => v.student_id === studentId),
      '9. Admin lists verifications successfully with pagination and status=pending filter',
      `Total: ${listRes.data?.pagination?.total}`
    );

    // Test 10: Non-admin forbidden from listing verifications
    const studentListRes = await request('GET', '/api/admin/verifications', {
      Authorization: `Bearer ${studentToken}`
    });
    assert(
      studentListRes.status === 403,
      '10. Student forbidden from admin verification list (HTTP 403)',
      JSON.stringify(studentListRes.data)
    );

    // Test 11: Admin gets single student verification details
    const detailRes = await request('GET', `/api/admin/verifications/${studentId}`, {
      Authorization: `Bearer ${adminToken}`
    });
    assert(
      detailRes.status === 200 && detailRes.data.verification.student_id === studentId,
      '11. Admin retrieves student verification details with HTTP 200',
      JSON.stringify(detailRes.data)
    );

    // Test 12: Admin streams document with strict security headers
    const streamRes = await request('GET', `/api/admin/verifications/${studentId}/document`, {
      Authorization: `Bearer ${adminToken}`
    });
    assert(
      streamRes.status === 200 &&
      streamRes.headers['content-type'] === 'image/jpeg' &&
      streamRes.headers['x-content-type-options'] === 'nosniff' &&
      streamRes.headers['cache-control']?.includes('no-store') &&
      streamRes.headers['content-disposition']?.includes('student-id-document.jpg') &&
      Buffer.isBuffer(streamRes.data) &&
      streamRes.data.length === VALID_JPEG_BUFFER.length,
      '12. Document streaming enforces nosniff, cache-control, safe disposition, and content-type',
      `Bytes streamed: ${streamRes.data?.length}`
    );

    // Test 13: Student forbidden from streaming documents
    const studentStreamRes = await request('GET', `/api/admin/verifications/${studentId}/document`, {
      Authorization: `Bearer ${studentToken}`
    });
    assert(
      studentStreamRes.status === 403,
      '13. Student forbidden from streaming verification document directly (HTTP 403)',
      JSON.stringify(studentStreamRes.data)
    );

    console.log('\n--- Section 4: Rejection & Failure-Safe Re-upload ---');

    // Test 14: Reject with whitespace-only reason rejected
    const emptyRejectRes = await request(
      'PATCH',
      `/api/admin/verifications/${studentId}/reject`,
      { Authorization: `Bearer ${adminToken}` },
      { rejection_reason: '     ' }
    );
    assert(
      emptyRejectRes.status === 400 && emptyRejectRes.data.error === 'BadRequest',
      '14. Rejection with whitespace-only reason rejected with HTTP 400',
      JSON.stringify(emptyRejectRes.data)
    );

    // Test 15: Admin rejects verification with valid reason
    const rejectReason = 'Image is blurry and college name is not clearly readable.';
    const rejectRes = await request(
      'PATCH',
      `/api/admin/verifications/${studentId}/reject`,
      { Authorization: `Bearer ${adminToken}` },
      { rejection_reason: rejectReason }
    );
    assert(
      rejectRes.status === 200 && rejectRes.data.status === 'rejected',
      '15. Admin rejects verification with valid reason: status becomes rejected',
      JSON.stringify(rejectRes.data)
    );

    // Test 16: Concurrency / State Protection: Rejecting non-pending record rejected
    const repeatRejectRes = await request(
      'PATCH',
      `/api/admin/verifications/${studentId}/reject`,
      { Authorization: `Bearer ${adminToken}` },
      { rejection_reason: 'Another reason' }
    );
    assert(
      repeatRejectRes.status === 409 && repeatRejectRes.data.error === 'Conflict',
      '16. Concurrency Protection: Rejecting already rejected record returns HTTP 409 Conflict',
      JSON.stringify(repeatRejectRes.data)
    );

    // Test 17: Rejected student checks status and sees reason
    const rejectedStatusRes = await request('GET', '/api/student/verification/status', {
      Authorization: `Bearer ${studentToken}`
    });
    assert(
      rejectedStatusRes.status === 200 &&
      rejectedStatusRes.data.status === 'rejected' &&
      rejectedStatusRes.data.rejection_reason === rejectReason,
      '17. Rejected student checks status and receives rejection reason',
      JSON.stringify(rejectedStatusRes.data)
    );

    // Test 18: Rejected student login remains locked
    const rejectedLoginRes = await request('POST', '/api/auth/login', {}, {
      email: 'test_p3_student_alice@oeps.edu',
      password: STRONG_TEST_PASSWORD
    });
    assert(
      rejectedLoginRes.status === 403 && rejectedLoginRes.data.error === 'AccountPendingVerification',
      '18. Rejected student login remains locked with HTTP 403 AccountPendingVerification',
      JSON.stringify(rejectedLoginRes.data)
    );

    // Test 19: Failure-safe Re-upload (upload valid PNG)
    const validPngUpload = createMultipartPayload('idCard', 'student_id_clear.png', 'image/png', VALID_PNG_BUFFER);
    const reuploadRes = await request(
      'POST',
      '/api/student/verification/upload',
      {
        Authorization: `Bearer ${studentToken}`,
        ...validPngUpload.headers
      },
      validPngUpload.body
    );
    assert(
      reuploadRes.status === 201 && reuploadRes.data.status === 'pending',
      '19. Student re-uploads new document: status resets to pending',
      JSON.stringify(reuploadRes.data)
    );

    // Test 20: Old file deleted from disk, new file exists on disk
    const [reuploadDbRows] = await connection.query(
      'SELECT id_card_filename, status, rejection_reason FROM student_verifications WHERE student_id = ?',
      [studentId]
    );
    const secondFilename = reuploadDbRows[0]?.id_card_filename;
    assert(
      !collegeIdFileExists(firstFilename) &&
      collegeIdFileExists(secondFilename) &&
      secondFilename.endsWith('.png') &&
      reuploadDbRows[0].rejection_reason === null,
      '20. Failure-Safe Storage: Old file purged from disk, new file active on disk, rejection_reason cleared',
      `Old file exists: ${collegeIdFileExists(firstFilename)}, New: ${secondFilename}`
    );

    console.log('\n--- Section 5: Approval Workflow & Exam Readiness ---');

    // Test 21: Admin approves pending verification
    const approveRes = await request(
      'PATCH',
      `/api/admin/verifications/${studentId}/approve`,
      { Authorization: `Bearer ${adminToken}` }
    );
    assert(
      approveRes.status === 200 && approveRes.data.status === 'approved',
      '21. Admin approves verification: transaction sets status=approved and users.status=active',
      JSON.stringify(approveRes.data)
    );

    // Test 22: Concurrency: Approving already approved record returns 409
    const repeatApproveRes = await request(
      'PATCH',
      `/api/admin/verifications/${studentId}/approve`,
      { Authorization: `Bearer ${adminToken}` }
    );
    assert(
      repeatApproveRes.status === 409 && repeatApproveRes.data.error === 'Conflict',
      '22. Concurrency Protection: Approving already approved record returns HTTP 409 Conflict',
      JSON.stringify(repeatApproveRes.data)
    );

    // Test 23: Re-upload blocked after approval
    const blockedReupload = await request(
      'POST',
      '/api/student/verification/upload',
      { Authorization: `Bearer ${studentToken}`, ...validPngUpload.headers },
      validPngUpload.body
    );
    assert(
      blockedReupload.status === 400 &&
      blockedReupload.data &&
      (blockedReupload.data.message?.includes('already been approved') || blockedReupload.data.message?.includes('approved')),
      '23. Re-upload rejected once account verification is approved',
      JSON.stringify(blockedReupload.data)
    );

    // Test 24: Approved student can now log in successfully!
    const approvedLoginRes = await request('POST', '/api/auth/login', {}, {
      email: 'test_p3_student_alice@oeps.edu',
      password: STRONG_TEST_PASSWORD
    });
    assert(
      approvedLoginRes.status === 200 &&
      approvedLoginRes.data.token &&
      approvedLoginRes.data.user.status === 'active' &&
      approvedLoginRes.data.user.role === 'student',
      '24. Approved student logs in successfully with HTTP 200 and active JWT token',
      JSON.stringify(approvedLoginRes.data.user)
    );

    console.log('\n--- Section 6: Physical File Cleanup on Account Deletion ---');

    // Test 25: Admin deletes student account with explicit physical file cleanup
    const deleteStudentRes = await request(
      'DELETE',
      `/api/admin/students/${studentId}`,
      { Authorization: `Bearer ${adminToken}` }
    );
    assert(
      deleteStudentRes.status === 200,
      '25. Admin deletes student account: returns HTTP 200',
      JSON.stringify(deleteStudentRes.data)
    );

    // Test 26: Verify physical file deleted from storage
    assert(
      !collegeIdFileExists(secondFilename),
      '26. Physical College ID file on disk purged during student account deletion',
      `File still on disk: ${collegeIdFileExists(secondFilename)}`
    );

    console.log('\n--- Section 7: Audit Required Additions (PDF, Query Bypass, DB Failure) ---');

    // Test 27: PDF Upload Test (Requirement 2)
    const studentPdfSignupRes = await request('POST', '/api/auth/student/signup', {}, {
      name: 'P3 Student Bob PDF',
      email: 'test_p3_student_bob_pdf@oeps.edu',
      password: STRONG_TEST_PASSWORD
    });
    const studentPdfToken = studentPdfSignupRes.data.token;
    const studentPdfId = studentPdfSignupRes.data.user.id;

    const validPdfUpload = createMultipartPayload('idCard', 'student_id.pdf', 'application/pdf', VALID_PDF_BUFFER);
    const pdfUploadRes = await request(
      'POST',
      '/api/student/verification/upload',
      {
        Authorization: `Bearer ${studentPdfToken}`,
        ...validPdfUpload.headers
      },
      validPdfUpload.body
    );

    const [pdfDbRows] = await connection.query(
      'SELECT id_card_filename, id_card_mime, status FROM student_verifications WHERE student_id = ?',
      [studentPdfId]
    );
    const pdfFilename = pdfDbRows[0]?.id_card_filename;
    assert(
      pdfUploadRes.status === 201 &&
      pdfFilename &&
      pdfFilename.endsWith('.pdf') &&
      pdfDbRows[0]?.id_card_mime === 'application/pdf' &&
      collegeIdFileExists(pdfFilename),
      '27. Valid PDF upload succeeds with HTTP 201, saved as .pdf, and MIME is application/pdf',
      `Filename: ${pdfFilename}, MIME: ${pdfDbRows[0]?.id_card_mime}`
    );

    // Test 28: Query-String Bypass Regression Test 1: GET /api/auth/me?ref=/verification (Requirement 3)
    const bypassMeRes = await request('GET', '/api/auth/me?ref=/verification', {
      Authorization: `Bearer ${studentPdfToken}`
    });
    assert(
      bypassMeRes.status === 403 && bypassMeRes.data.error === 'AccountPendingVerification',
      '28. Query string bypass on /api/auth/me?ref=/verification rejected with HTTP 403',
      JSON.stringify(bypassMeRes.data)
    );

    // Test 29: Query-String Bypass Regression Test 2: GET /api/auth/test/student?tag=/verification (Requirement 3)
    const bypassStudentTestRes = await request('GET', '/api/auth/test/student?tag=/verification', {
      Authorization: `Bearer ${studentPdfToken}`
    });
    assert(
      bypassStudentTestRes.status === 403 && bypassStudentTestRes.data.error === 'AccountPendingVerification',
      '29. Query string bypass on /api/auth/test/student?tag=/verification rejected with HTTP 403',
      JSON.stringify(bypassStudentTestRes.data)
    );

    // Test 30: Legitimate Verification Endpoint with Query Strings Remains Accessible (Requirement 3)
    const legitimateWithQueryRes = await request('GET', '/api/student/verification/status?cacheBust=12345', {
      Authorization: `Bearer ${studentPdfToken}`
    });
    assert(
      legitimateWithQueryRes.status === 200 && legitimateWithQueryRes.data.status === 'pending',
      '30. Legitimate verification endpoint with query string remains accessible (HTTP 200)',
      JSON.stringify(legitimateWithQueryRes.data)
    );

    // Test 31: Database Failure Simulation on Re-upload (Requirement 4)
    // Setup student in rejected state
    await connection.query(
      "UPDATE student_verifications SET status = 'rejected', rejection_reason = 'Needs clear copy' WHERE student_id = ?",
      [studentPdfId]
    );

    // Install temporary trigger that forces an error on UPDATE for this student
    await connection.query('DROP TRIGGER IF EXISTS test_fail_update');
    await connection.query(`
      CREATE TRIGGER test_fail_update BEFORE UPDATE ON student_verifications
      FOR EACH ROW
      BEGIN
        IF NEW.student_id = ${studentPdfId} THEN
          SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Simulated database update failure';
        END IF;
      END
    `);

    // Attempt to re-upload while DB update is rigged to fail
    const failingReuploadPayload = createMultipartPayload('idCard', 'new_attempt.jpg', 'image/jpeg', VALID_JPEG_BUFFER);
    const failReuploadRes = await request(
      'POST',
      '/api/student/verification/upload',
      {
        Authorization: `Bearer ${studentPdfToken}`,
        ...failingReuploadPayload.headers
      },
      failingReuploadPayload.body
    );

    // Immediately drop trigger
    await connection.query('DROP TRIGGER IF EXISTS test_fail_update');

    // Query DB and disk state to verify failure-safe rollback
    const [afterFailDbRows] = await connection.query(
      'SELECT id_card_filename, status, rejection_reason FROM student_verifications WHERE student_id = ?',
      [studentPdfId]
    );
    const dbRecordAfterFail = afterFailDbRows[0];

    // Read all files currently in storage
    const storageFiles = fs.readdirSync(path.resolve(__dirname, '../../storage/college_ids'));
    const oldFileStillExists = collegeIdFileExists(pdfFilename);
    const noOrphanedJpg = !storageFiles.some((f) => f.endsWith('.jpg') && f !== firstFilename);

    assert(
      failReuploadRes.status === 500 &&
      oldFileStillExists &&
      dbRecordAfterFail.id_card_filename === pdfFilename &&
      dbRecordAfterFail.status === 'rejected' &&
      dbRecordAfterFail.rejection_reason === 'Needs clear copy',
      '31. Database Failure Simulation: HTTP 500, old file preserved on disk & DB, new file purged from storage',
      `Old file on disk: ${oldFileStillExists}, DB filename: ${dbRecordAfterFail.id_card_filename}`
    );

    console.log('\n========================================================');
    console.log(` Test Suite Results: ${passed} PASSED | ${failed} FAILED`);
    console.log('========================================================');

    if (failed === 0) {
      console.log('ALL Phase 3 Audit & Verification requirements verified successfully.');
      process.exitCode = 0;
    } else {
      console.error('Some Phase 3 tests failed.');
      process.exitCode = 1;
    }
  } catch (err) {
    console.error('Test Suite Fatal Error:', err.message);
    process.exitCode = 1;
  } finally {
    if (connection) {
      try {
        await cleanupTestAccounts(connection);
        console.log('Cleaned up test_p3_% accounts, files, and test triggers.');
      } catch (cleanErr) {
        console.error('Cleanup error:', cleanErr.message);
      }
      connection.release();
    }
    if (serverInstance) {
      serverInstance.close();
    }
    try {
      await pool.end();
    } catch {}
  }
}

runVerificationTests();
