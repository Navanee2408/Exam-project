import apiClient from './apiClient.js';

export const adminService = {
  // Admin Profile
  async getProfile() {
    const res = await apiClient.get('/admin/profile');
    return res.data.profile;
  },

  async updateProfile({ name, avatarUrl }) {
    const res = await apiClient.put('/admin/profile', { name, avatarUrl });
    return res.data;
  },

  async changePassword({ currentPassword, newPassword }) {
    const res = await apiClient.put('/admin/profile/password', {
      currentPassword,
      newPassword,
    });
    return res.data;
  },

  // Student Management
  async getStudents({ search = '', status = 'all', page = 1, limit = 10 } = {}) {
    const res = await apiClient.get('/admin/students', {
      params: { search, status, page, limit },
    });
    return res.data;
  },

  async getStudentById(studentId) {
    const res = await apiClient.get(`/admin/students/${studentId}`);
    return res.data;
  },

  async updateStudentStatus(studentId, active) {
    const res = await apiClient.patch(`/admin/students/${studentId}/status`, { active });
    return res.data;
  },

  async getStudentRegisterDirectory() {
    const res = await apiClient.get('/admin/students/register-directory');
    return res.data;
  },

  async getResults({
    examId = 'ALL',
    search = '',
    result = 'ALL',
    attemptStatus = 'ALL',
    sortMarks = 'none',
    page = 1,
    limit = 100,
  } = {}) {
    const res = await apiClient.get('/admin/results', {
      params: { examId, search, result, attemptStatus, sortMarks, page, limit },
    });
    return res.data;
  },

  // Exam Sync & Live Participation Monitoring
  async getExams() {
    const res = await apiClient.get('/admin/exams');
    return res.data.exams || [];
  },

  async syncExam(examPayload) {
    const res = await apiClient.post('/admin/exams/sync', examPayload);
    return res.data.exam;
  },

  async setExamResultsPublication(examId, resultsPublished) {
    const res = await apiClient.patch(
      `/admin/exams/${encodeURIComponent(examId)}/results-publication`,
      { resultsPublished }
    );
    return res.data;
  },

  async deleteExam(examId) {
    const res = await apiClient.delete(`/admin/exams/${encodeURIComponent(examId)}`);
    return res.data;
  },

  async getMonitoringOverview({
    examId = 'ALL',
    status = 'ALL',
    search = '',
    page = 1,
    limit = 25,
  } = {}) {
    const res = await apiClient.get('/admin/monitoring', {
      params: { examId, status, search, page, limit },
    });
    return res.data;
  },

  async getAttemptDetails(attemptId) {
    const res = await apiClient.get(`/admin/monitoring/attempts/${attemptId}`);
    return res.data;
  },

  async approveReattempt(attemptId, durationMinutes) {
    const res = await apiClient.post(`/admin/monitoring/attempts/${attemptId}/reattempt/approve`, {
      durationMinutes,
    });
    return res.data;
  },

  async rejectReattempt(attemptId) {
    const res = await apiClient.post(`/admin/monitoring/attempts/${attemptId}/reattempt/reject`);
    return res.data;
  },
};
