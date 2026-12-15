import apiClient, { USE_MOCK_API } from './apiClient.js';
import { validateAdminCredentials } from '../utils/validation.js';

export const GOOGLE_CLIENT_ID = (import.meta.env?.VITE_GOOGLE_CLIENT_ID || '').trim();

function extractApiError(error, fallbackMessage) {
  const serverMessage = error?.response?.data?.message;
  if (serverMessage && typeof serverMessage === 'string') {
    return serverMessage;
  }
  const validationDetail = error?.response?.data?.details?.[0]?.message;
  if (validationDetail) {
    return validationDetail;
  }
  if (error?.message) {
    return error.message;
  }
  return fallbackMessage;
}

/**
 * Authentication service integrating backend Google OAuth verification (`POST /api/auth/google`),
 * single-admin email/password login (`POST /api/auth/admin/login`), and JWT session checks (`GET /api/auth/me`).
 */
export const authService = {
  async loginStudentWithGoogle({ idToken }) {
    if (!idToken || typeof idToken !== 'string' || idToken.trim().length < 10) {
      throw new Error('Missing or invalid Google Sign-In credential.');
    }

    try {
      const response = await apiClient.post('/auth/google', {
        idToken: idToken.trim(),
      });
      const data = response.data;
      if (!data?.token || !data?.user || data?.role !== 'STUDENT') {
        throw new Error('Unexpected authentication response from server.');
      }
      return {
        role: data.role,
        authMethod: data.authMethod || 'GOOGLE_OAUTH',
        user: data.user,
        token: data.token,
      };
    } catch (error) {
      throw new Error(
        extractApiError(error, 'Unable to verify Google account with the examination server.')
      );
    }
  },

  async loginAdmin({ email, password }) {
    const check = validateAdminCredentials(email, password);
    if (!check.valid) {
      throw new Error(check.message);
    }

    if (USE_MOCK_API) {
      throw new Error('Admin authentication requires backend API mode (VITE_USE_MOCK_API=false).');
    }

    try {
      const response = await apiClient.post('/auth/admin/login', {
        email: email.trim().toLowerCase(),
        password,
      });
      const data = response.data;
      if (!data?.token || !data?.user || data?.role !== 'ADMIN') {
        throw new Error('Unexpected administrator authentication response from server.');
      }
      return {
        role: data.role,
        authMethod: data.authMethod || 'ADMIN_PASSWORD',
        user: data.user,
        token: data.token,
      };
    } catch (error) {
      throw new Error(extractApiError(error, 'Invalid administrator email or password.'));
    }
  },

  async fetchCurrentSession() {
    const response = await apiClient.get('/auth/me');
    return response.data;
  },

  async logoutSession() {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // ignore network error on logout
    }
    this.logoutGoogleHint();
  },

  logoutGoogleHint() {
    try {
      if (typeof window !== 'undefined' && window.google?.accounts?.id?.disableAutoSelect) {
        window.google.accounts.id.disableAutoSelect();
      }
    } catch {
      // ignore GIS cleanup errors
    }
  },
};
