import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  LayoutGrid,
  Loader2,
  Maximize,
  Send,
  ShieldAlert,
  ShieldX,
  X,
} from 'lucide-react';
import tceEmblem from '../../assets/tce-emblem.png';
import QuestionCard from '../../components/QuestionCard';
import WarningModal from '../../components/WarningModal';
import ConfirmationModal from '../../components/ConfirmationModal';
import { useAuth } from '../../context/AuthContext';
import { useExamPortal } from '../../context/ExamPortalContext';
import { useToast } from '../../context/ToastContext';
import { useCountdownTimer } from '../../hooks/useCountdownTimer';
import { useExamActivityMonitor } from '../../hooks/useExamActivityMonitor';
import { examService } from '../../services/examService';
import { socketService } from '../../services/socketService';
import { formatDurationSeconds } from '../../utils/dateUtils';

export default function ExamInterface() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addToast } = useToast();
  const {
    exams,
    settings,
    getStudentSafeQuestions,
    getStudentAttemptsForExam,
    beginOrResumeAttempt,
    saveAttemptAnswers,
    recordMonitoringEvent,
    computeAttemptEvaluation,
    finalizeAttempt,
  } = useExamPortal();

  const exam = useMemo(() => exams.find((e) => e.id === examId), [exams, examId]);
  // Answer keys are NEVER present in student-facing questions
  const questions = useMemo(
    () => getStudentSafeQuestions(examId),
    [getStudentSafeQuestions, examId]
  );

  const isPasswordVerified =
    sessionStorage.getItem(`tce_verified_exam_${user?.id}_${examId}`) === 'verified';

  const latestAttempt = useMemo(
    () => (user && exam ? getStudentAttemptsForExam(user.id, exam.id)[0] || null : null),
    [user, exam, getStudentAttemptsForExam]
  );

  const [hasEnteredExam, setHasEnteredExam] = useState(false);
  const [fullscreenError, setFullscreenError] = useState('');
  const [activeAttemptId, setActiveAttemptId] = useState(null);
  const [attemptDurationMins, setAttemptDurationMins] = useState(exam?.durationMinutes || 30);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [markedReview, setMarkedReview] = useState({});

  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isFinalized, setIsFinalized] = useState(false);
  const [submissionError, setSubmissionError] = useState('');

  const [terminatedScreen, setTerminatedScreen] = useState(null);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const submissionLockRef = useRef(false);
  const backendAttemptIdRef = useRef(null);
  const answersRef = useRef(answers);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  // Verify entry eligibility
  const entryBlockedReason = useMemo(() => {
    if (!exam) return 'Examination not found.';
    if (exam.status !== 'Live') return 'This examination is not currently LIVE.';
    if (!isPasswordVerified) return 'Examination password verification is required.';
    if (latestAttempt?.status === 'Submitted') return 'You have already submitted this examination.';
    if (
      latestAttempt?.status === 'Terminated' &&
      latestAttempt?.reattemptStatus !== 'Approved'
    ) {
      return 'Your previous attempt was terminated. Contact the examination administrator for reattempt permission.';
    }
    return null;
  }, [exam, isPasswordVerified, latestAttempt]);

  // Auto-save answers & current question index into attempt record
  useEffect(() => {
    if (!hasEnteredExam || !activeAttemptId || isFinalized || isSubmitting) return;
    saveAttemptAnswers(activeAttemptId, answers, currentIndex);
    if (backendAttemptIdRef.current) {
      const answeredCount = Object.keys(answers || {}).filter((k) => Boolean(answers[k])).length;
      examService.recordStudentAttemptEvent(backendAttemptIdRef.current, {
        answeredQuestionCount: answeredCount,
        totalQuestionCount: questions.length,
      });
    }
  }, [
    answers,
    currentIndex,
    hasEnteredExam,
    activeAttemptId,
    isFinalized,
    isSubmitting,
    questions.length,
    saveAttemptAnswers,
  ]);

  // Warn on accidental reload
  useEffect(() => {
    if (!hasEnteredExam || isFinalized || isSubmitting) return undefined;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasEnteredExam, isFinalized, isSubmitting]);

  const handleNormalSubmit = useCallback(async () => {
    if (submissionLockRef.current || !user || !exam) return;

    submissionLockRef.current = true;
    setIsSubmitting(true);
    setSubmissionError('');

    try {
      const resolvedAttemptId =
        activeAttemptId ||
        beginOrResumeAttempt(user, exam, questions.length)?.id;
      const answeredCount = Object.keys(answersRef.current || {}).filter((k) =>
        Boolean(answersRef.current[k])
      ).length;
      const evaluation = computeAttemptEvaluation({
        exam,
        answers: answersRef.current,
        isTermination: false,
      });

      // Persist submission & evaluation metrics to MongoDB backend attempt record
      const submitResponse = await examService.submitExamAttempt(exam.id, {
        attemptId: resolvedAttemptId,
        backendAttemptId: backendAttemptIdRef.current,
        studentId: user.id,
        answers: answersRef.current,
        answeredQuestionCount: answeredCount,
        totalQuestionCount: questions.length,
        correctAnswers: evaluation.correctAnswers,
        wrongAnswers: evaluation.wrongAnswers,
        unansweredQuestions: evaluation.unansweredQuestions,
        obtainedMarks: evaluation.obtainedMarks,
        maxMarks: evaluation.maxMarks,
        percentage: evaluation.percentage,
        passed: evaluation.passed,
        attemptStatus: 'SUBMITTED',
      });

      setIsFinalized(true);

      if (document.fullscreenElement && document.exitFullscreen) {
        try {
          await document.exitFullscreen();
        } catch {
          // ignore
        }
      }

      sessionStorage.removeItem(`tce_verified_exam_${user.id}_${exam.id}`);
      const createdResult = finalizeAttempt({
        attemptId: resolvedAttemptId,
        backendAttemptId: backendAttemptIdRef.current,
        student: user,
        exam,
        answers: answersRef.current,
        isTermination: false,
      });

      const resultsPublished = Boolean(
        submitResponse?.attempt?.resultsPublished ?? exam.resultsPublished
      );

      addToast({
        title: 'Examination Submitted',
        message: resultsPublished
          ? 'Your examination has been submitted and evaluated.'
          : 'Your examination has been submitted successfully. Results will be announced by the examination administrator.',
        type: 'success',
        dedupKey: `submit-${resolvedAttemptId}`,
      });

      navigate(`/student/results/${createdResult.id}`, { replace: true });
    } catch (err) {
      // Preserve answers and allow safe retry on network failure
      submissionLockRef.current = false;
      setIsSubmitting(false);
      setSubmissionError(
        err?.message || 'Submission failed due to a network issue. Your answers are preserved — please retry.'
      );
    }
  }, [user, exam, activeAttemptId, questions.length, beginOrResumeAttempt, finalizeAttempt, addToast, navigate]);

  const handleAutoTerminate = useCallback(
    async ({ tabSwitchCount, fullscreenExitCount, reason }) => {
      if (submissionLockRef.current || !user || !exam) return;
      submissionLockRef.current = true;
      setIsFinalized(true);
      setConfirmSubmitOpen(false);

      const resolvedAttemptId =
        activeAttemptId ||
        beginOrResumeAttempt(user, exam, questions.length)?.id;

      if (document.fullscreenElement && document.exitFullscreen) {
        try {
          await document.exitFullscreen();
        } catch {
          // ignore
        }
      }

      sessionStorage.removeItem(`tce_verified_exam_${user.id}_${exam.id}`);
      const termEvaluation = computeAttemptEvaluation({
        exam,
        answers: answersRef.current,
        isTermination: true,
        terminationReason: reason,
      });
      const createdResult = finalizeAttempt({
        attemptId: resolvedAttemptId,
        backendAttemptId: backendAttemptIdRef.current,
        student: user,
        exam,
        answers: answersRef.current,
        isTermination: true,
        terminationReason: reason,
        tabSwitchCount,
        fullscreenExitCount,
      });

      if (backendAttemptIdRef.current) {
        const answeredCount = Object.keys(answersRef.current || {}).filter((k) =>
          Boolean(answersRef.current[k])
        ).length;
        examService
          .submitExamAttempt(exam.id, {
            attemptId: resolvedAttemptId,
            backendAttemptId: backendAttemptIdRef.current,
            answeredQuestionCount: answeredCount,
            totalQuestionCount: questions.length,
            resultRefId: createdResult.id,
            correctAnswers: termEvaluation.correctAnswers,
            wrongAnswers: termEvaluation.wrongAnswers,
            unansweredQuestions: termEvaluation.unansweredQuestions,
            obtainedMarks: termEvaluation.obtainedMarks,
            maxMarks: termEvaluation.maxMarks,
            percentage: termEvaluation.percentage,
            passed: termEvaluation.passed,
            attemptStatus: 'TERMINATED',
            isTermination: true,
            terminationReason: reason,
            tabSwitchCount,
            fullscreenExitCount,
          })
          .catch(() => {});
      }

      setTerminatedScreen({
        resultId: createdResult.id,
        reason,
        tabSwitchCount,
      });
    },
    [
      user,
      exam,
      activeAttemptId,
      questions.length,
      beginOrResumeAttempt,
      computeAttemptEvaluation,
      finalizeAttempt,
    ]
  );

  const { secondsLeft, isCritical, isUrgent } = useCountdownTimer({
    durationMinutes: attemptDurationMins,
    enabled: hasEnteredExam && !isSubmitting && !isFinalized && !terminatedScreen,
    onExpire: handleNormalSubmit,
  });

  const handleForwardedMonitoringEvent = useCallback(
    (payload) => {
      recordMonitoringEvent(payload);
      if (backendAttemptIdRef.current) {
        const answeredCount = Object.keys(answersRef.current || {}).filter((k) =>
          Boolean(answersRef.current[k])
        ).length;
        examService.recordStudentAttemptEvent(backendAttemptIdRef.current, {
          answeredQuestionCount: answeredCount,
          totalQuestionCount: questions.length,
          eventType: payload.eventType,
          label: payload.label,
          countsAsTabSwitch: Boolean(payload.countsAsTabSwitch),
          countsAsFocusLoss: Boolean(payload.countsAsFocusLoss),
          countsAsFullscreenExit: Boolean(payload.countsAsFullscreenExit),
        });
      }
    },
    [recordMonitoringEvent, questions.length]
  );

  const {
    tabSwitchCount,
    maxTabSwitches,
    fullscreenExitCount,
    isFullscreen,
    activeWarning,
    dismissWarning,
    enterFullscreen,
  } = useExamActivityMonitor({
    enabled: hasEnteredExam && !isSubmitting && !isFinalized && !terminatedScreen,
    attemptId: activeAttemptId,
    student: user,
    exam,
    initialTabSwitches:
      latestAttempt && latestAttempt.status !== 'Terminated' ? latestAttempt.tabSwitchCount || 0 : 0,
    initialFullscreenExits:
      latestAttempt && latestAttempt.status !== 'Terminated'
        ? latestAttempt.fullscreenExitCount || 0
        : 0,
    deduplicationWindowMs: settings.deduplicationWindowMs || 800,
    onRecordEvent: handleForwardedMonitoringEvent,
    onMaxTabSwitchesExceeded: handleAutoTerminate,
  });

  const handleEnableFullscreenAndStart = async () => {
    setFullscreenError('');
    const success = await enterFullscreen();
    if (!success && !document.fullscreenElement) {
      setFullscreenError(
        'Fullscreen mode could not be activated by your browser. Fullscreen is mandatory to start this examination.'
      );
      return;
    }

    const attempt = beginOrResumeAttempt(user, exam, questions.length);
    if (attempt) {
      setActiveAttemptId(attempt.id);
      setAnswers(attempt.savedAnswers || {});
      setAttemptDurationMins(attempt.reattemptDurationMinutes || exam.durationMinutes);
    }

    examService
      .startStudentAttempt({
        examId: exam.id,
        examSnapshot: {
          code: exam.code || '',
          title: exam.title,
          subject: exam.subject,
          durationMinutes: exam.durationMinutes,
          totalMarks: exam.totalMarks,
          maxTabSwitches: exam.maxTabSwitches || 5,
          totalQuestions: questions.length,
          status: exam.status || 'Live',
        },
      })
      .then((backendAttempt) => {
        if (backendAttempt?.id) {
          backendAttemptIdRef.current = backendAttempt.id;
          socketService.emit('exam:join', { attemptId: backendAttempt.id });
        }
      })
      .catch(() => {});

    setHasEnteredExam(true);
  };

  if (entryBlockedReason && !hasEnteredExam && !terminatedScreen) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-tce-surface p-6">
        <div className="bg-white border border-tce-border rounded-lg shadow-elevated p-6 max-w-md w-full text-center space-y-4">
          <img src={tceEmblem} alt="TCE Emblem" className="w-12 h-12 object-contain mx-auto" />
          <h2 className="text-base font-heading font-bold text-tce-maroon">
            Examination Access Restricted
          </h2>
          <p className="text-xs text-tce-charcoal leading-relaxed">{entryBlockedReason}</p>
          <button
            type="button"
            onClick={() => navigate('/student', { replace: true })}
            className="px-4 py-2 rounded text-xs font-semibold bg-tce-blue text-white hover:bg-tce-blue-dark"
          >
            Return to Student Dashboard
          </button>
        </div>
      </div>
    );
  }

  // Exact Termination Notice (Section 3)
  if (terminatedScreen) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-tce-surface p-6">
        <div className="bg-white border-2 border-tce-maroon rounded-lg shadow-elevated p-7 max-w-lg w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-tce-maroon-tint text-tce-maroon flex items-center justify-center mx-auto">
            <ShieldX className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-heading font-bold text-tce-maroon uppercase">
            YOUR EXAMINATION HAS BEEN TERMINATED.
          </h2>
          <p className="text-sm font-medium text-tce-charcoal">
            You have exceeded the maximum allowed tab switching limit.
          </p>
          <p className="text-xs text-tce-muted">
            Please contact the examination administrator for reattempt permission.
          </p>
          <div className="bg-tce-surface border border-tce-border rounded p-3 text-xs text-tce-muted space-y-1">
            <p>
              <strong className="text-tce-charcoal">Detected Tab Switches:</strong>{' '}
              {terminatedScreen.tabSwitchCount} (Maximum allowed: {maxTabSwitches})
            </p>
            <p>Your last valid answers have been saved.</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() =>
                navigate(`/student/results/${terminatedScreen.resultId}`, { replace: true })
              }
              className="px-4 py-2 rounded text-xs font-semibold bg-tce-blue text-white hover:bg-tce-blue-dark"
            >
              View Terminated Attempt Record
            </button>
            <button
              type="button"
              onClick={() => navigate('/student', { replace: true })}
              className="px-4 py-2 rounded text-xs font-semibold border border-tce-border bg-white text-tce-charcoal hover:bg-gray-50"
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Mandatory Fullscreen Gate
  if (!hasEnteredExam) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-tce-surface p-6">
        <div className="bg-white border border-tce-border rounded-lg shadow-elevated max-w-lg w-full overflow-hidden">
          <div className="px-6 py-4 bg-tce-blue-dark text-white flex items-center gap-3">
            <img
              src={tceEmblem}
              alt="TCE Emblem"
              className="w-10 h-10 object-contain bg-white rounded p-0.5 shrink-0"
            />
            <div>
              <p className="text-[11px] uppercase tracking-wider text-blue-200 font-semibold">
                Thiagarajar College of Engineering
              </p>
              <h1 className="text-sm font-heading font-bold">{exam.title}</h1>
            </div>
          </div>

          <div className="p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-tce-maroon">
              <Maximize className="w-5 h-5 shrink-0" />
              <h2 className="text-base font-heading font-bold">FULLSCREEN MODE REQUIRED</h2>
            </div>

            <p className="text-sm text-tce-charcoal leading-relaxed">
              You must attend this examination in fullscreen mode. Leaving the examination screen
              will be recorded.
            </p>

            <div className="bg-tce-surface border border-tce-border rounded p-3.5 text-xs text-tce-muted space-y-1">
              <p>
                • Candidate: <strong className="text-tce-charcoal">{user?.name}</strong> (
                {user?.registerNumber})
              </p>
              <p>
                • Duration:{' '}
                <strong className="text-tce-charcoal">
                  {latestAttempt?.reattemptDurationMinutes || exam.durationMinutes} minutes
                </strong>{' '}
                • Questions: <strong className="text-tce-charcoal">{questions.length}</strong>
              </p>
              <p>
                • Tab Switching Limit:{' '}
                <strong className="text-tce-maroon">
                  Maximum {exam.maxTabSwitches || 5} allowed
                </strong>{' '}
                (6th switch terminates session automatically)
              </p>
            </div>

            {fullscreenError && (
              <div className="p-3 rounded bg-tce-maroon-tint border border-red-200 text-xs text-tce-maroon">
                {fullscreenError}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => navigate('/student')}
                className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded text-xs font-medium border border-tce-border text-tce-charcoal hover:bg-gray-50"
              >
                Back to Dashboard
              </button>
              <button
                type="button"
                onClick={handleEnableFullscreenAndStart}
                className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded text-xs font-heading font-bold bg-tce-maroon hover:bg-tce-maroon-dark text-white"
              >
                <Maximize className="w-4 h-4" />
                ENABLE FULLSCREEN
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentIndex];
  const answeredCount = Object.keys(answers).filter((k) => Boolean(answers[k])).length;
  const reviewCount = Object.keys(markedReview).filter((k) => Boolean(markedReview[k])).length;
  const unansweredCount = Math.max(0, questions.length - answeredCount);

  const getPaletteButtonClass = (q, idx) => {
    const isCurrent = idx === currentIndex;
    const isAns = Boolean(answers[q.id]);
    const isRev = Boolean(markedReview[q.id]);
    let base = 'bg-white border-tce-border text-tce-charcoal hover:bg-tce-surface';
    if (isRev && isAns) base = 'bg-tce-purple text-white border-tce-purple';
    else if (isRev) base = 'bg-tce-purple-tint text-tce-purple border-tce-purple font-bold';
    else if (isAns) base = 'bg-tce-green text-white border-tce-green';
    return `${base} ${isCurrent ? 'ring-2 ring-tce-maroon ring-offset-1' : ''}`;
  };

  return (
    <div className="h-dvh w-full overflow-hidden flex flex-col bg-tce-surface select-none">
      {/* Top Bar — Timer & Switches stay pinned cleanly on mobile & desktop */}
      <header className="min-h-[3.5rem] bg-white border-b border-tce-border px-3 sm:px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <img src={tceEmblem} alt="TCE Emblem" className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0" />
          <div className="min-w-0">
            <h1 className="text-xs lg:text-sm font-heading font-bold text-tce-charcoal truncate">
              {exam.title}
            </h1>
            <p className="text-[11px] text-tce-muted truncate">
              {user?.name} ({user?.registerNumber || 'Not Provided'}) • {answeredCount}/{questions.length}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <div
            className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-semibold ${
              tabSwitchCount >= maxTabSwitches
                ? 'bg-tce-maroon-tint border-red-300 text-tce-maroon'
                : tabSwitchCount > 0
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-tce-surface border-tce-border text-tce-charcoal'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Tab Switches:</span>
            <span>
              {tabSwitchCount}/{maxTabSwitches}
            </span>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded font-mono text-xs lg:text-sm font-bold border ${
              isUrgent
                ? 'bg-tce-maroon text-white border-tce-maroon animate-pulse'
                : isCritical
                ? 'bg-amber-50 text-amber-800 border-amber-300'
                : 'bg-tce-blue text-white border-tce-blue'
            }`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>{formatDurationSeconds(secondsLeft)}</span>
          </div>

          <button
            type="button"
            onClick={() => setMobilePaletteOpen((v) => !v)}
            className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-tce-border bg-white text-xs font-semibold text-tce-charcoal hover:bg-tce-surface"
            aria-label="Toggle Question Palette"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-tce-blue" />
            <span className="hidden xs:inline">Palette</span>
          </button>
        </div>
      </header>

      {submissionError && (
        <div className="px-3 sm:px-4 py-2 bg-tce-maroon-tint border-b border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs text-tce-maroon">
          <span>{submissionError}</span>
          <button
            type="button"
            onClick={handleNormalSubmit}
            className="px-3 py-1 rounded bg-tce-maroon text-white font-semibold"
          >
            Retry Submit
          </button>
        </div>
      )}

      {/* Main Question & Palette */}
      <div className="flex-1 min-h-0 overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 p-2.5 sm:p-4 relative">
        <div className="lg:col-span-8 xl:col-span-9 min-h-0 flex flex-col justify-between gap-2.5 sm:gap-3">
          <div className="flex-1 overflow-y-auto pr-0.5 sm:pr-1">
            {questions.length === 0 ? (
              <div className="bg-white border border-tce-border rounded-md p-6 sm:p-8 text-center text-sm text-tce-muted">
                No questions available for this examination.
              </div>
            ) : (
              <QuestionCard
                question={currentQuestion}
                index={currentIndex}
                total={questions.length}
                selectedOption={answers[currentQuestion.id]}
                isMarkedForReview={Boolean(markedReview[currentQuestion.id])}
                disabled={isSubmitting || isFinalized}
                onSelectOption={(qid, opt) =>
                  setAnswers((prev) => ({ ...prev, [qid]: opt }))
                }
                onToggleReview={(qid) =>
                  setMarkedReview((prev) => ({ ...prev, [qid]: !prev[qid] }))
                }
                onClearResponse={(qid) =>
                  setAnswers((prev) => {
                    const copy = { ...prev };
                    delete copy[qid];
                    return copy;
                  })
                }
              />
            )}
          </div>

          <div className="bg-white border border-tce-border rounded-md shadow-card px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] text-tce-muted hidden sm:inline">
              Question {currentIndex + 1} of {questions.length} • Auto-saved
            </span>

            <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
              <button
                type="button"
                disabled={currentIndex === 0 || isSubmitting || isFinalized}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="min-h-[40px] inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded text-xs font-semibold border border-tce-border bg-white hover:bg-tce-surface disabled:opacity-40"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Previous
              </button>

              <div className="flex items-center gap-2">
                {currentIndex < questions.length - 1 && (
                  <button
                    type="button"
                    disabled={isSubmitting || isFinalized}
                    onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1 px-3.5 py-1.5 rounded text-xs font-semibold bg-tce-blue hover:bg-tce-blue-dark text-white disabled:opacity-40"
                  >
                    Next
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  disabled={isSubmitting || isFinalized}
                  onClick={() => setConfirmSubmitOpen(true)}
                  className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-1.5 rounded text-xs font-semibold bg-tce-maroon hover:bg-tce-maroon-dark text-white disabled:opacity-60 ${
                    currentIndex < questions.length - 1 ? 'lg:hidden' : ''
                  }`}
                >
                  {isSubmitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  {isSubmitting ? 'Submitting...' : 'Submit Exam'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Overlay Backdrop for Palette */}
        {mobilePaletteOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/40 lg:hidden"
            onClick={() => setMobilePaletteOpen(false)}
          />
        )}

        <aside
          className={`${
            mobilePaletteOpen
              ? 'fixed inset-y-0 right-0 z-40 w-72 max-w-[88vw] flex'
              : 'hidden lg:flex'
          } lg:static lg:col-span-4 xl:col-span-3 lg:w-auto bg-white border border-tce-border rounded-none lg:rounded-md shadow-elevated lg:shadow-card p-4 flex-col justify-between gap-4 overflow-y-auto`}
        >
          <div className="space-y-3.5">
            <div className="pb-2 border-b border-tce-border flex items-center justify-between">
              <h2 className="text-xs font-heading font-bold text-tce-charcoal uppercase">
                Question Palette
              </h2>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-tce-muted">
                  {answeredCount}/{questions.length}
                </span>
                <button
                  type="button"
                  onClick={() => setMobilePaletteOpen(false)}
                  className="lg:hidden p-1 rounded hover:bg-tce-surface text-tce-muted"
                  aria-label="Close palette"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="p-2 rounded bg-emerald-50 border border-emerald-200">
                <span className="font-bold text-tce-green block text-sm">{answeredCount}</span>
                <span className="text-tce-green">Answered</span>
              </div>
              <div className="p-2 rounded bg-tce-surface border border-tce-border">
                <span className="font-bold text-tce-charcoal block text-sm">{unansweredCount}</span>
                <span className="text-tce-muted">Unanswered</span>
              </div>
              <div className="p-2 rounded bg-tce-purple-tint border border-purple-200">
                <span className="font-bold text-tce-purple block text-sm">{reviewCount}</span>
                <span className="text-tce-purple">Review</span>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => (
                <button
                  key={q.id}
                  type="button"
                  disabled={isSubmitting || isFinalized}
                  onClick={() => {
                    setCurrentIndex(idx);
                    setMobilePaletteOpen(false);
                  }}
                  className={`h-10 lg:h-9 rounded border text-xs font-mono font-semibold ${getPaletteButtonClass(
                    q,
                    idx
                  )}`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-tce-border">
            <div className="p-2.5 rounded bg-tce-surface border border-tce-border text-[10px] text-tce-muted leading-snug">
              Fullscreen Exits: <strong>{fullscreenExitCount}</strong>. Tab switches above{' '}
              <strong>{maxTabSwitches}</strong> terminate the attempt.
            </div>
            <button
              type="button"
              disabled={isSubmitting || isFinalized}
              onClick={() => {
                setMobilePaletteOpen(false);
                setConfirmSubmitOpen(true);
              }}
              className="w-full min-h-[42px] py-2.5 rounded text-xs font-heading font-bold bg-tce-maroon hover:bg-tce-maroon-dark text-white flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              {isSubmitting ? 'Submitting Examination...' : 'Submit Exam'}
            </button>
          </div>
        </aside>
      </div>

      {/* Mandatory Fullscreen Re-entry Blocking Overlay if exited mid-exam */}
      {!isFullscreen && !terminatedScreen && !isFinalized && !isSubmitting && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4">
          <div className="bg-white border-2 border-tce-maroon rounded-lg shadow-elevated max-w-md w-full p-6 text-center space-y-4">
            <ShieldAlert className="w-8 h-8 text-tce-maroon mx-auto" />
            <h3 className="text-base font-heading font-bold text-tce-maroon">
              Fullscreen Mode Exited
            </h3>
            <p className="text-xs text-tce-charcoal leading-relaxed">
              Your fullscreen exit has been recorded (Total exits: {fullscreenExitCount}). You must
              return to fullscreen mode to continue attending this examination.
            </p>
            <button
              type="button"
              onClick={enterFullscreen}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded text-xs font-heading font-bold bg-tce-maroon hover:bg-tce-maroon-dark text-white"
            >
              <Maximize className="w-4 h-4" />
              Return to Fullscreen Mode
            </button>
          </div>
        </div>
      )}

      {/* Warning Modal (1/5 .. 5/5) */}
      <WarningModal warning={activeWarning} onAcknowledge={dismissWarning} />

      {/* Submit Confirmation Modal */}
      <ConfirmationModal
        isOpen={confirmSubmitOpen}
        title="Confirm Examination Submission"
        message={
          unansweredCount === 0
            ? 'All questions answered. You can submit your examination. Are you sure you want to submit your examination?'
            : 'You have unanswered questions. Are you sure you want to submit your examination?'
        }
        details={`Answered Questions: ${answeredCount}   •   Unanswered Questions: ${unansweredCount}   •   Marked for Review: ${reviewCount}`}
        confirmLabel="Confirm & Submit Exam"
        onCancel={() => setConfirmSubmitOpen(false)}
        onConfirm={() => {
          setConfirmSubmitOpen(false);
          handleNormalSubmit();
        }}
      />
    </div>
  );
}
