import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  UserCheck,
  X,
} from 'lucide-react';
import ExamCard from '../../components/ExamCard';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useExamPortal } from '../../context/ExamPortalContext';
import { USE_MOCK_API } from '../../services/apiClient';
import { examService } from '../../services/examService';
import { studentService } from '../../services/studentService';
import { formatDateTime } from '../../utils/dateUtils';
import { matchesExamIdentifier, mergeResultsWithBackend } from '../../utils/resultMerge';

export default function StudentDashboard() {
  const { user } = useAuth();
  const { exams, results, getStudentAttemptsForExam } = useExamPortal();
  const navigate = useNavigate();

  const [backendResults, setBackendResults] = useState([]);
  const [backendResultsLoaded, setBackendResultsLoaded] = useState(USE_MOCK_API);
  const [backendResultsError, setBackendResultsError] = useState(false);
  const [passwordModalExam, setPasswordModalExam] = useState(null);
  const [examPasswordInput, setExamPasswordInput] = useState('');
  const [pwError, setPwError] = useState('');
  const [verifyingPw, setVerifyingPw] = useState(false);

  // Sync any local results lacking backend evaluation scores (safe idempotent backfill) & load DB results
  useEffect(() => {
    if (!user || USE_MOCK_API) return undefined;
    let active = true;
    const ownLocal = results.filter(
      (r) =>
        (r.studentId === user.id || r.email === user.email) &&
        r.obtainedMarks !== undefined &&
        r.obtainedMarks !== null
    );
    Promise.all(
      ownLocal.map((r) =>
        studentService
          .syncResult({
            backendAttemptId: r.backendAttemptId || null,
            examId: r.examId,
            resultRefId: r.id,
            correctAnswers: Number(r.correctAnswers ?? 0),
            wrongAnswers: Number(r.wrongAnswers ?? 0),
            unansweredQuestions: Number(r.unansweredQuestions ?? 0),
            obtainedMarks: Number(r.obtainedMarks ?? 0),
            maxMarks: Number(r.maxMarks ?? 0),
            percentage: Number(r.percentage ?? 0),
            passed: typeof r.passed === 'boolean' ? r.passed : null,
            attemptStatus: r.attemptStatus || 'SUBMITTED',
          })
          .catch(() => null)
      )
    ).finally(() => {
      studentService
        .getResults()
        .then((rows) => {
          if (!active) return;
          setBackendResults(Array.isArray(rows) ? rows : []);
          setBackendResultsLoaded(true);
          setBackendResultsError(false);
        })
        .catch(() => {
          if (!active) return;
          setBackendResultsLoaded(false);
          setBackendResultsError(true);
        });
    });
    return () => {
      active = false;
    };
  }, [user, results]);

  // Every published/live/completed exam is visible to ALL authenticated @student.tce.edu.in students
  const visibleExams = useMemo(() => {
    return exams.filter((ex) => ex.status !== 'Draft' && ex.status !== 'Cancelled');
  }, [exams]);

  const studentResults = useMemo(() => {
    const localOwn = results.filter(
      (r) => r.studentId === user?.id || r.email === user?.email
    );
    const merged = USE_MOCK_API
      ? localOwn
      : mergeResultsWithBackend({
          backendResults,
          localResults: localOwn,
          examsList: exams,
        });
    return merged.map((r) => {
      const matchedExam = exams.find((ex) => matchesExamIdentifier(r, ex.id, [ex]));
      const passFailEnabled =
        typeof r.passFailEnabled === 'boolean'
          ? r.passFailEnabled
          : Boolean(matchedExam?.passFailEnabled);
      const isPublished = USE_MOCK_API
        ? Boolean(matchedExam ? matchedExam.resultsPublished : r.resultsPublished)
        : Boolean(
            !backendResultsError &&
              backendResultsLoaded &&
              r._fromBackend &&
              (matchedExam ? matchedExam.resultsPublished : r.resultsPublished)
          );
      if (!isPublished) {
        return {
          id: r.id,
          backendAttemptId: r.backendAttemptId || null,
          attemptNumber: r.attemptNumber || 1,
          examId: r.examId,
          examTitle: r.examTitle,
          attemptStatus: r.attemptStatus || 'SUBMITTED',
          submittedAt: r.submittedAt,
          resultsPublished: false,
          passFailEnabled,
        };
      }
      return {
        ...r,
        resultsPublished: true,
        passFailEnabled,
        passed: passFailEnabled ? r.passed : null,
      };
    });
  }, [backendResults, backendResultsLoaded, backendResultsError, results, exams, user]);

  const availableExams = useMemo(
    () =>
      visibleExams.filter((ex) => {
        if (ex.status === 'Completed') return false;
        const latest = user ? getStudentAttemptsForExam(user.id, ex.id)[0] : null;
        if (latest?.status === 'Submitted') return false;
        return true;
      }),
    [visibleExams, getStudentAttemptsForExam, user]
  );

  const completedExams = useMemo(
    () =>
      visibleExams.filter((ex) => {
        const latest = user ? getStudentAttemptsForExam(user.id, ex.id)[0] : null;
        return ex.status === 'Completed' || latest?.status === 'Submitted';
      }),
    [visibleExams, getStudentAttemptsForExam, user]
  );

  const openPasswordModal = (exam) => {
    setPasswordModalExam(exam);
    setExamPasswordInput('');
    setPwError('');
  };

  const handleVerifyPassword = async (e) => {
    e.preventDefault();
    if (!passwordModalExam || !user) return;
    setPwError('');
    setVerifyingPw(true);
    try {
      await examService.verifyExamPassword({
        examId: passwordModalExam.id,
        password: examPasswordInput,
      });
      sessionStorage.setItem(
        `tce_verified_exam_${user.id}_${passwordModalExam.id}`,
        'verified'
      );
      const targetId = passwordModalExam.id;
      setPasswordModalExam(null);
      navigate(`/student/exam/${targetId}`);
    } catch (err) {
      setPwError(err.message || 'Invalid Examination Password');
    } finally {
      setVerifyingPw(false);
    }
  };

  const handleViewResult = (exam) => {
    const matched = studentResults.find((r) => r.examId === exam.id);
    if (matched) navigate(`/student/results/${matched.id}`);
    else navigate('/student/results');
  };

  return (
    <div className="space-y-4">
      {/* Compact Student Profile Strip */}
      <div className="bg-white border border-tce-border rounded-md shadow-card p-3.5 sm:p-4 border-l-4 border-l-tce-maroon flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-full bg-tce-blue text-white font-heading font-bold text-sm flex items-center justify-center shrink-0">
            {user?.avatarInitials || user?.name?.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h2 className="text-sm lg:text-base font-heading font-bold text-tce-charcoal truncate">
              {user?.name}
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-tce-muted mt-0.5">
              <span className="font-mono font-semibold text-tce-maroon">
                Reg. No: {user?.registerNumber || 'Not Provided'}
              </span>
              <span className="inline-flex items-center gap-1 break-all sm:break-normal">
                <Mail className="w-3.5 h-3.5 text-tce-blue shrink-0" />
                {user?.email}
              </span>
            </div>
          </div>
        </div>
        <Link
          to="/student/profile"
          className={`w-full sm:w-auto min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border transition-colors shrink-0 ${
            user?.registerNumber
              ? 'bg-tce-surface border-tce-border text-tce-charcoal hover:bg-gray-100'
              : 'bg-tce-maroon-tint border-red-200 text-tce-maroon hover:bg-red-100'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>{user?.registerNumber ? 'Edit Register No.' : 'Add Register Number'}</span>
        </Link>
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 space-y-4">
          <div className="space-y-2.5">
            <h3 className="text-xs font-heading font-bold text-tce-charcoal uppercase tracking-wide">
              Available Examinations ({availableExams.length})
            </h3>
            {availableExams.length === 0 ? (
              <div className="bg-white border border-tce-border rounded-md p-6 text-center text-xs text-tce-muted">
                No published or live examinations available right now.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {availableExams.map((exam) => {
                  const latestAttempt = user
                    ? getStudentAttemptsForExam(user.id, exam.id)[0] || null
                    : null;
                  const hasRes = studentResults.some((r) => r.examId === exam.id);
                  return (
                    <ExamCard
                      key={exam.id}
                      exam={exam}
                      latestAttempt={latestAttempt}
                      hasResult={hasRes}
                      onEnterExam={openPasswordModal}
                      onViewResult={handleViewResult}
                    />
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-heading font-bold text-tce-charcoal uppercase tracking-wide flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-tce-green" />
              Completed Examinations ({completedExams.length})
            </h3>
            {completedExams.length === 0 ? (
              <div className="bg-white border border-tce-border rounded-md p-5 text-center text-xs text-tce-muted">
                No completed examinations yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {completedExams.map((exam) => {
                  const latestAttempt = user
                    ? getStudentAttemptsForExam(user.id, exam.id)[0] || null
                    : null;
                  const hasRes = studentResults.some((r) => r.examId === exam.id);
                  return (
                    <ExamCard
                      key={exam.id}
                      exam={exam}
                      latestAttempt={latestAttempt}
                      hasResult={hasRes}
                      onEnterExam={openPasswordModal}
                      onViewResult={handleViewResult}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Previous Results */}
        <div className="lg:col-span-4 bg-white border border-tce-border rounded-md shadow-card overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-tce-border bg-tce-surface/60 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-tce-maroon" />
              <h3 className="text-xs font-heading font-bold text-tce-charcoal uppercase">
                Previous Results
              </h3>
            </div>
            <button
              type="button"
              onClick={() => navigate('/student/results')}
              className="text-xs font-medium text-tce-blue hover:underline"
            >
              View All
            </button>
          </div>

          <div className="divide-y divide-tce-border flex-1 overflow-y-auto max-h-[420px]">
            {studentResults.length === 0 ? (
              <div className="p-6 text-center text-xs text-tce-muted">
                No examination results recorded yet.
              </div>
            ) : (
              studentResults.map((r) => (
                <div
                  key={r.id}
                  onClick={() => navigate(`/student/results/${r.id}`)}
                  className="p-3.5 hover:bg-tce-surface/70 cursor-pointer transition-colors space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-tce-charcoal leading-snug">
                      {r.examTitle}
                    </p>
                    {!r.resultsPublished ? (
                      <StatusBadge status="Results Hidden" />
                    ) : r.attemptStatus === 'TERMINATED' ? (
                      <StatusBadge status="TERMINATED" />
                    ) : r.passFailEnabled ? (
                      <StatusBadge status={r.passed ? 'PASS' : 'FAIL'} />
                    ) : (
                      <StatusBadge status={r.attemptStatus || 'SUBMITTED'} />
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-tce-muted">
                    {!r.resultsPublished ? (
                      <span>Results will be announced by administrator</span>
                    ) : (
                      <span>
                        Attempt #{r.attemptNumber || 1} •{' '}
                        <strong className="text-tce-charcoal">
                          {r.obtainedMarks}/{r.maxMarks}
                        </strong>{' '}
                        ({r.percentage}%)
                      </span>
                    )}
                    <span>{formatDateTime(r.submittedAt)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Exam Password Verification Modal */}
      {passwordModalExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4">
          <div className="bg-white border border-tce-border rounded-lg shadow-elevated max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-tce-surface border-b border-tce-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-tce-maroon" />
                <h3 className="text-sm font-heading font-bold text-tce-charcoal">
                  Examination Password Verification
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPasswordModalExam(null)}
                className="text-tce-muted hover:text-tce-charcoal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleVerifyPassword} className="p-5 space-y-4">
              <div className="bg-tce-surface border border-tce-border rounded p-3 space-y-1 text-xs">
                <p>
                  <span className="text-tce-muted">Examination:</span>{' '}
                  <strong className="text-tce-charcoal">{passwordModalExam.title}</strong>
                </p>
                <p>
                  <span className="text-tce-muted">Candidate:</span>{' '}
                  <strong className="text-tce-charcoal">
                    {user?.name} ({user?.registerNumber})
                  </strong>
                </p>
              </div>

              {pwError && (
                <div className="p-2.5 rounded bg-tce-maroon-tint border border-red-200 flex items-center gap-2 text-xs text-tce-maroon font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{pwError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-tce-charcoal mb-1">
                  Enter Examination Password
                </label>
                <input
                  type="password"
                  value={examPasswordInput}
                  onChange={(e) => setExamPasswordInput(e.target.value)}
                  placeholder="Enter password provided by invigilator"
                  className="w-full px-3 py-2 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue font-mono"
                  required
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPasswordModalExam(null)}
                  className="px-3.5 py-2 rounded text-xs font-medium border border-tce-border text-tce-charcoal hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={verifyingPw}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-semibold bg-tce-maroon hover:bg-tce-maroon-dark text-white disabled:opacity-60"
                >
                  {verifyingPw && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Enter Examination
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
