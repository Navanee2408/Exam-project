import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  INITIAL_ATTEMPTS,
  INITIAL_EXAMS,
  INITIAL_QUESTIONS,
  INITIAL_RESULTS,
  INITIAL_SETTINGS,
  INITIAL_STUDENTS,
} from '../data/mockData';
import { USE_MOCK_API } from '../services/apiClient';
import { adminService } from '../services/adminService';
import { studentService } from '../services/studentService';
import {
  evaluateSubmission,
  sanitizeQuestionsForStudent,
  setExamPasswordOnServerMock,
} from '../services/examService';
import { socketService } from '../services/socketService';
import { AuthContext } from './AuthContext';
import { useToast } from './ToastContext';

const ExamPortalContext = createContext(null);

const STORAGE_PREFIX = 'tce_portal_v6_';

export function clearLegacyPortalStorage() {
  try {
    const legacyPrefixes = [
      'tce_portal_v1_',
      'tce_portal_v2_',
      'tce_portal_v3_',
      'tce_portal_v4_',
      'tce_portal_v5_',
    ];

    // Preserve user/college settings when migrating storage version
    if (!localStorage.getItem(`${STORAGE_PREFIX}settings`)) {
      const priorSettings =
        localStorage.getItem('tce_portal_v5_settings') ||
        localStorage.getItem('tce_portal_v4_settings');
      if (priorSettings) {
        try {
          const parsedSettings = JSON.parse(priorSettings);
          if (parsedSettings && typeof parsedSettings === 'object') {
            localStorage.setItem(
              `${STORAGE_PREFIX}settings`,
              JSON.stringify({ ...INITIAL_SETTINGS, ...parsedSettings })
            );
          }
        } catch {
          // ignore malformed prior settings
        }
      }
    }

    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && legacyPrefixes.some((prefix) => k.startsWith(prefix))) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));

    if (!USE_MOCK_API) {
      localStorage.removeItem(`${STORAGE_PREFIX}exams`);
    }
  } catch {
    // ignore storage errors
  }
}

clearLegacyPortalStorage();

function loadPersisted(key, fallback) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function stripUnpublishedResultFields(resultRow) {
  if (!resultRow || typeof resultRow !== 'object') return resultRow;
  return {
    id: resultRow.id,
    attemptId: resultRow.attemptId || null,
    backendAttemptId: resultRow.backendAttemptId || null,
    attemptNumber: resultRow.attemptNumber || 1,
    studentId: resultRow.studentId,
    studentName: resultRow.studentName,
    registerNumber: resultRow.registerNumber,
    email: resultRow.email,
    examId: resultRow.examId,
    examMongoId: resultRow.examMongoId,
    examExternalId: resultRow.examExternalId,
    examCode: resultRow.examCode || '',
    examTitle: resultRow.examTitle,
    subject: resultRow.subject,
    examDate: resultRow.examDate || '',
    resultsPublished: false,
    passFailEnabled: Boolean(resultRow.passFailEnabled),
    attemptStatus: resultRow.attemptStatus || 'SUBMITTED',
    submittedAt: resultRow.submittedAt,
    tabSwitchCount: resultRow.tabSwitchCount || 0,
    fullscreenExitCount: resultRow.fullscreenExitCount || 0,
    statusMessage:
      resultRow.statusMessage ||
      'Your examination has been submitted successfully. Results will be announced by the examination administrator.',
  };
}

function sanitizeResultsForPersistence(resultsList) {
  if (!Array.isArray(resultsList)) return [];
  if (USE_MOCK_API) return resultsList;
  return resultsList.map((r) => (r?.resultsPublished === true ? r : stripUnpublishedResultFields(r)));
}

