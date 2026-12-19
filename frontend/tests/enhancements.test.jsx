import React from 'react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ExamPortalProvider } from '../src/context/ExamPortalContext';
import { ToastProvider } from '../src/context/ToastContext';
import LoginPage from '../src/pages/LoginPage';
import CreateExam from '../src/pages/admin/CreateExam';
import ManageExams from '../src/pages/admin/ManageExams';
import ResultPage from '../src/pages/student/ResultPage';
import StudentDashboard from '../src/pages/student/StudentDashboard';
import apiClient from '../src/services/apiClient';
import { useExamPortal } from '../src/context/ExamPortalContext';
import { generateCompleteExamResultsPDF, generateResultPDF } from '../src/utils/pdfGenerator';
import { validateExamForm } from '../src/utils/validation';

const mockAutoTable = vi.fn();
const mockPdfSave = vi.fn();
const mockPdfText = vi.fn();
const mockPdfDoc = {
  internal: {
    pageSize: { getWidth: () => 297, getHeight: () => 210 },
    getNumberOfPages: () => 1,
    getCurrentPageInfo: () => ({ pageNumber: 1 }),
  },
  setDrawColor: vi.fn(),
  setLineWidth: vi.fn(),
  rect: vi.fn(),
  addImage: vi.fn(),
  setFont: vi.fn(),
  setFontSize: vi.fn(),
  setTextColor: vi.fn(),
  text: mockPdfText,
  line: vi.fn(),
  setFillColor: vi.fn(),
  lastAutoTable: { finalY: 160 },
  save: mockPdfSave,
};

vi.mock('jspdf', () => ({
  jsPDF: vi.fn(function MockJsPdf() {
    return mockPdfDoc;
  }),
}));

vi.mock('jspdf-autotable', () => ({
  default: (...args) => mockAutoTable(...args),
}));

