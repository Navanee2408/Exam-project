import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  INITIAL_ATTEMPTS,
  INITIAL_EXAMS,
  INITIAL_QUESTIONS,
  INITIAL_RESULTS,
  INITIAL_SETTINGS,
  INITIAL_STUDENTS,
} from '../data/mockData';
import {
  evaluateSubmission,
  sanitizeQuestionsForStudent,
  setExamPasswordOnServerMock,
} from '../services/examService';
import { socketService } from '../services/socketService';
import { useToast } from './ToastContext';

const ExamPortalContext = createContext(null);

const STORAGE_PREFIX = 'tce_portal_v3_';

function loadPersisted(key, fallback) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function ExamPortalProvider({ children }) {
  const { addToast } = useToast();

  const [exams, setExams] = useState(() => loadPersisted('exams', INITIAL_EXAMS));
  const [questions, setQuestions] = useState(() => loadPersisted('questions', INITIAL_QUESTIONS));
  const [students, setStudents] = useState(() => loadPersisted('students', INITIAL_STUDENTS));
  const [attempts, setAttempts] = useState(() => loadPersisted('attempts', INITIAL_ATTEMPTS));
  const [results, setResults] = useState(() => loadPersisted('results', INITIAL_RESULTS));
  const [settings, setSettings] = useState(() => loadPersisted('settings', INITIAL_SETTINGS));
  const [adminAlerts, setAdminAlerts] = useState(() =>
    loadPersisted('adminAlerts', [
      {
        id: 'ALT-1',
        title: 'Attempt Auto-Terminated',
        message: 'Pranav Subramanian (22C042) exceeded 5 tab switches in OS Assessment II.',
        timestamp: '2026-12-01T10:15:11',
        read: false,
      },
    ])
  );

  // Ref mirror so synchronous attempt lookup/creation never fails inside React 18 batched/StrictMode updaters
  const attemptsRef = useRef(attempts);
  attemptsRef.current = attempts;

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_PREFIX}exams`, JSON.stringify(exams));
      localStorage.setItem(`${STORAGE_PREFIX}questions`, JSON.stringify(questions));
      localStorage.setItem(`${STORAGE_PREFIX}students`, JSON.stringify(students));
      localStorage.setItem(`${STORAGE_PREFIX}attempts`, JSON.stringify(attempts));
      localStorage.setItem(`${STORAGE_PREFIX}results`, JSON.stringify(results));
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
  const createOrUpdateExam = useCallback(
    ({ examId = null, examPayload, examPassword, questionIds, status = 'Draft' }) => {
      const targetId = examId || `EXM-2026-${Math.floor(1000 + Math.random() * 9000)}`;
      if (examPassword && examPassword.trim()) {
        setExamPasswordOnServerMock(targetId, examPassword.trim());
      }

      if (examId) {
        let updatedObj = null;
        setExams((prev) =>
          prev.map((ex) => {
            if (ex.id !== examId) return ex;
            updatedObj = {
              ...ex,
              ...examPayload,
              questionIds: questionIds ?? ex.questionIds,
              status,
            };
            return updatedObj;
          })
        );
        return updatedObj || { id: targetId, ...examPayload, status };
      }

      const newExam = {
        ...examPayload,
        id: targetId,
        questionIds: questionIds || [],
        status,
        startedAt: null,
        endedAt: null,
        createdBy: 'Controller of Examinations (Prototype)',
        createdAt: new Date().toISOString(),
      };
      setExams((prev) => [newExam, ...prev]);
      return newExam;
    },
    []
  );

  const publishExam = useCallback((examId) => {
    setExams((prev) =>
      prev.map((ex) => (ex.id === examId ? { ...ex, status: 'Published' } : ex))
    );
  }, []);

  const startExam = useCallback((examId) => {
    const nowIso = new Date().toISOString();
    setExams((prev) =>
      prev.map((ex) =>
        ex.id === examId ? { ...ex, status: 'Live', startedAt: nowIso, endedAt: null } : ex
      )
    );
    socketService.emit('exam:started', { examId, startedAt: nowIso });
  }, []);

  const endExam = useCallback((examId) => {
    const nowIso = new Date().toISOString();
    setExams((prev) =>
      prev.map((ex) => (ex.id === examId ? { ...ex, status: 'Completed', endedAt: nowIso } : ex))
    );
    socketService.emit('exam:ended', { examId, endedAt: nowIso });
  }, []);

  const cancelExam = useCallback((examId) => {
    const nowIso = new Date().toISOString();
    setExams((prev) =>
      prev.map((ex) => (ex.id === examId ? { ...ex, status: 'Cancelled', endedAt: nowIso } : ex))
    );
  }, []);

  const deleteExam = useCallback((examId) => {
    setExams((prev) => prev.filter((e) => e.id !== examId));
  }, []);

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

  // Idempotent attempt finalization (normal SUBMITTED or 6th-switch TERMINATED)
  const finalizeAttempt = useCallback(
    ({
      attemptId,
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

      const newResult = {
        id: `RES-2026-${Date.now().toString().slice(-4)}-${Math.floor(10 + Math.random() * 89)}`,
        attemptId,
        attemptNumber: resolvedAttemptNumber,
        studentId: student.id,
        studentName: student.name,
        registerNumber: student.registerNumber,
        email: student.email,
        examId: exam.id,
        examTitle: exam.title,
        subject: exam.subject,
        ...evaluation,
        submittedAt: nowIso,
        tabSwitchCount: finalTabCount,
        fullscreenExitCount: finalFsCount,
      };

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
            ? `${student.name} (${student.registerNumber}) terminated: ${terminationReason}`
            : `${student.name} (${student.registerNumber}) submitted ${exam.title}.`,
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
    setExams(INITIAL_EXAMS);
    setQuestions(INITIAL_QUESTIONS);
    setStudents(INITIAL_STUDENTS);
    setAttempts(INITIAL_ATTEMPTS);
    setResults(INITIAL_RESULTS);
    setSettings(INITIAL_SETTINGS);
    addToast({
      title: 'Prototype Data Reset',
      message: 'Sample TCE dataset restored.',
      type: 'info',
    });
  }, [addToast]);

  return (
    <ExamPortalContext.Provider
      value={{
        exams,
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
        addQuestion,
        updateQuestion,
        deleteQuestion,
        getStudentAttemptsForExam,
        beginOrResumeAttempt,
        saveAttemptAnswers,
        recordMonitoringEvent,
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
