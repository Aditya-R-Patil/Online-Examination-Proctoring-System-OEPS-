import api from './api';

export const getTeacherExams = async () => {
  const response = await api.get('/teacher/exams');
  return response.data;
};

export const createTeacherExam = async (examData) => {
  const response = await api.post('/teacher/exams', examData);
  return response.data;
};

export const getExamDetails = async (examId) => {
  const response = await api.get(`/teacher/exams/${examId}`);
  return response.data;
};

export const addExamQuestion = async (examId, questionData) => {
  const response = await api.post(`/teacher/exams/${examId}/questions`, questionData);
  return response.data;
};

export const addCodingQuestion = async (examId, questionData) => {
  const response = await api.post(`/teacher/exams/${examId}/coding-questions`, questionData);
  return response.data;
};

export const updateCodingQuestion = async (examId, questionId, questionData) => {
  const response = await api.put(`/teacher/exams/${examId}/coding-questions/${questionId}`, questionData);
  return response.data;
};

export const deleteCodingQuestion = async (examId, questionId) => {
  const response = await api.delete(`/teacher/exams/${examId}/coding-questions/${questionId}`);
  return response.data;
};

export const getExamCodingSubmissions = async (examId) => {
  const response = await api.get(`/teacher/exams/${examId}/coding-submissions`);
  return response.data;
};

export const getActiveStudents = async () => {
  const response = await api.get('/teacher/students');
  return response.data;
};

export const assignStudentsToExam = async (examId, studentIds) => {
  const response = await api.post(`/teacher/exams/${examId}/assign`, {
    student_ids: studentIds
  });
  return response.data;
};

export const updateTeacherExamStatus = async (examId, status) => {
  const response = await api.patch(`/teacher/exams/${examId}/status`, { status });
  return response.data;
};

export const getTeacherDashboardStats = async () => {
  const response = await api.get('/teacher/dashboard/stats');
  return response.data;
};

export const deleteTeacherExam = async (examId) => {
  const response = await api.delete(`/teacher/exams/${examId}`);
  return response.data;
};

export const updateExamSchedule = async (examId, scheduleData) => {
  const response = await api.put(`/teacher/exams/${examId}/schedule`, scheduleData);
  return response.data;
};

export const getTeacherQuestions = async (params = {}) => {
  const response = await api.get('/teacher/questions', { params });
  return response.data;
};

export const getTeacherSubmissions = async (params = {}) => {
  const response = await api.get('/teacher/submissions', { params });
  return response.data;
};

export const getSubmissionDetails = async (attemptId) => {
  const response = await api.get(`/teacher/submissions/${attemptId}`);
  return response.data;
};

export const getExamProctoringLogs = async (examId) => {
  const response = await api.get(`/teacher/exams/${examId}/proctoring/logs`);
  return response.data;
};
