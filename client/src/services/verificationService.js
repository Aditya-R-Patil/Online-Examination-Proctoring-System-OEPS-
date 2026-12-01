import api from './api';

/**
 * Uploads a College ID document (JPEG, PNG, or PDF, max 5 MB)
 * Passes field name 'idCard' as strictly required by backend uploadMiddleware
 */
export const uploadCollegeId = async (file, onUploadProgress) => {
  const formData = new FormData();
  formData.append('idCard', file);

  const response = await api.post('/student/verification/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data'
    },
    onUploadProgress
  });

  return response.data;
};

/**
 * Retrieves the current verification review status
 */
export const getVerificationStatus = async () => {
  const response = await api.get('/student/verification/status');
  return response.data;
};

export default {
  uploadCollegeId,
  getVerificationStatus
};
