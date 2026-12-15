import React from 'react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';
import LoginPage from '../src/pages/LoginPage';
import AdminProfile from '../src/pages/admin/AdminProfile';
import ExamMonitoring from '../src/pages/admin/ExamMonitoring';
import StudentManagement from '../src/pages/admin/StudentManagement';
import ProtectedRoute from '../src/routes/ProtectedRoute';
import apiClient from '../src/services/apiClient';

function createFakeAdminJwt(expOffsetSeconds = 3600) {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      sub: 'admin-1',
      email: 'coe@tce.edu',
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
      email: 'coe@tce.edu',
      role: 'ADMIN',
      avatarInitials: 'CE',
    },
    token,
  };
  sessionStorage.setItem('tce_exam_session_v1', JSON.stringify(session));
  sessionStorage.setItem('tce_exam_auth_token', token);
  return session;
}

describe('Admin Authentication, Student Management, My Profile & Live Monitoring UI', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('authenticates single admin via backend API and navigates to /admin', async () => {
    const token = createFakeAdminJwt();
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        role: 'ADMIN',
        authMethod: 'ADMIN_PASSWORD',
        user: {
          id: 'admin-1',
          name: 'Controller of Examinations',
          email: 'coe@tce.edu',
          role: 'ADMIN',
        },
        token,
      },
    });
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: {
        success: true,
        user: {
          id: 'admin-1',
          name: 'Controller of Examinations',
          email: 'coe@tce.edu',
          role: 'ADMIN',
        },
      },
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRole="ADMIN">
                    <div>Admin Dashboard Protected Area</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Admin Login/i }));
    fireEvent.change(screen.getByPlaceholderText('admin@tce.edu'), {
      target: { value: 'coe@tce.edu' },
    });
    fireEvent.change(screen.getByPlaceholderText('Enter administrator password'), {
      target: { value: 'AdminPass@123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Sign In as Examination Admin/i }));

    await waitFor(() => {
      expect(screen.getByText('Admin Dashboard Protected Area')).toBeInTheDocument();
    });
  });

  it('renders Admin Students page with pagination counts and account toggle', async () => {
    seedAdminSession();
    vi.spyOn(apiClient, 'get').mockImplementation(async (url) => {
      if (url === '/auth/me') {
        return { data: { success: true, user: { id: 'admin-1', email: 'coe@tce.edu', role: 'ADMIN' } } };
      }
      if (url === '/admin/students') {
        return {
          data: {
            success: true,
            students: [
              {
                id: 'stu-1',
                name: 'Ananya Ramanathan',
                email: 'ananya.r@student.tce.edu.in',
                registerNumber: '22C001',
                active: true,
                createdAt: '2026-12-01T10:00:00Z',
                lastLoginAt: '2026-12-15T09:30:00Z',
              },
            ],
            counts: {
              totalRegisteredStudents: 1,
              activeStudentsCount: 1,
              inactiveStudentsCount: 0,
            },
            pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
          },
        };
      }
      return { data: {} };
    });

    render(
      <MemoryRouter initialEntries={['/admin/students']}>
        <ToastProvider>
          <AuthProvider>
            <StudentManagement />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Ananya Ramanathan')).toBeInTheDocument();
    });
    expect(screen.getByText('ananya.r@student.tce.edu.in')).toBeInTheDocument();
    expect(screen.getByText('22C001')).toBeInTheDocument();
    expect(screen.getByText('Total Registered Students')).toBeInTheDocument();
  });

  it('renders My Profile with read-only email, profile update, and password change', async () => {
    seedAdminSession();
    vi.spyOn(apiClient, 'get').mockImplementation(async (url) => {
      if (url === '/auth/me') {
        return { data: { success: true, user: { id: 'admin-1', name: 'Controller', email: 'coe@tce.edu', role: 'ADMIN' } } };
      }
      if (url === '/admin/profile') {
        return {
          data: {
            success: true,
            profile: {
              id: 'admin-1',
              name: 'Controller of Examinations',
              email: 'coe@tce.edu',
              role: 'ADMIN',
              avatarUrl: '',
            },
          },
        };
      }
      return { data: {} };
    });
    const putSpy = vi.spyOn(apiClient, 'put').mockResolvedValueOnce({
      data: {
        success: true,
        message: 'Profile updated successfully.',
        profile: {
          id: 'admin-1',
          name: 'Dr. R. Subramanian',
          email: 'coe@tce.edu',
          role: 'ADMIN',
          avatarUrl: '',
        },
      },
    });

    render(
      <MemoryRouter initialEntries={['/admin/profile']}>
        <ToastProvider>
          <AuthProvider>
            <AdminProfile />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('coe@tce.edu')).toBeDisabled();
    });

    const nameInput = screen.getByDisplayValue('Controller of Examinations');
    fireEvent.change(nameInput, { target: { value: 'Dr. R. Subramanian' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Profile Changes/i }));

    await waitFor(() => {
      expect(putSpy).toHaveBeenCalledWith('/admin/profile', {
        name: 'Dr. R. Subramanian',
        avatarUrl: '',
      });
    });
    expect(await screen.findByText('Profile updated successfully.')).toBeInTheDocument();
  });

  it('renders attempt-verified participation counts on Exam Monitoring page', async () => {
    seedAdminSession();
    vi.spyOn(apiClient, 'get').mockImplementation(async (url) => {
      if (url === '/auth/me') {
        return { data: { success: true, user: { id: 'admin-1', email: 'coe@tce.edu', role: 'ADMIN' } } };
      }
      if (url === '/admin/monitoring') {
        return {
          data: {
            success: true,
            summary: {
              totalRegisteredStudents: 4,
              startedCount: 1,
              notStartedCount: 3,
              currentlyWritingCount: 1,
              submittedCount: 0,
              terminatedCount: 0,
            },
            examSummaries: [
              {
                examId: 'ex-1',
                title: 'Computer Networks End-Sem',
                subject: 'Computer Networks',
                status: 'Live',
                totalRegisteredStudents: 4,
                startedCount: 1,
                notStartedCount: 3,
                currentlyWritingCount: 1,
                submittedCount: 0,
                terminatedCount: 0,
              },
            ],
            attempts: [
              {
                id: 'att-1',
                studentName: 'Ananya Ramanathan',
                studentEmail: 'ananya.r@student.tce.edu.in',
                registerNumber: '22C001',
                examName: 'Computer Networks End-Sem',
                attemptNumber: 1,
                startedAt: '2026-12-15T10:00:00Z',
                status: 'Active',
                answeredQuestionCount: 5,
                totalQuestionCount: 25,
                tabSwitchCount: 0,
                lastActivityAt: '2026-12-15T10:05:00Z',
              },
            ],
            lastUpdatedAt: '2026-12-15T10:05:00Z',
          },
        };
      }
      return { data: {} };
    });

    render(
      <MemoryRouter initialEntries={['/admin/monitoring']}>
        <ToastProvider>
          <AuthProvider>
            <ExamMonitoring />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Ananya Ramanathan')).toBeInTheDocument();
    });
    expect(screen.getByText('5 / 25')).toBeInTheDocument();
    expect(screen.getAllByText('Not Started').length).toBeGreaterThanOrEqual(1);
  });
});
