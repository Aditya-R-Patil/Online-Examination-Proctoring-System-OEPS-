import api from './api';

/**
 * Admin Service: Student Verification & Account Operations
 * All calls are authenticated and require role 'admin'.
 */

/**
 * Fetch paginated list of student verifications with optional filters
 * @param {Object} params - { page, limit, status, name, email, date_from, date_to }
 * @returns {Promise<{ verifications: Array, pagination: Object }>}
 */
export const getVerifications = async (params = {}) => {
  const response = await api.get('/admin/verifications', { params });
  return response.data;
};

/**
 * Fetch detailed verification record for a specific student
 * @param {number|string} studentId - The student's user ID (student_id)
 * @returns {Promise<{ verification: Object }>}
 */
export const getVerificationDetails = async (studentId) => {
  const response = await api.get(`/admin/verifications/${studentId}`);
  return response.data;
};

/**
 * Fetch secure document blob for authenticated inline viewing
 * @param {number|string} studentId - The student's user ID (student_id)
 * @param {AbortSignal} [signal] - Optional AbortSignal for canceling in-flight downloads
 * @returns {Promise<Blob>}
 */
export const fetchStudentDocumentBlob = async (studentId, signal) => {
  const response = await api.get(`/admin/verifications/${studentId}/document`, {
    responseType: 'blob',
    signal
  });
  return response.data;
};

/**
 * Approve a pending student verification
 * Sets student_verifications.status='approved' and users.status='active'
 * @param {number|string} studentId - The student's user ID (student_id)
 * @returns {Promise<{ message: string, student_id: number, status: string }>}
 */
export const approveVerification = async (studentId) => {
  const response = await api.patch(`/admin/verifications/${studentId}/approve`);
  return response.data;
};

/**
 * Reject a pending student verification with a mandatory reason (5-500 chars)
 * @param {number|string} studentId - The student's user ID (student_id)
 * @param {string} rejectionReason - Explanation for rejection
 * @returns {Promise<{ message: string, student_id: number, status: string, rejection_reason: string }>}
 */
export const rejectVerification = async (studentId, rejectionReason) => {
  const response = await api.patch(`/admin/verifications/${studentId}/reject`, {
    rejection_reason: rejectionReason
  });
  return response.data;
};

/**
 * Permanently delete a student account and physically purge their stored documents
 * @param {number|string} studentId - The student's user ID (student_id)
 * @returns {Promise<{ message: string }>}
 */
export const deleteStudent = async (studentId) => {
  const response = await api.delete(`/admin/students/${studentId}`);
  return response.data;
};

// ==========================================
// Faculty (Teacher) Management API Services
// ==========================================

/**
 * Fetch teachers with optional search, status filtering, and pagination
 * @param {Object} params - { page, limit, search, status }
 * @returns {Promise<{ teachers: Array, pagination?: Object }>}
 */
export const getTeachers = async (params = {}) => {
  const response = await api.get('/admin/teachers', { params });
  return response.data;
};

/**
 * Fetch detailed teacher profile and aggregated statistics
 * @param {number|string} teacherId - The teacher's user ID
 * @returns {Promise<{ teacher: Object }>}
 */
export const getTeacherDetails = async (teacherId) => {
  const response = await api.get(`/admin/teachers/${teacherId}`);
  return response.data;
};

/**
 * Create a new verified faculty (Teacher) account
 * @param {Object} teacherData - { name, email, password }
 * @returns {Promise<{ message: string, teacher: Object }>}
 */
export const createTeacher = async (teacherData) => {
  const response = await api.post('/admin/teachers', teacherData);
  return response.data;
};

/**
 * Update teacher account status (activate or suspend)
 * @param {number|string} teacherId - The teacher's user ID
 * @param {'active'|'suspended'} status - The target account status
 * @returns {Promise<{ message: string, teacher: Object }>}
 */
export const updateTeacherStatus = async (teacherId, status) => {
  const response = await api.patch(`/admin/teachers/${teacherId}/status`, { status });
  return response.data;
};

/**
 * Fetch all institutional exams for admin overview
 * @returns {Promise<{ exams: Array }>}
 */
export const getAdminExams = async () => {
  const response = await api.get('/admin/exams');
  return response.data;
};

/**
 * Fetch institutional proctoring logs for an exam
 * @param {number|string} examId
 * @returns {Promise<{ exam: Object, logs: Array }>}
 */
export const getAdminExamProctoringLogs = async (examId) => {
  const response = await api.get(`/admin/exams/${examId}/proctoring/logs`);
  return response.data;
};

export const deleteTeacher = async (teacherId) => {
  const response = await api.delete(`/admin/teachers/${teacherId}`);
  return response.data;
};

export const deleteAdminExam = async (examId) => {
  const response = await api.delete(`/admin/exams/${examId}`);
  return response.data;
};

export default {
  getVerifications,
  getVerificationDetails,
  fetchStudentDocumentBlob,
  approveVerification,
  rejectVerification,
  deleteStudent,
  getTeachers,
  getTeacherDetails,
  createTeacher,
  updateTeacherStatus,
  deleteTeacher,
  getAdminExams,
  deleteAdminExam,
  getAdminExamProctoringLogs
};
