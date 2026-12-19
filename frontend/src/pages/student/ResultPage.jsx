import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Award, CheckCircle2, Clock } from 'lucide-react';
import ResultPDF from '../../components/ResultPDF';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useExamPortal } from '../../context/ExamPortalContext';
import { USE_MOCK_API } from '../../services/apiClient';
import { studentService } from '../../services/studentService';
import { formatDateTime } from '../../utils/dateUtils';
import { formatRegisterNumber } from '../../utils/pdfGenerator';
import { matchesExamIdentifier, mergeResultsWithBackend } from '../../utils/resultMerge';

function sanitizeStudentFacingResult(
  resultRow,
  examsList = [],
  { backendVerified = true, backendFailed = false } = {}
) {
  if (!resultRow) return null;
  const matchedExam = examsList.find((ex) => matchesExamIdentifier(resultRow, ex.id, [ex]));
  const passFailEnabled =
    typeof resultRow.passFailEnabled === 'boolean'
      ? resultRow.passFailEnabled
      : Boolean(matchedExam?.passFailEnabled);

  const isPublished = USE_MOCK_API
    ? Boolean(matchedExam ? matchedExam.resultsPublished : resultRow.resultsPublished)
    : Boolean(
        !backendFailed &&
          backendVerified &&
          resultRow._fromBackend &&
          (matchedExam ? matchedExam.resultsPublished : resultRow.resultsPublished)
      );

  if (!isPublished) {
    return {
      id: resultRow.id,
      backendAttemptId: resultRow.backendAttemptId || null,
      attemptId: resultRow.attemptId || null,
      attemptNumber: resultRow.attemptNumber || 1,
      studentId: resultRow.studentId,
      studentName: resultRow.studentName,
      registerNumber: resultRow.registerNumber,
      email: resultRow.email,
      examId: resultRow.examId,
      examMongoId: resultRow.examMongoId,
      examExternalId: resultRow.examExternalId,
      examCode: resultRow.examCode || matchedExam?.code || '',
      examTitle: resultRow.examTitle,
      subject: resultRow.subject,
      examDate: resultRow.examDate,
      attemptStatus: resultRow.attemptStatus || 'SUBMITTED',
      submittedAt: resultRow.submittedAt,
      resultsPublished: false,
      passFailEnabled,
      statusMessage:
        resultRow.statusMessage ||
        'Your examination has been submitted successfully. Results will be announced by the examination administrator.',
    };
  }

  return {
    ...resultRow,
    resultsPublished: true,
    passFailEnabled,
    passingMarks:
      resultRow.passingMarks !== undefined
        ? resultRow.passingMarks
        : passFailEnabled
        ? matchedExam?.passingMarks ?? null
        : null,
    passed: passFailEnabled ? resultRow.passed : null,
  };
}

export default function ResultPage() {
  const { resultId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { results, exams } = useExamPortal();
  const [backendResults, setBackendResults] = useState([]);
  const [backendResultsLoaded, setBackendResultsLoaded] = useState(USE_MOCK_API);
  const [backendResultsError, setBackendResultsError] = useState(false);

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
    return merged.map((r) =>
      sanitizeStudentFacingResult(r, exams, {
        backendVerified: backendResultsLoaded,
        backendFailed: backendResultsError,
      })
    );
  }, [backendResults, backendResultsLoaded, backendResultsError, results, exams, user]);

  const activeResult = useMemo(() => {
    const found = resultId
      ? studentResults.find((r) => r.id === resultId || r.backendAttemptId === resultId) ||
        studentResults.find((r) => r.examId === resultId)
      : studentResults[0] || null;
    if (!found) return null;
    const isOwnResult = found.studentId === user?.id || found.email === user?.email;
    const currentRegNo = formatRegisterNumber(
      isOwnResult && user?.registerNumber ? user.registerNumber : found.registerNumber
    );
    return {
      ...found,
      registerNumber: currentRegNo,
    };
  }, [resultId, studentResults, user]);

  if (!activeResult) {
    return (
      <div className="bg-white border border-tce-border rounded-md p-8 text-center space-y-3">
        <Award className="w-8 h-8 text-tce-blue/50 mx-auto" />
        <p className="text-sm font-semibold text-tce-charcoal">No Examination Results Available</p>
        <Link
          to="/student"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-tce-blue hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Return to Student Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 no-print">
        <Link
          to="/student"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-tce-blue hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Student Dashboard
        </Link>

        {studentResults.length > 1 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-tce-muted">Select Result:</span>
            <select
              value={activeResult.id}
              onChange={(e) => navigate(`/student/results/${e.target.value}`)}
              className="px-3 py-1.5 text-xs border border-tce-border rounded bg-white"
            >
              {studentResults.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.examTitle} {r.resultsPublished ? `(${r.percentage}%)` : '(Results Pending)'}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {!activeResult.resultsPublished ? (
        <div className="bg-white border border-tce-border rounded-md shadow-card max-w-2xl mx-auto p-5 sm:p-7 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5 text-tce-green" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-heading font-bold text-tce-charcoal">
                {activeResult.examTitle}
              </h2>
              <p className="text-xs text-tce-charcoal font-medium">
                Your examination has been submitted successfully. Results will be announced by the
                examination administrator.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-tce-surface border border-tce-border rounded p-3.5">
            <p>
              <span className="text-tce-muted">Candidate:</span>{' '}
              <strong className="text-tce-charcoal">{activeResult.studentName}</strong>
            </p>
            <p>
              <span className="text-tce-muted">Register Number:</span>{' '}
              <strong className="font-mono text-tce-charcoal">
                {activeResult.registerNumber}
              </strong>
            </p>
            <p>
              <span className="text-tce-muted">Subject:</span>{' '}
              <span className="text-tce-charcoal">{activeResult.subject}</span>
            </p>
            <p>
              <span className="text-tce-muted">Attempt Status:</span>{' '}
              <StatusBadge status={activeResult.attemptStatus || 'SUBMITTED'} />
            </p>
            <p>
              <span className="text-tce-muted">Submitted At:</span>{' '}
              <span className="text-tce-charcoal">{formatDateTime(activeResult.submittedAt)}</span>
            </p>
            <p className="inline-flex items-center gap-1.5 text-tce-blue font-medium">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Results Hidden — Pending Admin Publication</span>
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Quick Summary Strip */}
          <div className="bg-white border border-tce-border rounded-md shadow-card px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex flex-wrap items-center gap-2.5">
              {activeResult.attemptStatus === 'TERMINATED' ? (
                <StatusBadge status="TERMINATED" />
              ) : activeResult.passFailEnabled ? (
                <StatusBadge status={activeResult.passed ? 'Pass' : 'Fail'} />
              ) : null}
              <StatusBadge status={activeResult.attemptStatus || 'SUBMITTED'} />
              <span className="text-xs font-semibold text-tce-charcoal">
                Attempt #{activeResult.attemptNumber || 1} • Score: {activeResult.obtainedMarks} /{' '}
                {activeResult.maxMarks} ({activeResult.percentage}%)
              </span>
            </div>
            <span className="text-xs text-tce-muted">
              Recorded: {formatDateTime(activeResult.submittedAt)}
            </span>
          </div>

          {/* A4 Result Sheet + PDF Export */}
          <ResultPDF result={activeResult} />
        </>
      )}
    </div>
  );
}
