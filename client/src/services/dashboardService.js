import api from './api';

export const getAdminDashboardStats = async () => {
  const response = await api.get('/admin/dashboard/stats');
  return response.data;
};

export const getTeacherDashboardStats = async () => {
  const response = await api.get('/teacher/dashboard/stats');
  return response.data;
};

export const getStudentDashboardSummary = async () => {
  const response = await api.get('/student/dashboard/summary');
  return response.data;
};

export default {
  getAdminDashboardStats,
  getTeacherDashboardStats,
  getStudentDashboardSummary
};
