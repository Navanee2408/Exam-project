import apiClient, { USE_MOCK_API } from './apiClient.js';
import { INITIAL_STUDENTS } from '../data/mockData.js';
import { validateAdminCredentials, validateStudentGoogleEmail } from '../utils/validation.js';

export const GOOGLE_CLIENT_ID = import.meta.env?.VITE_GOOGLE_CLIENT_ID || '';

/**
 * Authentication service prepared for backend Google OAuth ID token verification
 * and institutional Admin credential verification.
 *
 * SECURITY NOTE:
 * In production, Google OAuth ID tokens (credential JWT from Google Identity Services)
 * MUST be sent to the Node.js backend (`POST /api/auth/google`), verified using Google's
 * public keys (`google-auth-library`), and checked for `hd === 'student.tce.edu.in'`
 * and `email_verified === true` on the server before issuing an HttpOnly session/JWT.
 */
export const authService = {
  async loginStudentWithGoogle({ email, googleIdToken = null, studentsList = INITIAL_STUDENTS }) {
    const check = validateStudentGoogleEmail(email);
    if (!check.valid) {
      throw new Error(check.message);
    }

    if (!USE_MOCK_API) {
      const response = await apiClient.post('/auth/google', {
        idToken: googleIdToken,
        email: check.email,
      });
      return response.data;
    }

    // Prototype simulation delay
    await new Promise((res) => setTimeout(res, 550));

    const matchedStudent = studentsList.find(
      (s) => s.email.toLowerCase() === check.email
    );

    if (matchedStudent && !matchedStudent.active) {
      throw new Error(
        'Your student examination access has been deactivated by the Examination Cell. Contact the administrator.'
      );
    }

    const studentProfile = matchedStudent || {
      id: `STU-${check.email.split('@')[0].toUpperCase().slice(0, 8)}`,
      name: check.email
        .split('@')[0]
        .split('.')[0]
        .replace(/^\w/, (c) => c.toUpperCase()),
      registerNumber: '22C099',
      email: check.email,
      department: 'CSE',
      year: 'III Year',
      semester: 'Sem 6',
      group: 'Section A',
      active: true,
      avatarInitials: check.email.slice(0, 2).toUpperCase(),
    };

    return {
      role: 'STUDENT',
      authMethod: 'GOOGLE_OAUTH_PROTOTYPE',
      isPrototypeSession: true,
      user: studentProfile,
      token: 'prototype-student-session-token',
    };
  },

  async loginAdmin({ email, password }) {
    const check = validateAdminCredentials(email, password);
    if (!check.valid) {
      throw new Error(check.message);
    }

    if (!USE_MOCK_API) {
      const response = await apiClient.post('/auth/admin/login', { email, password });
      return response.data;
    }

    await new Promise((res) => setTimeout(res, 550));

    const normalized = email.trim().toLowerCase();
    const validDemoAdmins = ['admin@tce.edu', 'coe@tce.edu', 'examcell@tce.edu'];
    if (!validDemoAdmins.includes(normalized) || password !== 'TceAdmin@2026') {
      throw new Error(
        'Invalid administrator credentials. Use prototype admin credentials shown on the login panel.'
      );
    }

    return {
      role: 'ADMIN',
      authMethod: 'ADMIN_PASSWORD_PROTOTYPE',
      isPrototypeSession: true,
      user: {
        id: 'ADM-COE-01',
        name: 'Dr. S. Muthukrishnan (Prototype Admin)',
        designation: 'Controller of Examinations Cell',
        email: normalized,
        department: 'Examination Cell',
      },
      token: 'prototype-admin-session-token',
    };
  },
};