function buildExamSyncPayload(exam, questionCountOverride = null) {
  const passFailEnabled = Boolean(exam.passFailEnabled);
  return {
    externalId: exam.id || exam.externalId,
    code: exam.code || '',
    title: exam.title,
    subject: exam.subject,
    description: exam.description || '',
    examDate: exam.examDate || '',
    startTime: exam.startTime || '',
    endTime: exam.endTime || '',
    durationMinutes: Number(exam.durationMinutes || 45),
    totalMarks: Number(exam.totalMarks || 0),
    passPercentage: Number(exam.passPercentage || 50),
    passFailEnabled,
    passingMarks:
      passFailEnabled && exam.passingMarks !== null && exam.passingMarks !== undefined && exam.passingMarks !== ''
        ? Number(exam.passingMarks)
        : null,
    resultsPublished: Boolean(exam.resultsPublished),
    maxTabSwitches: Number(exam.maxTabSwitches || 5),
    negativeMarkingEnabled: Boolean(exam.negativeMarkingEnabled),
    negativeMarkValue: Number(exam.negativeMarkValue || 0),
    questionIds: Array.isArray(exam.questionIds) ? exam.questionIds : [],
    totalQuestions:
      questionCountOverride !== null
        ? questionCountOverride
        : exam.questionIds?.length ?? exam.totalQuestions ?? 0,
    status: exam.status || 'Draft',
    startedAt: exam.startedAt || null,
    endedAt: exam.endedAt || null,
  };
}

