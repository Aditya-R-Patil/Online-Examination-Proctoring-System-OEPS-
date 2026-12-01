import api from './api';

export const getStudentDashboardSummary = async () => {
  const response = await api.get('/student/dashboard/summary');
  return response.data;
};

export const getStudentExams = async () => {
  const response = await api.get('/student/exams');
  return response.data;
};

export const getStudentExamDetails = async (examId) => {
  const response = await api.get(`/student/exams/${examId}`);
  return response.data;
};

export const startStudentExam = async (examId) => {
  const response = await api.post(`/student/exams/${examId}/start`);
  return response.data;
};

export const saveStudentAnswer = async (examId, answerData) => {
  const response = await api.post(`/student/exams/${examId}/answers`, answerData);
  return response.data;
};

export const submitStudentExam = async (examId, submissionData = {}) => {
  const response = await api.post(`/student/exams/${examId}/submit`, submissionData);
  return response.data;
};

export const getStudentExamResult = async (examId) => {
  const response = await api.get(`/student/exams/${examId}/result`);
  return response.data;
};

export const getStudentVerificationStatus = async () => {
  const response = await api.get('/student/verification/status');
  return response.data;
};

export const uploadCollegeId = async (formData) => {
  const response = await api.post('/student/verification/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
  return response.data;
};

export const recordProctoringEvent = async (examId, eventType, metadata = {}) => {
  try {
    const response = await api.post(`/student/exams/${examId}/proctoring/events`, {
      event_type: eventType,
      metadata
    });
    return response.data;
  } catch (err) {
    // Non-blocking telemetry failure
    console.warn('Telemetry recording notice:', err);
    return null;
  }
};

export const runCodingSample = async (examId, questionId, data) => {
  const response = await api.post(`/student/exams/${examId}/coding/${questionId}/run`, data);
  return response.data;
};

export const saveCodingDraft = async (examId, questionId, data) => {
  const response = await api.post(`/student/exams/${examId}/coding/${questionId}/draft`, data);
  return response.data;
};

export const submitCodingQuestion = async (examId, questionId, data) => {
  const response = await api.post(`/student/exams/${examId}/coding/${questionId}/submit`, data);
  return response.data;
};

export const getCodingSubmission = async (examId, questionId) => {
  const response = await api.get(`/student/exams/${examId}/coding/${questionId}/submission`);
  return response.data;
};
