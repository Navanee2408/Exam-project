import React from 'react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';
import LoginPage from '../src/pages/LoginPage';
import ProtectedRoute from '../src/routes/ProtectedRoute';
import apiClient from '../src/services/apiClient';

function createFakeJwt(expOffsetSeconds = 3600) {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      sub: 'stu-test-1',
      email: 'test.student@student.tce.edu.in',
      role: 'STUDENT',
      exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
    })
  );
  return `${header}.${payload}.test-signature`;
}

describe('Frontend Google Student Authentication', () => {
  let gisCallback = null;
  let initializeSpy;
  let renderButtonSpy;
  let disableAutoSelectSpy;

  beforeEach(() => {
    sessionStorage.clear();
    gisCallback = null;

    initializeSpy = vi.fn((cfg) => {
      gisCallback = cfg.callback;
    });
    renderButtonSpy = vi.fn((container) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Continue with Google';
      container.appendChild(btn);
    });
    disableAutoSelectSpy = vi.fn();

    window.google = {
      accounts: {
        id: {
          initialize: initializeSpy,
          renderButton: renderButtonSpy,
          disableAutoSelect: disableAutoSelectSpy,
        },
      },
    };
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete window.google;
  });

  function renderAppAtLogin() {
    return render(
      <MemoryRouter initialEntries={['/login']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/student"
                element={
                  <ProtectedRoute allowedRole="STUDENT">
                    <div>Student Portal Protected View</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );
  }

  it('initializes Google Identity Services with GOOGLE_CLIENT_ID and renders Sign-In button', async () => {
    renderAppAtLogin();

    await waitFor(() => {
      expect(initializeSpy).toHaveBeenCalledTimes(1);
      expect(renderButtonSpy).toHaveBeenCalledTimes(1);
    });

    expect(initializeSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        hosted_domain: 'student.tce.edu.in',
      })
    );
    expect(screen.getByText('Continue with Google')).toBeInTheDocument();
  });

  it('authenticates student on valid Google credential, stores JWT, and navigates to /student', async () => {
    const validJwt = createFakeJwt(3600);
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        role: 'STUDENT',
        authMethod: 'GOOGLE_OAUTH',
        token: validJwt,
        user: {
          id: 'stu-test-1',
          name: 'Test Student',
          email: 'test.student@student.tce.edu.in',
          role: 'STUDENT',
          registerNumber: '',
          active: true,
        },
      },
    });
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: {
        success: true,
        user: {
          id: 'stu-test-1',
          name: 'Test Student',
          email: 'test.student@student.tce.edu.in',
          role: 'STUDENT',
          registerNumber: '',
          active: true,
        },
      },
    });

    renderAppAtLogin();

    await waitFor(() => expect(gisCallback).toBeTypeOf('function'));

    await act(async () => {
      await gisCallback({ credential: 'mock.google.id.token.for.testing' });
    });

    await waitFor(() => {
      expect(screen.getByText('Student Portal Protected View')).toBeInTheDocument();
    });

    expect(postSpy).toHaveBeenCalledWith('/auth/google', {
      idToken: 'mock.google.id.token.for.testing',
    });
    expect(sessionStorage.getItem('tce_exam_auth_token')).toBe(validJwt);
  });

  it('shows server rejection error when non-@student.tce.edu.in account is used', async () => {
    vi.spyOn(apiClient, 'post').mockRejectedValueOnce({
      response: {
        status: 403,
        data: {
          success: false,
          message:
            'Access denied: Only verified Google accounts ending with @student.tce.edu.in are permitted.',
        },
      },
    });

    renderAppAtLogin();

    await waitFor(() => expect(gisCallback).toBeTypeOf('function'));

    await act(async () => {
      await gisCallback({ credential: 'non.tce.google.id.token' });
    });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Access denied: Only verified Google accounts ending with @student.tce.edu.in are permitted.'
      );
    });

    expect(sessionStorage.getItem('tce_exam_auth_token')).toBeNull();
    expect(screen.queryByText('Student Portal Protected View')).not.toBeInTheDocument();
  });

  it('clears expired JWT session and blocks access to protected /student route', async () => {
    const expiredJwt = createFakeJwt(-60);
    sessionStorage.setItem(
      'tce_exam_session_v1',
      JSON.stringify({
        role: 'STUDENT',
        token: expiredJwt,
        user: {
          id: 'stu-test-1',
          name: 'Expired Student',
          email: 'expired.student@student.tce.edu.in',
          role: 'STUDENT',
        },
      })
    );
    sessionStorage.setItem('tce_exam_auth_token', expiredJwt);

    render(
      <MemoryRouter initialEntries={['/student']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/student"
                element={
                  <ProtectedRoute allowedRole="STUDENT">
                    <div>Student Portal Protected View</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Online Examination Portal')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Student Google Login' })).toBeInTheDocument();
    });
    expect(sessionStorage.getItem('tce_exam_auth_token')).toBeNull();
  });
});