export function ExamPortalProvider({ children }) {
  const { addToast } = useToast();
  const auth = useContext(AuthContext);
  const isAuthenticated = Boolean(auth?.isAuthenticated);
  const authRole = auth?.role || null;
  const authToken = auth?.token || null;

  const [exams, setExams] = useState(() => {
    clearLegacyPortalStorage();
    return USE_MOCK_API ? loadPersisted('exams', INITIAL_EXAMS) : [];
  });
  const [examsLoading, setExamsLoading] = useState(false);
  const [examsSyncError, setExamsSyncError] = useState('');
  const [questions, setQuestions] = useState(() => loadPersisted('questions', INITIAL_QUESTIONS));
  const [students, setStudents] = useState(() => loadPersisted('students', INITIAL_STUDENTS));
  const [attempts, setAttempts] = useState(() => loadPersisted('attempts', INITIAL_ATTEMPTS));
  const [results, setResults] = useState(() =>
    sanitizeResultsForPersistence(loadPersisted('results', INITIAL_RESULTS))
  );
  const [settings, setSettings] = useState(() => loadPersisted('settings', INITIAL_SETTINGS));
  const [adminAlerts, setAdminAlerts] = useState(() => loadPersisted('adminAlerts', []));

  // Ref mirrors so synchronous callbacks read latest state cleanly
  const attemptsRef = useRef(attempts);
  attemptsRef.current = attempts;
  const examsRef = useRef(exams);
  examsRef.current = exams;

  const refreshExams = useCallback(async () => {
    if (USE_MOCK_API) {
      return examsRef.current;
    }
    if (!isAuthenticated || !authToken || !authRole) {
      setExams([]);
      setExamsSyncError('');
      setExamsLoading(false);
      return [];
    }

    setExamsLoading(true);
    setExamsSyncError('');
    try {
      const serverExams =
        authRole === 'ADMIN' ? await adminService.getExams() : await studentService.getExams();
      const normalized = Array.isArray(serverExams) ? serverExams : [];
      // Strictly replace frontend exam state with MongoDB response (never merge localStorage)
      setExams(normalized);
      // Reconcile local results with authoritative server publication state
      setResults((prev) =>
        prev.map((r) => {
          const matchedExam = normalized.find(
            (ex) =>
              String(ex.id) === String(r.examId) ||
              String(ex.externalId || '') === String(r.examId) ||
              String(ex.mongoId || '') === String(r.examId)
          );
          if (!matchedExam) return r;
          if (!matchedExam.resultsPublished) {
            return stripUnpublishedResultFields(r);
          }
          return { ...r, resultsPublished: true };
        })
      );
      return normalized;
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Unable to load examinations from server.';
      setExamsSyncError(msg);
      return null;
    } finally {
      setExamsLoading(false);
    }
  }, [isAuthenticated, authToken, authRole]);

  useEffect(() => {
    if (USE_MOCK_API) return;
    if (!isAuthenticated || !authToken || !authRole) {
      setExams([]);
      setExamsSyncError('');
      setExamsLoading(false);
      return;
    }
    refreshExams();
  }, [isAuthenticated, authToken, authRole, refreshExams]);

  useEffect(() => {
    try {
      if (USE_MOCK_API) {
        localStorage.setItem(`${STORAGE_PREFIX}exams`, JSON.stringify(exams));
      } else {
        localStorage.removeItem(`${STORAGE_PREFIX}exams`);
      }
      localStorage.setItem(`${STORAGE_PREFIX}questions`, JSON.stringify(questions));
      localStorage.setItem(`${STORAGE_PREFIX}students`, JSON.stringify(students));
      localStorage.setItem(`${STORAGE_PREFIX}attempts`, JSON.stringify(attempts));
      localStorage.setItem(
        `${STORAGE_PREFIX}results`,
        JSON.stringify(sanitizeResultsForPersistence(results))
      );
      localStorage.setItem(`${STORAGE_PREFIX}settings`, JSON.stringify(settings));
      localStorage.setItem(`${STORAGE_PREFIX}adminAlerts`, JSON.stringify(adminAlerts));
    } catch {
      // ignore storage quota errors
    }
  }, [exams, questions, students, attempts, results, settings, adminAlerts]);

  const getExamQuestionsOrdered = useCallback(
    (examId) => {
      const exam = exams.find((e) => e.id === examId);
      const matching = questions.filter((q) => q.examId === examId);
      if (!exam?.questionIds || exam.questionIds.length === 0) return matching;

      const byId = new Map(questions.map((q) => [q.id, q]));
      const ordered = [];
      exam.questionIds.forEach((qid) => {
        if (byId.has(qid)) ordered.push(byId.get(qid));
      });
      matching.forEach((q) => {
        if (!exam.questionIds.includes(q.id)) ordered.push(q);
      });
      return ordered;
    },
    [exams, questions]
  );

  const getStudentSafeQuestions = useCallback(
    (examId) => sanitizeQuestionsForStudent(getExamQuestionsOrdered(examId)),
    [getExamQuestionsOrdered]
  );

  // --- Exam Lifecycle Controls ---
  const syncExamRecordToBackend = useCallback(
    (examObj, questionCountOverride = null) => {
      if (USE_MOCK_API || !examObj?.id || authRole !== 'ADMIN') return Promise.resolve(examObj);
      return adminService
        .syncExam(buildExamSyncPayload(examObj, questionCountOverride))
        .then((serverExam) => {
          if (serverExam && serverExam.id) {
            setExams((prev) => {
              const exists = prev.some((e) => e.id === serverExam.id);
              return exists
                ? prev.map((e) => (e.id === serverExam.id ? serverExam : e))
                : [serverExam, ...prev];
            });
          }
          setExamsSyncError('');
          return serverExam;
        })
        .catch((err) => {
          const msg =
            err?.response?.data?.message ||
            err?.message ||
            'Failed to save examination to database.';
          setExamsSyncError(msg);
          addToast({
            title: 'Server Sync Failed',
            message: msg,
            type: 'error',
          });
          refreshExams();
          return null;
        });
    },
    [authRole, addToast, refreshExams]
  );

  const createOrUpdateExam = useCallback(
    ({ examId = null, examPayload, examPassword, questionIds, status = 'Draft' }) => {
      const targetId = examId || `EXM-2026-${Math.floor(1000 + Math.random() * 9000)}`;
      if (examPassword && examPassword.trim()) {
        setExamPasswordOnServerMock(targetId, examPassword.trim());
      }

      if (examId) {
        const existing = examsRef.current.find((ex) => ex.id === examId);
        const finalObj = existing
          ? {
              ...existing,
              ...examPayload,
              questionIds: questionIds ?? existing.questionIds,
              status,
            }
          : { id: targetId, ...examPayload, questionIds: questionIds || [], status };

        setExams((prev) => {
          const exists = prev.some((ex) => ex.id === examId);
          return exists
            ? prev.map((ex) => (ex.id === examId ? finalObj : ex))
            : [finalObj, ...prev];
        });
        syncExamRecordToBackend(finalObj, (finalObj.questionIds || []).length);
        return finalObj;
      }

      const newExam = {
        ...examPayload,
        id: targetId,
        questionIds: questionIds || [],
        status,
        startedAt: null,
        endedAt: null,
        createdBy: 'Controller of Examinations',
        createdAt: new Date().toISOString(),
      };
      setExams((prev) => [newExam, ...prev]);
      syncExamRecordToBackend(newExam, (questionIds || []).length);
      return newExam;
    },
    [syncExamRecordToBackend]
  );

  const publishExam = useCallback(
    (examId) => {
      const target = examsRef.current.find((ex) => ex.id === examId);
      if (!target) return;
      const updated = { ...target, status: 'Published' };
      setExams((prev) => prev.map((ex) => (ex.id === examId ? updated : ex)));
      syncExamRecordToBackend(updated);
    },
    [syncExamRecordToBackend]
  );

  const startExam = useCallback(
    (examId) => {
      const nowIso = new Date().toISOString();
      const target = examsRef.current.find((ex) => ex.id === examId);
      if (!target) return;
      const updated = { ...target, status: 'Live', startedAt: nowIso, endedAt: null };
      setExams((prev) => prev.map((ex) => (ex.id === examId ? updated : ex)));
      syncExamRecordToBackend(updated);
      socketService.emit('exam:started', { examId, startedAt: nowIso });
    },
    [syncExamRecordToBackend]
  );

  const endExam = useCallback(
    (examId) => {
      const nowIso = new Date().toISOString();
      const target = examsRef.current.find((ex) => ex.id === examId);
      if (!target) return;
      const updated = { ...target, status: 'Completed', endedAt: nowIso };
      setExams((prev) => prev.map((ex) => (ex.id === examId ? updated : ex)));
      syncExamRecordToBackend(updated);
      socketService.emit('exam:ended', { examId, endedAt: nowIso });
    },
    [syncExamRecordToBackend]
  );

  const cancelExam = useCallback(
    (examId) => {
      const nowIso = new Date().toISOString();
      const target = examsRef.current.find((ex) => ex.id === examId);
      if (!target) return;
      const updated = { ...target, status: 'Cancelled', endedAt: nowIso };
      setExams((prev) => prev.map((ex) => (ex.id === examId ? updated : ex)));
      syncExamRecordToBackend(updated);
    },
    [syncExamRecordToBackend]
  );

  const deleteExam = useCallback(
    (examId) => {
      setExams((prev) => prev.filter((e) => e.id !== examId));
      if (!USE_MOCK_API && authRole === 'ADMIN') {
        adminService
          .deleteExam(examId)
          .then(() => {
            setExamsSyncError('');
          })
          .catch((err) => {
            const msg =
              err?.response?.data?.message ||
              err?.message ||
              'Failed to delete examination from database.';
            setExamsSyncError(msg);
            addToast({
              title: 'Delete Failed',
              message: msg,
              type: 'error',
            });
            refreshExams();
          });
      }
    },
    [authRole, addToast, refreshExams]
  );

  const setExamResultsPublication = useCallback(
    async (examId, resultsPublished) => {
      const nextPublished = Boolean(resultsPublished);
      setExams((prev) =>
        prev.map((ex) =>
          ex.id === examId
            ? {
                ...ex,
                resultsPublished: nextPublished,
                resultsPublishedAt: nextPublished ? new Date().toISOString() : null,
              }
            : ex
        )
      );
      setResults((prev) =>
        prev.map((r) => {
          if (r.examId !== examId) return r;
          if (!nextPublished) {
            return stripUnpublishedResultFields(r);
          }
          return { ...r, resultsPublished: true };
        })
      );

      if (!USE_MOCK_API && authRole === 'ADMIN') {
        try {
          const data = await adminService.setExamResultsPublication(examId, nextPublished);
          if (data?.exam) {
            setExams((prev) =>
              prev.map((ex) => (ex.id === examId ? { ...ex, ...data.exam } : ex))
            );
          }
          setExamsSyncError('');
        } catch (err) {
          const msg =
            err?.response?.data?.message ||
            err?.message ||
            'Failed to update result publication setting.';
          setExamsSyncError(msg);
          addToast({
            title: 'Publication Update Failed',
            message: msg,
            type: 'error',
          });
          refreshExams();
          throw err;
        }
      }
    },
    [authRole, addToast, refreshExams]
  );

  // --- Question Bank CRUD ---
  const addQuestion = useCallback((qPayload) => {
    const newQ = {
      ...qPayload,
      id: `Q-${Date.now().toString().slice(-5)}-${Math.floor(10 + Math.random() * 89)}`,
    };
    setQuestions((prev) => [newQ, ...prev]);
    if (qPayload.examId) {
      setExams((prev) =>
        prev.map((ex) =>
          ex.id === qPayload.examId
            ? { ...ex, questionIds: [...(ex.questionIds || []), newQ.id] }
            : ex
        )
      );
    }
    return newQ;
  }, []);

  const updateQuestion = useCallback((questionId, patch) => {
    setQuestions((prev) =>
      prev.map((q) => (q.id === questionId ? { ...q, ...patch } : q))
    );
  }, []);

  const deleteQuestion = useCallback((questionId) => {
    setQuestions((prev) => prev.filter((q) => q.id !== questionId));
    setExams((prev) =>
      prev.map((ex) => ({
        ...ex,
        questionIds: (ex.questionIds || []).filter((id) => id !== questionId),
      }))
    );
  }, []);

  // --- Attempt & Monitoring Helpers ---
  const deriveAttemptStatus = useCallback((tabSwitchCount, maxTabSwitches, currentStatus) => {
    if (['Submitted', 'Terminated', 'Disconnected'].includes(currentStatus)) {
      return currentStatus;
    }
    if (tabSwitchCount >= maxTabSwitches + 1) return 'Terminated';
    if (tabSwitchCount === maxTabSwitches) return 'Final Warning';
    if (tabSwitchCount >= 1) return 'Warning';
    return 'Active';
  }, []);

  const getStudentAttemptsForExam = useCallback(
    (studentId, examId) =>
      attempts
        .filter((a) => a.studentId === studentId && a.examId === examId)
        .sort((a, b) => b.attemptNumber - a.attemptNumber),
    [attempts]
  );

  // Synchronous & deterministic attempt creation/resume (fixes React 18 async updater bug)
  const beginOrResumeAttempt = useCallback(
    (student, exam, totalQuestionsCount = 0) => {
      const nowIso = new Date().toISOString();
      const currentList = attemptsRef.current;
      const studentExamAttempts = currentList
        .filter((a) => a.studentId === student.id && a.examId === exam.id)
        .sort((a, b) => b.attemptNumber - a.attemptNumber);

      const latest = studentExamAttempts[0];

      // Resume if currently active / warning / disconnected
      if (latest && ['Active', 'Warning', 'Final Warning', 'Disconnected'].includes(latest.status)) {
        const resumed = {
          ...latest,
          status: latest.status === 'Disconnected' ? 'Active' : latest.status,
          totalQuestions: totalQuestionsCount || latest.totalQuestions || 0,
          lastActivity: nowIso,
        };
        const nextList = currentList.map((a) => (a.id === latest.id ? resumed : a));
        attemptsRef.current = nextList;
        setAttempts(nextList);
        return resumed;
      }

      // If previous attempt was terminated AND reattempt was approved -> create separate fresh attempt
      if (latest && latest.status === 'Terminated' && latest.reattemptStatus === 'Approved') {
        const nextNum = latest.attemptNumber + 1;
        const durationToUse = latest.reattemptDurationMinutes || exam.durationMinutes;
        const freshAttempt = {
          id: `ATT-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
          attemptNumber: nextNum,
          studentId: student.id,
          studentName: student.name,
          registerNumber: student.registerNumber,
          email: student.email,
          examId: exam.id,
          examName: exam.title,
          startedAt: nowIso,
          endedAt: null,
          status: 'Active',
          currentQuestionIndex: 1,
          totalQuestions: totalQuestionsCount || 0,
          tabSwitchCount: 0,
          fullscreenExitCount: 0,
          focusLossCount: 0,
          lastActivity: nowIso,
          terminationTime: null,
          terminationReason: null,
          reattemptStatus: 'None',
          reattemptDurationMinutes: durationToUse,
          savedAnswers: {},
          events: [
            {
              id: `EVT-${Date.now()}`,
              type: 'REATTEMPT_STARTED',
              label: `Approved Reattempt #${nextNum} started (Fullscreen enabled, counter reset to 0)`,
              timestamp: nowIso,
            },
          ],
        };
        // Keep previous terminated attempt intact with reattemptStatus marked Used
        const nextList = [
          freshAttempt,
          ...currentList.map((a) =>
            a.id === latest.id ? { ...a, reattemptStatus: 'Used' } : a
          ),
        ];
        attemptsRef.current = nextList;
        setAttempts(nextList);
        return freshAttempt;
      }

      if (latest && (latest.status === 'Submitted' || latest.status === 'Terminated')) {
        return latest;
      }

      // Brand new attempt #1
      const createdAttempt = {
        id: `ATT-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
        attemptNumber: 1,
        studentId: student.id,
        studentName: student.name,
        registerNumber: student.registerNumber,
        email: student.email,
        examId: exam.id,
        examName: exam.title,
        startedAt: nowIso,
        endedAt: null,
        status: 'Active',
        currentQuestionIndex: 1,
        totalQuestions: totalQuestionsCount || 0,
        tabSwitchCount: 0,
        fullscreenExitCount: 0,
        focusLossCount: 0,
        lastActivity: nowIso,
        terminationTime: null,
        terminationReason: null,
        reattemptStatus: 'None',
        reattemptDurationMinutes: exam.durationMinutes,
        savedAnswers: {},
        events: [
          {
            id: `EVT-${Date.now()}`,
            type: 'EXAM_STARTED',
            label: 'Examination started (Fullscreen enabled)',
            timestamp: nowIso,
          },
        ],
      };
      const nextList = [createdAttempt, ...currentList];
      attemptsRef.current = nextList;
      setAttempts(nextList);
      return createdAttempt;
    },
    []
  );

  const saveAttemptAnswers = useCallback((attemptId, answers, currentQuestionIndex = null) => {
    setAttempts((prev) =>
      prev.map((a) =>
        a.id === attemptId && !['Submitted', 'Terminated'].includes(a.status)
          ? {
              ...a,
              savedAnswers: answers,
              currentQuestionIndex:
                currentQuestionIndex !== null ? currentQuestionIndex + 1 : a.currentQuestionIndex,
              lastActivity: new Date().toISOString(),
            }
          : a
      )
    );
  }, []);

  const recordMonitoringEvent = useCallback(
    ({
      attemptId,
      student,
      exam,
      eventType,
      label,
      countsAsTabSwitch = false,
      countsAsFocusLoss = false,
      countsAsFullscreenExit = false,
    }) => {
      const nowIso = new Date().toISOString();
      const maxSwitches = Number(exam?.maxTabSwitches || 5);

      setAttempts((prev) =>
        prev.map((a) => {
          const isMatch = attemptId
            ? a.id === attemptId
            : a.studentId === student?.id &&
              a.examId === exam?.id &&
              !['Submitted', 'Terminated'].includes(a.status);
          if (!isMatch || ['Submitted', 'Terminated'].includes(a.status)) return a;

          const nextTabSwitch = a.tabSwitchCount + (countsAsTabSwitch ? 1 : 0);
          const nextFocusLoss = a.focusLossCount + (countsAsFocusLoss ? 1 : 0);
          const nextFsExit = a.fullscreenExitCount + (countsAsFullscreenExit ? 1 : 0);
          const nextStatus =
            eventType === 'PAGE_HIDE'
              ? 'Disconnected'
              : deriveAttemptStatus(nextTabSwitch, maxSwitches, a.status);

          return {
            ...a,
            tabSwitchCount: nextTabSwitch,
            focusLossCount: nextFocusLoss,
            fullscreenExitCount: nextFsExit,
            status: nextStatus,
            lastActivity: nowIso,
            events: [
              ...a.events,
              {
                id: `EVT-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                type: eventType,
                label,
                timestamp: nowIso,
              },
            ],
          };
        })
      );

      socketService.emit('exam:activity_event', {
        attemptId,
        studentId: student?.id,
        examId: exam?.id,
        eventType,
        timestamp: nowIso,
      });
    },
    [deriveAttemptStatus]
  );

  const computeAttemptEvaluation = useCallback(
    ({ exam, answers, isTermination = false, terminationReason = null }) => {
      const examQuestions = getExamQuestionsOrdered(exam.id);
      const attemptStatus = isTermination ? 'TERMINATED' : 'SUBMITTED';
      return evaluateSubmission({
        exam,
        examQuestions,
        answers,
        attemptStatus,
        terminationReason,
      });
    },
    [getExamQuestionsOrdered]
  );

  // Idempotent attempt finalization (normal SUBMITTED or 6th-switch TERMINATED)
  const finalizeAttempt = useCallback(
    ({
      attemptId,
      backendAttemptId = null,
      student,
      exam,
      answers,
      isTermination = false,
      terminationReason = null,
      tabSwitchCount = 0,
      fullscreenExitCount = 0,
    }) => {
      const examQuestions = getExamQuestionsOrdered(exam.id);
      const attemptStatus = isTermination ? 'TERMINATED' : 'SUBMITTED';
      const evaluation = evaluateSubmission({
        exam,
        examQuestions,
        answers,
        attemptStatus,
        terminationReason,
      });

      const nowIso = new Date().toISOString();
      const targetAttempt = attemptsRef.current.find((a) => a.id === attemptId);
      const resolvedAttemptNumber = targetAttempt?.attemptNumber || 1;
      const finalTabCount = Math.max(targetAttempt?.tabSwitchCount || 0, tabSwitchCount);
      const finalFsCount = Math.max(targetAttempt?.fullscreenExitCount || 0, fullscreenExitCount);

      setAttempts((prev) =>
        prev.map((a) => {
          if (a.id !== attemptId) return a;
          return {
            ...a,
            status: isTermination ? 'Terminated' : 'Submitted',
            endedAt: nowIso,
            lastActivity: nowIso,
            savedAnswers: answers,
            tabSwitchCount: finalTabCount,
            fullscreenExitCount: finalFsCount,
            terminationTime: isTermination ? nowIso : null,
            terminationReason: isTermination ? terminationReason : null,
            reattemptStatus: isTermination ? 'Pending' : a.reattemptStatus,
            events: [
              ...a.events,
              {
                id: `EVT-END-${Date.now()}`,
                type: isTermination ? 'TAB_SWITCH_TERMINATION' : 'EXAM_SUBMITTED',
                label: isTermination
                  ? `Session automatically terminated: ${terminationReason}`
                  : 'Examination submitted by student',
                timestamp: nowIso,
              },
            ],
          };
        })
      );

      const displayRegNo = (student.registerNumber || '').trim() || 'Not Provided';
      const fullResult = {
        id: `RES-2026-${Date.now().toString().slice(-4)}-${Math.floor(10 + Math.random() * 89)}`,
        attemptId,
        backendAttemptId: backendAttemptId || null,
        attemptNumber: resolvedAttemptNumber,
        studentId: student.id,
        studentName: student.name,
        registerNumber: displayRegNo,
        email: student.email,
        examId: exam.id,
        examTitle: exam.title,
        subject: exam.subject,
        resultsPublished: Boolean(exam.resultsPublished),
        ...evaluation,
        submittedAt: nowIso,
        tabSwitchCount: finalTabCount,
        fullscreenExitCount: finalFsCount,
      };

      const newResult =
        !USE_MOCK_API && !exam?.resultsPublished
          ? stripUnpublishedResultFields(fullResult)
          : fullResult;

      setResults((prev) => {
        // Idempotent guard: prevent duplicate result rows for the same attemptId
        if (prev.some((r) => r.attemptId === attemptId)) return prev;
        return [newResult, ...prev];
      });

      setAdminAlerts((prev) => [
        {
          id: `ALT-${Date.now()}`,
          title: isTermination ? 'Attempt Auto-Terminated' : 'Examination Submitted',
          message: isTermination
            ? `${student.name} (${displayRegNo}) terminated: ${terminationReason}`
            : `${student.name} (${displayRegNo}) submitted ${exam.title}.`,
          timestamp: nowIso,
          read: false,
        },
        ...prev.slice(0, 24),
      ]);

      return newResult;
    },
    [getExamQuestionsOrdered]
  );

  // Admin Reattempt Approval / Rejection (prevents duplicate retry approvals)
  const approveReattempt = useCallback(
    (attemptId, customDurationMinutes = null) => {
      const nowIso = new Date().toISOString();
      const target = attemptsRef.current.find((a) => a.id === attemptId);
      if (!target || target.status !== 'Terminated') return;
      if (target.reattemptStatus === 'Approved' || target.reattemptStatus === 'Used') {
        addToast({
          title: 'Already Approved',
          message: 'Retry permission was already approved for this attempt.',
          type: 'warning',
        });
        return;
      }

      const exam = exams.find((e) => e.id === target.examId);
      const duration = Number(customDurationMinutes || exam?.durationMinutes || 30);

      setAttempts((prev) =>
        prev.map((a) =>
          a.id === attemptId
            ? {
                ...a,
                reattemptStatus: 'Approved',
                reattemptDurationMinutes: duration,
                events: [
                  ...a.events,
                  {
                    id: `EVT-REAPP-${Date.now()}`,
                    type: 'REATTEMPT_APPROVED',
                    label: `Admin approved retry (${duration} mins duration)`,
                    timestamp: nowIso,
                  },
                ],
              }
            : a
        )
      );
      addToast({
        title: 'Retry Approved',
        message: `${target.studentName} can now re-enter the exam with a fresh attempt.`,
        type: 'success',
      });
    },
    [exams, addToast]
  );

  const rejectReattempt = useCallback(
    (attemptId) => {
      const nowIso = new Date().toISOString();
      const target = attemptsRef.current.find((a) => a.id === attemptId);
      if (!target || target.status !== 'Terminated') return;
      if (target.reattemptStatus === 'Rejected') return;

      setAttempts((prev) =>
        prev.map((a) =>
          a.id === attemptId
            ? {
                ...a,
                reattemptStatus: 'Rejected',
                events: [
                  ...a.events,
                  {
                    id: `EVT-REREJ-${Date.now()}`,
                    type: 'REATTEMPT_REJECTED',
                    label: 'Admin rejected retry permission',
                    timestamp: nowIso,
                  },
                ],
              }
            : a
        )
      );
      addToast({
        title: 'Retry Rejected',
        message: `Retry request rejected for ${target.studentName}.`,
        type: 'info',
      });
    },
    [addToast]
  );

  const markAllAlertsRead = useCallback(() => {
    setAdminAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
  }, []);

  const resetPrototypeData = useCallback(() => {
    if (USE_MOCK_API) {
      setExams(INITIAL_EXAMS);
    } else {
      refreshExams();
    }
    setQuestions(INITIAL_QUESTIONS);
    setStudents(INITIAL_STUDENTS);
    setAttempts(INITIAL_ATTEMPTS);
    setResults(INITIAL_RESULTS);
    setSettings(INITIAL_SETTINGS);
    addToast({
      title: 'Prototype Data Reset',
      message: USE_MOCK_API
        ? 'Sample TCE dataset restored.'
        : 'Local workspace reset; examinations reconciled with server.',
      type: 'info',
    });
  }, [addToast, refreshExams]);

  return (
    <ExamPortalContext.Provider
      value={{
        exams,
        examsLoading,
        examsSyncError,
        refreshExams,
        questions,
        students,
        attempts,
        results,
        settings,
        adminAlerts,
        getExamQuestionsOrdered,
        getStudentSafeQuestions,
        createOrUpdateExam,
        publishExam,
        startExam,
        endExam,
        cancelExam,
        deleteExam,
        setExamResultsPublication,
        addQuestion,
        updateQuestion,
        deleteQuestion,
        getStudentAttemptsForExam,
        beginOrResumeAttempt,
        saveAttemptAnswers,
        recordMonitoringEvent,
        computeAttemptEvaluation,
        finalizeAttempt,
        approveReattempt,
        rejectReattempt,
        markAllAlertsRead,
        resetPrototypeData,
      }}
    >
      {children}
    </ExamPortalContext.Provider>
  );
}

export function useExamPortal() {
  const ctx = useContext(ExamPortalContext);
  if (!ctx) throw new Error('useExamPortal must be used within ExamPortalProvider');
  return ctx;
}
