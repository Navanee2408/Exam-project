import apiClient from './apiClient.js';

export const studentService = {
  async getProfile() {
    const res = await apiClient.get('/student/profile');
    return res.data.user;
  },

  async updateRegisterNumber(registerNumber) {
    const res = await apiClient.put('/student/profile', {
      registerNumber: String(registerNumber || '').trim(),
    });
    return res.data;
  },

  async getExams() {
    const res = await apiClient.get('/student/exams');
    return res.data.exams || [];
  },

  async getResults() {
    const res = await apiClient.get('/student/results');
    return res.data.results || [];
  },

  async syncResult(resultPayload) {
    const res = await apiClient.post('/student/results/sync', resultPayload);
    return res.data;
  },
};
