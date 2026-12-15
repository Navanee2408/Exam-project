import React from 'react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ExamPortalProvider } from '../src/context/ExamPortalContext';
import { ToastProvider } from '../src/context/ToastContext';
import ResultPDF from '../src/components/ResultPDF';
import StudentManagement from '../src/pages/admin/StudentManagement';
import StudentResults from '../src/pages/admin/StudentResults';
import StudentProfile from '../src/pages/student/StudentProfile';
import apiClient from '../src/services/apiClient';
import {
  formatRegisterNumber,
  generateCompleteExamResultsPDF,
  generateResultPDF,
  resolveResultRegisterNumber,
} from '../src/utils/pdfGenerator';

const pdfMocks = vi.hoisted(() => {
  const textCalls = [];
  const saveCalls = [];
  const autoTableCalls = [];

  class MockJsPDF {
    constructor() {
      this.internal = {
        pageSize: { getWidth: () => 297, getHeight: () => 210 },
        getNumberOfPages: () => 1,
        getCurrentPageInfo: () => ({ pageNumber: 1 }),
      };
      this.lastAutoTable = { finalY: 120 };
    }
    setDrawColor() {}
    setLineWidth() {}
    rect() {}
    addImage() {}
    setFont() {}
    setFontSize() {}
    setTextColor() {}
    setFillColor() {}
    line() {}
    text(str) {
      textCalls.push(String(str));
    }
    save(filename) {
      saveCalls.push(filename);
    }
  }

  const autoTableSpy = vi.fn((_doc, config) => {
    autoTableCalls.push(config);
    _doc.lastAutoTable = { finalY: 160 };
  });

  return { textCalls, saveCalls, autoTableCalls, MockJsPDF, autoTableSpy };
});

vi.mock('jspdf', () => ({
  jsPDF: pdfMocks.MockJsPDF,
}));

vi.mock('jspdf-autotable', () => ({
  default: pdfMocks.autoTableSpy,
}));

function makeFakeJwt(role, sub = 'stu-1', email = 'navanee@student.tce.edu.in') {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      sub,
      email,
      role,
      exp: Math.floor(Date.now() / 1000) + 3600,
    })
  );
  return `${header}.${payload}.sig`;
}

function seedSession(role, user) {
  const token = makeFakeJwt(role, user.id, user.email);
  sessionStorage.setItem('tce_exam_auth_token', token);
  sessionStorage.setItem(
    'tce_exam_session_v1',
    JSON.stringify({ role, user, token })
  );
}

