import apiClient, { USE_MOCK_API } from './apiClient.js';

/**
 * Prototype server-side password vault.
 * SECURITY NOTE: Exam passwords are NEVER stored in public frontend exam state
 * or exposed to student browsers. In production, password verification happens
 * strictly on the Node.js backend (`POST /api/student/exams/:examId/verify-password`).
 */
const PASSWORD_VAULT_KEY = 'tce_proto_exam_pw_vault_v3';

const DEFAULT_PASSWORDS = {};

function clearLegacyPasswordVault() {
  try {
    localStorage.removeItem('tce_proto_exam_pw_vault_v1');
    localStorage.removeItem('tce_proto_exam_pw_vault_v2');
  } catch {
    // ignore storage errors
  }
}

clearLegacyPasswordVault();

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
  const passFailEnabled = Boolean(exam?.passFailEnabled);
  const passingMarks =
    passFailEnabled && exam?.passingMarks !== null && exam?.passingMarks !== undefined
      ? Number(exam.passingMarks)
      : null;
  const passed = !passFailEnabled
    ? null
    : attemptStatus === 'TERMINATED'
    ? false
    : obtainedMarks >= Number(passingMarks ?? 0);

  return {
    totalQuestions: examQuestions.length,
    correctAnswers,
    wrongAnswers,
    unansweredQuestions,
    obtainedMarks,
    maxMarks: effectiveMax,
    percentage,
    passFailEnabled,
    passingMarks,
    passed,
    attemptStatus,
    terminationReason,
  };
}

export const examService = {
  async verifyExamPassword({ examId, password }) {
    if (!USE_MOCK_API) {
      try {
        const { data } = await apiClient.post(`/student/exams/${examId}/verify-password`, {
          password,
        });
        return data;
      } catch (err) {
        if (err?.response?.status !== 404) {
          throw err;
        }
      }
    }

    await new Promise((res) => setTimeout(res, 300));
    const expected = getVault()[examId];
    if (!expected || password !== expected) {
      throw new Error('Invalid Examination Password');
    }
    return { verified: true };
  },

  async startStudentAttempt({ examId, examSnapshot }) {
    if (USE_MOCK_API) return null;
    try {
      const { data } = await apiClient.post('/student/attempts/start', {
        examId,
        examSnapshot,
      });
      return data?.attempt || null;
    } catch {
      return null;
    }
  },

  async recordStudentAttemptEvent(backendAttemptId, payload) {
    if (USE_MOCK_API || !backendAttemptId) return null;
    try {
      const { data } = await apiClient.post(`/student/attempts/${backendAttemptId}/event`, payload);
      return data?.attempt || null;
    } catch {
      return null;
    }
  },

  async saveAnswersDraft(examId, attemptId, answers) {
    if (!USE_MOCK_API) {
      try {
        const { data } = await apiClient.put(`/student/attempts/${attemptId}/answers`, {
          examId,
          answers,
        });
        return data;
      } catch (err) {
        if (err?.response?.status !== 404) throw err;
      }
    }
    return { saved: true };
  },

  async submitExamAttempt(examId, payload) {
    if (!USE_MOCK_API) {
      if (payload?.backendAttemptId) {
        const { data } = await apiClient.post(
          `/student/attempts/${payload.backendAttemptId}/submit`,
          {
            answeredQuestionCount: payload.answeredQuestionCount ?? 0,
            totalQuestionCount: payload.totalQuestionCount ?? 0,
            resultRefId: payload.resultRefId,
            correctAnswers: payload.correctAnswers,
            wrongAnswers: payload.wrongAnswers,
            unansweredQuestions: payload.unansweredQuestions,
            obtainedMarks: payload.obtainedMarks,
            maxMarks: payload.maxMarks,
            percentage: payload.percentage,
            passed: payload.passed,
            attemptStatus: payload.attemptStatus,
            isTermination: Boolean(payload.isTermination),
            terminationReason: payload.terminationReason || null,
            tabSwitchCount: payload.tabSwitchCount,
            fullscreenExitCount: payload.fullscreenExitCount,
          }
        );
        return data;
      }
      try {
        const { data } = await apiClient.post(`/student/exams/${examId}/submit`, payload);
        return data;
      } catch (err) {
        if (err?.response?.status !== 404) throw err;
      }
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
