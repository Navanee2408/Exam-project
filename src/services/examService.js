import apiClient, { USE_MOCK_API } from './apiClient.js';

/**
 * Prototype server-side password vault.
 * SECURITY NOTE: Exam passwords are NEVER stored in public frontend exam state
 * or exposed to student browsers. In production, password verification happens
 * strictly on the Node.js backend (`POST /api/student/exams/:examId/verify-password`).
 */
const PASSWORD_VAULT_KEY = 'tce_proto_exam_pw_vault_v1';

const DEFAULT_PASSWORDS = {
  'EXM-2026-CS601': 'TCE@OS2026',
  'EXM-2026-CS602': 'TCE@DBMS26',
  'EXM-2026-EC603': 'TCE@EC2026',
  'EXM-2026-CS504': 'TCE@CN2026',
  'EXM-2026-CS402': 'TCE@DAA2026',
};

function getVault() {
  try {
    const raw = localStorage.getItem(PASSWORD_VAULT_KEY);
    return raw ? { ...DEFAULT_PASSWORDS, ...JSON.parse(raw) } : { ...DEFAULT_PASSWORDS };
  } catch {
    return { ...DEFAULT_PASSWORDS };
  }
}

export function setExamPasswordOnServerMock(examId, password) {
  if (!examId || !password) return;
  try {
    const vault = getVault();
    vault[examId] = password;
    localStorage.setItem(PASSWORD_VAULT_KEY, JSON.stringify(vault));
  } catch {
    // ignore storage errors
  }
}

export function getAdminConfiguredPasswordPreview(examId) {
  return getVault()[examId] || '';
}

/**
 * Strips sensitive answer key fields (`correctOption`) before providing
 * examination questions to student-facing views.
 */
export function sanitizeQuestionsForStudent(questions) {
  return questions.map(({ correctOption: _hidden, ...studentSafeQuestion }) => studentSafeQuestion);
}

/**
 * Evaluates a student's answers against the exam's question bank.
 * Supports both normal SUBMITTED attempts and auto-terminated TERMINATED attempts.
 */
export function evaluateSubmission({
  exam,
  examQuestions,
  answers = {},
  attemptStatus = 'SUBMITTED',
  terminationReason = null,
}) {
  let correctAnswers = 0;
  let wrongAnswers = 0;
  let unansweredQuestions = 0;
  let obtainedMarks = 0;
  let maxMarks = 0;

  examQuestions.forEach((q) => {
    const qMarks = Number(q.marks) || 0;
    const qNeg = exam.negativeMarkingEnabled ? Number(q.negativeMarks) || 0 : 0;
    maxMarks += qMarks;

    const selected = answers[q.id];
    if (!selected) {
      unansweredQuestions += 1;
    } else if (selected === q.correctOption) {
      correctAnswers += 1;
      obtainedMarks += qMarks;
    } else {
      wrongAnswers += 1;
      obtainedMarks -= qNeg;
    }
  });

  obtainedMarks = Math.max(0, Number(obtainedMarks.toFixed(2)));
  const effectiveMax = maxMarks > 0 ? maxMarks : Number(exam.totalMarks) || 1;
  const percentage = Number(((obtainedMarks / effectiveMax) * 100).toFixed(2));
  const passed =
    attemptStatus === 'TERMINATED'
      ? false
      : percentage >= Number(exam.passPercentage || 50);

  return {
    totalQuestions: examQuestions.length,
    correctAnswers,
    wrongAnswers,
    unansweredQuestions,
    obtainedMarks,
    maxMarks: effectiveMax,
    percentage,
    passed,
    attemptStatus,
    terminationReason,
  };
}

export const examService = {
  async verifyExamPassword({ examId, password }) {
    if (!USE_MOCK_API) {
      const { data } = await apiClient.post(`/student/exams/${examId}/verify-password`, {
        password,
      });
      return data;
    }

    await new Promise((res) => setTimeout(res, 300));
    const expected = getVault()[examId];
    if (!expected || password !== expected) {
      throw new Error('Invalid Examination Password');
    }
    return { verified: true };
  },

  async saveAnswersDraft(examId, attemptId, answers) {
    if (!USE_MOCK_API) {
      const { data } = await apiClient.put(`/student/attempts/${attemptId}/answers`, {
        examId,
        answers,
      });
      return data;
    }
    return { saved: true };
  },

  async submitExamAttempt(examId, payload) {
    if (!USE_MOCK_API) {
      const { data } = await apiClient.post(`/student/exams/${examId}/submit`, payload);
      return data;
    }
    return null;
  },

  async approveReattempt(attemptId, payload) {
    if (!USE_MOCK_API) {
      const { data } = await apiClient.post(`/admin/attempts/${attemptId}/reattempt/approve`, payload);
      return data;
    }
    return null;
  },

  async rejectReattempt(attemptId, payload) {
    if (!USE_MOCK_API) {
      const { data } = await apiClient.post(`/admin/attempts/${attemptId}/reattempt/reject`, payload);
      return data;
    }
    return null;
  },
};