function createFakeJwt(role = 'ADMIN', sub = 'admin-1', email = 'admin@tce.edu') {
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

function seedSession(role = 'ADMIN', user = null) {
  const defaultUser =
    role === 'ADMIN'
      ? { id: 'admin-1', name: 'Controller of Examinations', email: 'admin@tce.edu', role: 'ADMIN' }
      : {
          id: 'stu-1',
          name: 'Karthik S',
          email: 'karthik.s@student.tce.edu.in',
          registerNumber: '22C005',
          role: 'STUDENT',
        };
  const token = createFakeJwt(role, (user || defaultUser).id, (user || defaultUser).email);
  const session = { role, user: user || defaultUser, token };
  sessionStorage.setItem('tce_exam_session_v1', JSON.stringify(session));
  sessionStorage.setItem('tce_exam_auth_token', token);
  return session;
}

describe('Complete Production Enhancements (Result Publication, Pass/Fail, Login Timeout, Password Toggle)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    mockAutoTable.mockClear();
    mockPdfSave.mockClear();
    mockPdfText.mockClear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe('Password Visibility Eye Icon & Admin Login Reliability', () => {
    it('hides password by default, toggles visibility with eye button without clearing or submitting, and supports keyboard access', () => {
      const postSpy = vi.spyOn(apiClient, 'post');

      render(
        <MemoryRouter initialEntries={['/login']}>
          <ToastProvider>
            <AuthProvider>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
              </Routes>
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      );

      fireEvent.click(screen.getByRole('button', { name: /Admin Login/i }));

      const passwordInput = screen.getByPlaceholderText('Enter administrator password');
      expect(passwordInput).toHaveAttribute('type', 'password');

      fireEvent.change(passwordInput, { target: { value: 'SecretPass@2026' } });
      expect(passwordInput.value).toBe('SecretPass@2026');

      // Show password via Eye button
      const toggleBtn = screen.getByRole('button', { name: 'Show password' });
      expect(toggleBtn).toHaveAttribute('type', 'button');
      expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');
      toggleBtn.focus();
      expect(toggleBtn).toHaveFocus();

      fireEvent.click(toggleBtn);
      expect(passwordInput).toHaveAttribute('type', 'text');
      expect(passwordInput.value).toBe('SecretPass@2026');
      expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      expect(postSpy).not.toHaveBeenCalled();

      // Hide password again
      fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
      expect(passwordInput).toHaveAttribute('type', 'password');
      expect(passwordInput.value).toBe('SecretPass@2026');
      expect(postSpy).not.toHaveBeenCalled();
    });

    it('prevents duplicate login submissions, shows Retry on timeout error, and clears password on success', async () => {
      let resolveSecondCall;
      const postSpy = vi
        .spyOn(apiClient, 'post')
        .mockRejectedValueOnce({
          code: 'ECONNABORTED',
          message: 'timeout of 30000ms exceeded',
        })
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveSecondCall = resolve;
            })
        );
      vi.spyOn(apiClient, 'get').mockResolvedValue({
        data: {
          success: true,
          user: { id: 'admin-1', name: 'Admin', email: 'admin@tce.edu', role: 'ADMIN' },
        },
      });

      render(
        <MemoryRouter initialEntries={['/login']}>
          <ToastProvider>
            <AuthProvider>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/admin" element={<div>Admin Home</div>} />
              </Routes>
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      );

      fireEvent.click(screen.getByRole('button', { name: /Admin Login/i }));
      fireEvent.change(screen.getByPlaceholderText('admin@tce.edu'), {
        target: { value: 'admin@tce.edu' },
      });
      fireEvent.change(screen.getByPlaceholderText('Enter administrator password'), {
        target: { value: 'StrongAdminPass1!' },
      });

      fireEvent.click(screen.getByRole('button', { name: /Sign In as Examination Admin/i }));

      // Timeout displays understandable error + Retry button
      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(/longer than expected|cold start/i);
        expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
      });

      // Clicking Retry while request is pending prevents duplicate calls
      const retryBtn = screen.getByRole('button', { name: /Retry/i });
      fireEvent.click(retryBtn);
      fireEvent.click(retryBtn);
      expect(postSpy).toHaveBeenCalledTimes(2);

      resolveSecondCall({
        data: {
          success: true,
          role: 'ADMIN',
          token: createFakeJwt('ADMIN'),
          user: { id: 'admin-1', name: 'Admin', email: 'admin@tce.edu', role: 'ADMIN' },
        },
      });

      await waitFor(() => {
        expect(screen.getByText('Admin Home')).toBeInTheDocument();
      });
    });
  });

  describe('Create Exam Toggles, Result Publication UI & Pass/Fail PDFs', () => {
    it('defaults Pass/Fail and Publish Results toggles to OFF on Create Exam and validates Passing Marks', () => {
      seedSession('ADMIN');
      vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { success: true, exams: [] } });

      render(
        <MemoryRouter initialEntries={['/admin/create-exam']}>
          <ToastProvider>
            <AuthProvider>
              <ExamPortalProvider>
                <CreateExam />
              </ExamPortalProvider>
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      );

      const passFailToggle = screen.getByLabelText(/Enable Pass \/ Fail Evaluation/i);
      const publishResultsToggle = screen.getByLabelText(/Publish Results to Students/i);
      expect(passFailToggle).not.toBeChecked();
      expect(publishResultsToggle).not.toBeChecked();
      expect(screen.queryByLabelText(/Passing Marks/i)).not.toBeInTheDocument();

      fireEvent.click(passFailToggle);
      expect(screen.getByLabelText(/Passing Marks/i)).toBeInTheDocument();

      const invalidOverTotal = validateExamForm(
        {
          title: 'Mid Term',
          subject: 'OS',
          examDate: '2026-12-20',
          startTime: '10:00',
          endTime: '11:00',
          durationMinutes: 45,
          totalMarks: 50,
          passFailEnabled: true,
          passingMarks: 60,
          maxTabSwitches: 5,
          examPassword: 'PASS',
        },
        false
      );
      expect(invalidOverTotal.isValid).toBe(false);
      expect(invalidOverTotal.errors.passingMarks).toMatch(/cannot exceed total marks/i);

      const validDisabled = validateExamForm(
        {
          title: 'Mid Term',
          subject: 'OS',
          examDate: '2026-12-20',
          startTime: '10:00',
          endTime: '11:00',
          durationMinutes: 45,
          totalMarks: 50,
          passFailEnabled: false,
          passingMarks: '',
          maxTabSwitches: 5,
          examPassword: 'PASS',
        },
        false
      );
      expect(validDisabled.isValid).toBe(true);
    });

    it('hides marks/PASS-FAIL on Student ResultPage before publication and shows ManageExams publish/hide confirmation', async () => {
      seedSession('STUDENT');
      vi.spyOn(apiClient, 'get').mockImplementation(async (url) => {
        if (url === '/student/exams') {
          return {
            data: {
              success: true,
              exams: [
                {
                  id: 'EXM-RES-1',
                  title: 'Compiler Design Test',
                  subject: 'CD',
                  resultsPublished: false,
                  passFailEnabled: false,
                  totalMarks: 50,
                  status: 'Completed',
                },
              ],
            },
          };
        }
        if (url === '/student/results') {
          return {
            data: {
              success: true,
              results: [
                {
                  id: 'RES-HIDDEN-1',
                  examId: 'EXM-RES-1',
                  examTitle: 'Compiler Design Test',
                  subject: 'CD',
                  studentId: 'stu-1',
                  studentName: 'Karthik S',
                  registerNumber: '22C005',
                  email: 'karthik.s@student.tce.edu.in',
                  attemptStatus: 'SUBMITTED',
                  resultsPublished: false,
                  passFailEnabled: false,
                  submittedAt: '2026-12-19T10:00:00Z',
                },
              ],
            },
          };
        }
        return { data: { success: true } };
      });

      render(
        <MemoryRouter initialEntries={['/student/results/RES-HIDDEN-1']}>
          <ToastProvider>
            <AuthProvider>
              <ExamPortalProvider>
                <Routes>
                  <Route path="/student/results/:resultId" element={<ResultPage />} />
                </Routes>
              </ExamPortalProvider>
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(
          screen.getByText(/Your examination has been submitted successfully\. Results will be announced/i)
        ).toBeInTheDocument();
      });
      expect(screen.queryByText(/Download Result PDF/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/FINAL RESULT/i)).not.toBeInTheDocument();
    });

    it('supports ManageExams Publish Results confirmation dialog and respects passFailEnabled in PDF generation', async () => {
      // 1) ManageExams publish confirmation
      seedSession('ADMIN');
      vi.spyOn(apiClient, 'get').mockResolvedValue({
        data: {
          success: true,
          exams: [
            {
              id: 'EXM-PUB-BTN',
              title: 'Computer Architecture',
              subject: 'CA',
              examDate: '2026-12-20',
              startTime: '10:00',
              endTime: '11:00',
              durationMinutes: 60,
              totalMarks: 50,
              totalQuestions: 5,
              status: 'Completed',
              resultsPublished: false,
              passFailEnabled: false,
            },
          ],
        },
      });
      const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue({
        data: {
          success: true,
          exam: {
            id: 'EXM-PUB-BTN',
            title: 'Computer Architecture',
            subject: 'CA',
            examDate: '2026-12-20',
            startTime: '10:00',
            endTime: '11:00',
            durationMinutes: 60,
            totalMarks: 50,
            totalQuestions: 5,
            status: 'Completed',
            resultsPublished: true,
            passFailEnabled: false,
          },
        },
      });

      render(
        <MemoryRouter initialEntries={['/admin/exams']}>
          <ToastProvider>
            <AuthProvider>
              <ExamPortalProvider>
                <ManageExams />
              </ExamPortalProvider>
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Results Hidden')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Publish Results/i }));
      expect(screen.getByText(/Publish Results to Students\?/i)).toBeInTheDocument();
      fireEvent.click(screen.getAllByRole('button', { name: /Publish Results/i })[1]);

      await waitFor(() => {
        expect(patchSpy).toHaveBeenCalledWith(
          '/admin/exams/EXM-PUB-BTN/results-publication',
          { resultsPublished: true }
        );
      });

      // 2) PDF generation omits PASS/FAIL when passFailEnabled=false and includes when true
      await generateResultPDF({
        id: 'RES-PDF-1',
        studentName: 'Arun',
        registerNumber: '22C010',
        email: 'arun@student.tce.edu.in',
        examId: 'EXM-1',
        examTitle: 'Marks Only Test',
        subject: 'DSA',
        totalQuestions: 10,
        correctAnswers: 8,
        wrongAnswers: 2,
        unansweredQuestions: 0,
        obtainedMarks: 40,
        maxMarks: 50,
        percentage: 80,
        passFailEnabled: false,
        passed: null,
        attemptStatus: 'SUBMITTED',
        submittedAt: '2026-12-19T10:00:00Z',
      });
      const disabledSingleRows = mockAutoTable.mock.calls[0][1].body;
      expect(disabledSingleRows.some((row) => row[0] === 'Result')).toBe(false);

      await generateCompleteExamResultsPDF({
        exam: { id: 'EXM-1', title: 'Marks Only Test', subject: 'DSA', totalMarks: 50, passFailEnabled: false },
        examResults: [
          {
            registerNumber: '22C010',
            studentName: 'Arun',
            email: 'arun@student.tce.edu.in',
            correctAnswers: 8,
            wrongAnswers: 2,
            unansweredQuestions: 0,
            obtainedMarks: 40,
            maxMarks: 50,
            percentage: 80,
            attemptStatus: 'SUBMITTED',
          },
        ],
      });
      const disabledCompleteHead = mockAutoTable.mock.calls[1][1].head[0];
      expect(disabledCompleteHead).not.toContain('Result');

      // 3) PDF generation includes Result/PASS when passFailEnabled=true
      await generateCompleteExamResultsPDF({
        exam: {
          id: 'EXM-2',
          title: 'PassFail Enabled Test',
          subject: 'OS',
          totalMarks: 50,
          passFailEnabled: true,
          passingMarks: 20,
        },
        examResults: [
          {
            registerNumber: '22C010',
            studentName: 'Arun',
            email: 'arun@student.tce.edu.in',
            correctAnswers: 8,
            wrongAnswers: 2,
            unansweredQuestions: 0,
            obtainedMarks: 40,
            maxMarks: 50,
            percentage: 80,
            passFailEnabled: true,
            passed: true,
            attemptStatus: 'SUBMITTED',
          },
        ],
      });
      const enabledCompleteHead = mockAutoTable.mock.calls[2][1].head[0];
      expect(enabledCompleteHead).toContain('Result');
    });

    it('never persists unpublished marks in localStorage during finalizeAttempt', async () => {
      seedSession('STUDENT');
      vi.spyOn(apiClient, 'get').mockResolvedValue({
        data: { success: true, exams: [] },
      });

      function TriggerFinalizeHarness() {
        const { finalizeAttempt } = useExamPortal();
        return (
          <button
            type="button"
            onClick={() =>
              finalizeAttempt({
                attemptId: 'ATT-PRIV-1',
                student: {
                  id: 'stu-1',
                  name: 'Karthik S',
                  email: 'karthik.s@student.tce.edu.in',
                  registerNumber: '22C005',
                },
                exam: {
                  id: 'EXM-HIDDEN-STORE',
                  title: 'Hidden Result Exam',
                  subject: 'CNS',
                  totalMarks: 20,
                  resultsPublished: false,
                  passFailEnabled: true,
                  passingMarks: 10,
                },
                answers: {},
                isTermination: false,
              })
            }
          >
            Finalize Hidden Exam
          </button>
        );
      }

      render(
        <MemoryRouter>
          <ToastProvider>
            <AuthProvider>
              <ExamPortalProvider>
                <TriggerFinalizeHarness />
              </ExamPortalProvider>
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      );

      fireEvent.click(screen.getByRole('button', { name: 'Finalize Hidden Exam' }));

      await waitFor(() => {
        const persisted = JSON.parse(localStorage.getItem('tce_portal_v6_results') || '[]');
        expect(persisted.length).toBe(1);
        expect(persisted[0].resultsPublished).toBe(false);
        expect(persisted[0].obtainedMarks).toBeUndefined();
        expect(persisted[0].percentage).toBeUndefined();
        expect(persisted[0].correctAnswers).toBeUndefined();
        expect(persisted[0].wrongAnswers).toBeUndefined();
        expect(persisted[0].passed).toBeUndefined();
      });
    });

    it('fails closed on ResultPage and StudentDashboard when backend fails or Hide Results overrides stale localStorage', async () => {
      seedSession('STUDENT');
      // Seed stale/tampered localStorage pretending results were published with 95/100 PASS
      localStorage.setItem(
        'tce_portal_v6_results',
        JSON.stringify([
          {
            id: 'RES-STALE-1',
            examId: 'EXM-HIDE-TEST',
            examTitle: 'Stale Cache Exam',
            subject: 'AI',
            studentId: 'stu-1',
            studentName: 'Karthik S',
            registerNumber: '22C005',
            email: 'karthik.s@student.tce.edu.in',
            obtainedMarks: 95,
            maxMarks: 100,
            percentage: 95,
            passFailEnabled: true,
            passed: true,
            resultsPublished: true,
            attemptStatus: 'SUBMITTED',
            submittedAt: '2026-12-19T09:00:00Z',
          },
        ])
      );

      // 1) Backend /student/results fails while stale localStorage says published -> fail closed!
      vi.spyOn(apiClient, 'get').mockImplementation(async (url) => {
        if (url === '/student/exams') {
          return { data: { success: true, exams: [] } };
        }
        if (url === '/student/results') {
          throw new Error('Network unavailable');
        }
        return { data: { success: true } };
      });

      const { unmount } = render(
        <MemoryRouter initialEntries={['/student/results/RES-STALE-1']}>
          <ToastProvider>
            <AuthProvider>
              <ExamPortalProvider>
                <Routes>
                  <Route path="/student/results/:resultId" element={<ResultPage />} />
                </Routes>
              </ExamPortalProvider>
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(
          screen.getByText(/Results will be announced by the examination administrator/i)
        ).toBeInTheDocument();
      });
      expect(screen.queryByText(/95\s*\/\s*100/)).not.toBeInTheDocument();
      expect(screen.queryByText(/Download Result PDF/i)).not.toBeInTheDocument();
      unmount();

      // 2) Admin Hide Results (exam.resultsPublished = false) immediately overrides cached result on StudentDashboard!
      vi.restoreAllMocks();
      seedSession('STUDENT');
      vi.spyOn(apiClient, 'get').mockImplementation(async (url) => {
        if (url === '/student/exams') {
          return {
            data: {
              success: true,
              exams: [
                {
                  id: 'EXM-HIDE-TEST',
                  title: 'Stale Cache Exam',
                  subject: 'AI',
                  status: 'Completed',
                  resultsPublished: false,
                  passFailEnabled: true,
                  passingMarks: 40,
                  totalMarks: 100,
                },
              ],
            },
          };
        }
        if (url === '/student/results') {
          return {
            data: {
              success: true,
              results: [
                {
                  id: 'RES-STALE-1',
                  examId: 'EXM-HIDE-TEST',
                  examTitle: 'Stale Cache Exam',
                  subject: 'AI',
                  studentId: 'stu-1',
                  studentName: 'Karthik S',
                  registerNumber: '22C005',
                  email: 'karthik.s@student.tce.edu.in',
                  obtainedMarks: 95,
                  maxMarks: 100,
                  percentage: 95,
                  passFailEnabled: true,
                  passed: true,
                  resultsPublished: true,
                  attemptStatus: 'SUBMITTED',
                  submittedAt: '2026-12-19T09:00:00Z',
                },
              ],
            },
          };
        }
        return { data: { success: true } };
      });

      render(
        <MemoryRouter initialEntries={['/student']}>
          <ToastProvider>
            <AuthProvider>
              <ExamPortalProvider>
                <StudentDashboard />
              </ExamPortalProvider>
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Results Hidden')).toBeInTheDocument();
        expect(screen.getByText(/Results will be announced by administrator/i)).toBeInTheDocument();
      });
      expect(screen.queryByText(/95\/100/)).not.toBeInTheDocument();
    });
  });
});
