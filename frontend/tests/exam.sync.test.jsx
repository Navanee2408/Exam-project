import React from 'react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ExamPortalProvider } from '../src/context/ExamPortalContext';
import { ToastProvider } from '../src/context/ToastContext';
import LoginPage from '../src/pages/LoginPage';
import ManageExams from '../src/pages/admin/ManageExams';
import apiClient from '../src/services/apiClient';

function createFakeAdminJwt(expOffsetSeconds = 3600) {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      sub: 'admin-1',
      email: 'admin@tce.edu',
      role: 'ADMIN',
      exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
    })
  );
  return `${header}.${payload}.test-signature`;
}

function seedAdminSession() {
  const token = createFakeAdminJwt();
  const session = {
    role: 'ADMIN',
    authMethod: 'ADMIN_PASSWORD',
    user: {
      id: 'admin-1',
      name: 'Controller of Examinations',
      email: 'admin@tce.edu',
      role: 'ADMIN',
    },
    token,
  };
  sessionStorage.setItem('tce_exam_session_v1', JSON.stringify(session));
  sessionStorage.setItem('tce_exam_auth_token', token);
  return session;
}

function renderManageExamsApp(initialRoute = '/admin/exams') {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <ToastProvider>
        <AuthProvider>
          <ExamPortalProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/admin/exams" element={<ManageExams />} />
              <Route path="/admin" element={<ManageExams />} />
            </Routes>
          </ExamPortalProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('Exam Database Synchronization & Stale Storage Cleanup', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('clears stale v5/v6 localStorage exams, preserves settings, and shows 0 exams when DB is empty', async () => {
    seedAdminSession();
    // Simulate stale exams lingering from pre-launch testing in both v5 and v6 storage keys
    localStorage.setItem(
      'tce_portal_v5_exams',
      JSON.stringify([
        { id: 'EXM-OLD-1', title: 'TEST', subject: 'OS', status: 'Completed' },
        { id: 'EXM-OLD-2', title: 'TEST 2', subject: 'DBMS', status: 'Live' },
        { id: 'EXM-OLD-3', title: 'test3', subject: 'CN', status: 'Draft' },
      ])
    );
    localStorage.setItem(
      'tce_portal_v6_exams',
      JSON.stringify([{ id: 'EXM-OLD-9', title: 'STALE V6', subject: 'AI', status: 'Published' }])
    );
    localStorage.setItem(
      'tce_portal_v5_settings',
      JSON.stringify({
        defaultMaxTabSwitches: 5,
        notifyAdminOnExamSubmission: false,
        customPreference: 'preserved',
      })
    );

    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { success: true, exams: [] },
    });

    renderManageExamsApp('/admin/exams');

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith('/admin/exams');
      expect(screen.getByText(/No examinations found in database/i)).toBeInTheDocument();
    });

    // All category counts must be 0
    expect(screen.getByRole('button', { name: 'All Exams (0)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Draft Exams (0)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Published Exams (0)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Live Exams (0)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Completed Exams (0)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancelled Exams (0)' })).toBeInTheDocument();

    // Old stale exams must NOT appear anywhere
    expect(screen.queryByText('TEST')).not.toBeInTheDocument();
    expect(screen.queryByText('TEST 2')).not.toBeInTheDocument();
    expect(screen.queryByText('test3')).not.toBeInTheDocument();
    expect(screen.queryByText('STALE V6')).not.toBeInTheDocument();

    // Legacy v5 keys cleared and settings preserved into v6
    expect(localStorage.getItem('tce_portal_v5_exams')).toBeNull();
    expect(localStorage.getItem('tce_portal_v6_exams')).toBeNull();
    const migratedSettings = JSON.parse(localStorage.getItem('tce_portal_v6_settings'));
    expect(migratedSettings.defaultMaxTabSwitches).toBe(5);
    expect(migratedSettings.notifyAdminOnExamSubmission).toBe(false);
    expect(migratedSettings.customPreference).toBe('preserved');
  });

  it('reconciles with non-empty MongoDB exam response and does not clear server data', async () => {
    seedAdminSession();
    localStorage.setItem(
      'tce_portal_v5_exams',
      JSON.stringify([{ id: 'EXM-STALE', title: 'Stale Exam Never Shown', subject: 'None', status: 'Draft' }])
    );

    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        success: true,
        exams: [
          {
            id: 'EXM-2026-2001',
            code: '22CS410',
            title: 'Database Management Systems CIA 1',
            subject: 'DBMS',
            examDate: '2026-12-22',
            startTime: '09:30',
            endTime: '10:30',
            durationMinutes: 60,
            totalMarks: 25,
            totalQuestions: 5,
            status: 'Published',
          },
          {
            id: 'EXM-2026-2002',
            code: '22CS420',
            title: 'Operating Systems Draft',
            subject: 'OS',
            examDate: '2026-12-23',
            startTime: '11:00',
            endTime: '12:00',
            durationMinutes: 45,
            totalMarks: 20,
            totalQuestions: 4,
            status: 'Draft',
          },
        ],
      },
    });

    renderManageExamsApp('/admin/exams');

    await waitFor(() => {
      expect(screen.getByText('Database Management Systems CIA 1')).toBeInTheDocument();
      expect(screen.getByText('Operating Systems Draft')).toBeInTheDocument();
    });

    expect(screen.queryByText('Stale Exam Never Shown')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All Exams (2)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Draft Exams (1)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Published Exams (1)' })).toBeInTheDocument();
  });

  it('displays server sync error without falling back to stale localStorage on API failure', async () => {
    seedAdminSession();
    localStorage.setItem(
      'tce_portal_v5_exams',
      JSON.stringify([{ id: 'EXM-OLD', title: 'Offline Fallback Should Not Load', subject: 'OS', status: 'Live' }])
    );

    vi.spyOn(apiClient, 'get').mockRejectedValue({
      response: { data: { message: 'Database unavailable' } },
    });

    renderManageExamsApp('/admin/exams');

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Database unavailable');
    });

    expect(screen.queryByText('Offline Fallback Should Not Load')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All Exams (0)' })).toBeInTheDocument();
  });

  it('fetches authoritative exams on admin login and maintains server state on reload', async () => {
    const token = createFakeAdminJwt();
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        role: 'ADMIN',
        authMethod: 'ADMIN_PASSWORD',
        user: { id: 'admin-1', name: 'Controller of Examinations', email: 'admin@tce.edu', role: 'ADMIN' },
        token,
      },
    });
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        success: true,
        exams: [
          {
            id: 'EXM-LIVE-1',
            title: 'Fresh Production Exam',
            subject: 'Software Engineering',
            examDate: '2026-12-25',
            startTime: '10:00',
            endTime: '11:00',
            durationMinutes: 60,
            totalMarks: 30,
            totalQuestions: 10,
            status: 'Draft',
          },
        ],
      },
    });

    const { unmount } = renderManageExamsApp('/login');

    fireEvent.click(screen.getByRole('button', { name: /Admin Login/i }));
    fireEvent.change(screen.getByPlaceholderText('admin@tce.edu'), {
      target: { value: 'admin@tce.edu' },
    });
    fireEvent.change(screen.getByPlaceholderText('Enter administrator password'), {
      target: { value: 'ValidPass123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Sign In as Examination Admin/i }));

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith('/admin/exams');
      expect(screen.getByText('Fresh Production Exam')).toBeInTheDocument();
    });

    // Simulate browser reload while still signed in
    unmount();
    getSpy.mockClear();
    localStorage.setItem(
      'tce_portal_v5_exams',
      JSON.stringify([{ id: 'EXM-INJECTED', title: 'Injected Stale Exam', subject: 'X', status: 'Live' }])
    );

    renderManageExamsApp('/admin/exams');

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith('/admin/exams');
      expect(screen.getByText('Fresh Production Exam')).toBeInTheDocument();
    });
    expect(screen.queryByText('Injected Stale Exam')).not.toBeInTheDocument();
  });
});