describe('Student Profile, Admin Register Numbers & Result PDF Integration', () => {
  beforeEach(() => {
    sessionStorage.clear();
    pdfMocks.textCalls.length = 0;
    pdfMocks.saveCalls.length = 0;
    pdfMocks.autoTableCalls.length = 0;
    pdfMocks.autoTableSpy.mockClear();
    vi.stubGlobal(
      'Image',
      class MockImage {
        set src(_v) {
          queueMicrotask(() => this.onerror?.());
        }
      }
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('allows student to add/update Register Number on My Profile while keeping name & email read-only', async () => {
    const studentUser = {
      id: 'stu-1',
      name: 'NAVANEETHAPANDI S',
      email: 'navanee@student.tce.edu.in',
      role: 'STUDENT',
      registerNumber: '',
      active: true,
    };
    seedSession('STUDENT', studentUser);

    vi.spyOn(apiClient, 'get').mockImplementation(async (url) => {
      if (url === '/auth/me' || url === '/student/profile') {
        return { data: { success: true, user: studentUser } };
      }
      return { data: {} };
    });

    const putSpy = vi.spyOn(apiClient, 'put').mockResolvedValueOnce({
      data: {
        success: true,
        message: 'Register Number saved successfully.',
        user: { ...studentUser, registerNumber: '0022101', profileCompleted: true },
      },
    });

    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <StudentProfile />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('NAVANEETHAPANDI S')).toBeDisabled();
    });
    expect(screen.getByDisplayValue('navanee@student.tce.edu.in')).toBeDisabled();

    const regInput = screen.getByLabelText(/TCE Register Number/i);
    // Reject empty value client-side
    fireEvent.change(regInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Register Number/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot be empty/i);
    expect(putSpy).not.toHaveBeenCalled();

    // Save valid register number with leading zeros
    fireEvent.change(regInput, { target: { value: ' 0022101 ' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Register Number/i }));

    await waitFor(() => {
      expect(putSpy).toHaveBeenCalledWith('/student/profile', {
        registerNumber: '0022101',
      });
    });
    expect(await screen.findByText('Register Number saved successfully.')).toBeInTheDocument();
  });

  it('displays register numbers and Not Provided with completion status in Admin Student Management', async () => {
    seedSession('ADMIN', {
      id: 'admin-1',
      name: 'Exam Admin',
      email: 'admin@tce.edu',
      role: 'ADMIN',
    });

    vi.spyOn(apiClient, 'get').mockImplementation(async (url) => {
      if (url === '/auth/me') {
        return { data: { success: true, user: { id: 'admin-1', email: 'admin@tce.edu', role: 'ADMIN' } } };
      }
      if (url === '/admin/students') {
        return {
          data: {
            success: true,
            students: [
              {
                id: 'stu-1',
                name: 'NAVANEETHAPANDI S',
                email: 'navanee@student.tce.edu.in',
                registerNumber: '0022101',
                active: true,
              },
              {
                id: 'stu-2',
                name: 'Arjun Kumar',
                email: 'arjun@student.tce.edu.in',
                registerNumber: '',
                active: true,
              },
            ],
            counts: { totalRegisteredStudents: 2, activeStudentsCount: 2, inactiveStudentsCount: 0 },
            pagination: { page: 1, limit: 10, total: 2, totalPages: 1 },
          },
        };
      }
      return { data: {} };
    });

    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <StudentManagement />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('0022101')).toBeInTheDocument();
    });
    expect(screen.getByText('Not Provided')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText('Pending Reg. No.')).toBeInTheDocument();
  });

  it('includes live Register Number (and Not Provided fallback) in ResultPDF, individual PDF, and overall PDF without altering marks', async () => {
    const historicalResult = {
      id: 'RES-100',
      backendAttemptId: 'att-mongo-1',
      studentId: 'stu-1',
      studentName: 'NAVANEETHAPANDI S',
      registerNumber: '',
      email: 'navanee@student.tce.edu.in',
      examId: 'EXM-1',
      examTitle: 'Database Systems',
      subject: 'DBMS',
      totalQuestions: 10,
      correctAnswers: 8,
      wrongAnswers: 2,
      unansweredQuestions: 0,
      obtainedMarks: 16,
      maxMarks: 20,
      percentage: 80,
      passed: true,
      attemptStatus: 'SUBMITTED',
      submittedAt: '2026-12-15T10:00:00Z',
    };

    const directory = {
      byAttemptId: {
        'att-mongo-1': { registerNumber: '0022101' },
      },
      byStudentId: {},
      byEmail: {},
    };

    const resolved = resolveResultRegisterNumber(historicalResult, directory);
    expect(resolved.registerNumber).toBe('0022101');
    expect(resolved.obtainedMarks).toBe(16);
    expect(resolved.id).toBe('RES-100');

    await generateResultPDF(resolved);
    expect(pdfMocks.textCalls).toContain('Student Name: NAVANEETHAPANDI S');
    expect(pdfMocks.textCalls).toContain('Register Number: 0022101');
    expect(pdfMocks.textCalls).toContain('Email: navanee@student.tce.edu.in');
    expect(pdfMocks.saveCalls[0]).toBe('TCE_Result_0022101_EXM-1.pdf');

    // Missing register number displays Not Provided
    pdfMocks.textCalls.length = 0;
    await generateResultPDF({ ...historicalResult, registerNumber: '' });
    expect(pdfMocks.textCalls).toContain('Register Number: Not Provided');
    expect(formatRegisterNumber('   ')).toBe('Not Provided');

    render(<ResultPDF result={{ ...historicalResult, registerNumber: '' }} />);
    expect(screen.getByText('Not Provided')).toBeInTheDocument();

    // Overall exam PDF includes live register numbers and Not Provided fallback
    await generateCompleteExamResultsPDF({
      exam: { id: 'EXM-1', code: 'CS602', title: 'Database Systems', subject: 'DBMS', examDate: '2026-12-15', totalMarks: 20 },
      examResults: [
        resolved,
        {
          ...historicalResult,
          id: 'RES-101',
          studentId: 'stu-2',
          studentName: 'Arjun Kumar',
          registerNumber: '',
          email: 'arjun@student.tce.edu.in',
        },
      ],
    });
    const completeTable = pdfMocks.autoTableCalls.at(-1);
    expect(completeTable.body[0][1]).toBe('0022101');
    expect(completeTable.body[1][1]).toBe('Not Provided');
  });

  it('displays and filters backend results for multiple exams in Admin StudentResults and exports PDFs', async () => {
    seedSession('ADMIN', {
      id: 'admin-1',
      name: 'Exam Admin',
      email: 'admin@tce.edu',
      role: 'ADMIN',
    });

    vi.spyOn(apiClient, 'get').mockImplementation(async (url) => {
      if (url === '/auth/me') {
        return { data: { success: true, user: { id: 'admin-1', email: 'admin@tce.edu', role: 'ADMIN' } } };
      }
      if (url === '/admin/results') {
        return {
          data: {
            success: true,
            exams: [
              { id: 'EXM-1', mongoId: 'm-1', externalId: 'EXM-1', title: 'Exam Alpha', subject: 'S1', totalMarks: 1 },
              { id: 'EXM-2', mongoId: 'm-2', externalId: 'EXM-2', title: 'Exam Beta', subject: 'S2', totalMarks: 2 },
            ],
            results: [
              {
                id: 'RES-1',
                backendAttemptId: 'att-1',
                studentId: 'stu-1',
                studentName: 'NAVANEETHAPANDI S',
                registerNumber: '2603917762221008',
                email: 'navaneethapandi@student.tce.edu.in',
                examId: 'EXM-1',
                examMongoId: 'm-1',
                examExternalId: 'EXM-1',
                examTitle: 'Exam Alpha',
                subject: 'S1',
                totalQuestions: 1,
                correctAnswers: 1,
                wrongAnswers: 0,
                unansweredQuestions: 0,
                obtainedMarks: 1,
                maxMarks: 1,
                percentage: 100,
                passed: true,
                attemptStatus: 'SUBMITTED',
                submittedAt: '2026-12-15T14:35:42Z',
              },
              {
                id: 'RES-2',
                backendAttemptId: 'att-2',
                studentId: 'stu-1',
                studentName: 'NAVANEETHAPANDI S',
                registerNumber: '2603917762221008',
                email: 'navaneethapandi@student.tce.edu.in',
                examId: 'EXM-2',
                examMongoId: 'm-2',
                examExternalId: 'EXM-2',
                examTitle: 'Exam Beta',
                subject: 'S2',
                totalQuestions: 2,
                correctAnswers: 2,
                wrongAnswers: 0,
                unansweredQuestions: 0,
                obtainedMarks: 2,
                maxMarks: 2,
                percentage: 100,
                passed: true,
                attemptStatus: 'SUBMITTED',
                submittedAt: '2026-12-15T15:04:51Z',
              },
            ],
          },
        };
      }
      if (url === '/admin/students/register-directory') {
        return {
          data: {
            success: true,
            byStudentId: { 'stu-1': { registerNumber: '2603917762221008' } },
            byEmail: {},
            byAttemptId: {},
          },
        };
      }
      return { data: {} };
    });

    render(
      <MemoryRouter initialEntries={['/admin/results']}>
        <ToastProvider>
          <AuthProvider>
            <ExamPortalProvider>
              <StudentResults />
            </ExamPortalProvider>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('1 / 1')).toBeInTheDocument();
      expect(screen.getByText('2 / 2')).toBeInTheDocument();
    });

    // Select second exam from dropdown and download complete exam PDF
    fireEvent.change(screen.getByLabelText('Filter by Examination'), {
      target: { value: 'EXM-2' },
    });
    expect(screen.queryByText('1 / 1')).not.toBeInTheDocument();
    expect(screen.getByText('2 / 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /DOWNLOAD COMPLETE EXAM RESULTS PDF/i }));
    await waitFor(() => {
      expect(pdfMocks.saveCalls.some((f) => f.includes('EXM-2'))).toBe(true);
    });
  });
});
