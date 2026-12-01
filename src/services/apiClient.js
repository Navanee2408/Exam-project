import axios from 'axios';

export const USE_MOCK_API = import.meta.env?.VITE_USE_MOCK_API !== 'false';
export const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL || 'http://localhost:5000/api';

/**
 * Shared Axios client prepared for Node.js + Express + MongoDB backend integration.
 */
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 12000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem('tce_exam_auth_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      sessionStorage.removeItem('tce_exam_auth_token');
    }
    return Promise.reject(error);
  }
);

export default apiClient;
