import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json'
  }
});

// Request Interceptor: Attach JWT Bearer token if present
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('oeps_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Strict separation between 401 and 403
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // 401 Unauthorized: token expired or invalid -> purge storage & synchronize AuthContext
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('oeps_token');
      localStorage.removeItem('oeps_user');
      window.dispatchEvent(new CustomEvent('oeps:unauthorized'));
    }
    // Note: HTTP 403 Forbidden is NOT purged.
    // AccountPendingVerification carries a verification token that must be preserved.
    return Promise.reject(error);
  }
);

export default api;
