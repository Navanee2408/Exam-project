import apiClient, { USE_MOCK_API } from './apiClient.js';
import { validateAdminCredentials } from '../utils/validation.js';

export const GOOGLE_CLIENT_ID = (import.meta.env?.VITE_GOOGLE_CLIENT_ID || '').trim();

function createClassifiedAuthError(error, fallbackMessage) {
  const status = error?.response?.status;
  const isTimeout =
    error?.code === 'ECONNABORTED' ||
    /timeout/i.test(String(error?.message || ''));
  const isNetwork =
    !error?.response &&
    (error?.code === 'ERR_NETWORK' || /network error/i.test(String(error?.message || '')));

  if (isTimeout) {
    const err = new Error(
      'The server is taking longer than expected to respond (cold start). Please try again.'
    );
    err.errorType = 'TIMEOUT';
    err.isRetryable = true;
    return err;
  }

  if (isNetwork) {
    const err = new Error(
      'Unable to reach the examination server. Please check your connection and retry.'
    );
    err.errorType = 'NETWORK';
    err.isRetryable = true;
    return err;
  }

  const serverMessage = error?.response?.data?.message;
  const validationDetail = error?.response?.data?.details?.[0]?.message;
  const message =
    (serverMessage && typeof serverMessage === 'string' && serverMessage) ||
    validationDetail ||
    error?.message ||
    fallbackMessage;

  const err = new Error(message);
  if (status >= 500 || status === 429) {
    err.errorType = 'SERVER';
    err.isRetryable = true;
  } else {
    err.errorType = 'CREDENTIALS';
    err.isRetryable = false;
  }
  return err;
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
      throw createClassifiedAuthError(
        error,
        'Unable to verify Google account with the examination server.'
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
      throw createClassifiedAuthError(error, 'Invalid administrator email or password.');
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
