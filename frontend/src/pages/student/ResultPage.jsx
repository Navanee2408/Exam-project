import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Award } from 'lucide-react';
import ResultPDF from '../../components/ResultPDF';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useExamPortal } from '../../context/ExamPortalContext';
import { studentService } from '../../services/studentService';
import { formatDateTime } from '../../utils/dateUtils';
import { formatRegisterNumber } from '../../utils/pdfGenerator';
import { mergeResultsWithBackend } from '../../utils/resultMerge';

export default function ResultPage() {
  const { resultId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { results } = useExamPortal();
  const [backendResults, setBackendResults] = useState([]);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    const ownLocal = results.filter(
      (r) => r.studentId === user.id || r.email === user.email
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
            passed: Boolean(r.passed),
            attemptStatus: r.attemptStatus || 'SUBMITTED',
          })
          .catch(() => null)
      )
    ).finally(() => {
      studentService
        .getResults()
        .then((rows) => {
          if (active && Array.isArray(rows)) setBackendResults(rows);
        })
        .catch(() => {});
    });
    return () => {
      active = false;
    };
  }, [user, results]);

  const studentResults = useMemo(() => {
    const localOwn = results.filter(
      (r) => r.studentId === user?.id || r.email === user?.email
    );
    return mergeResultsWithBackend({
      backendResults,
      localResults: localOwn,
    });
  }, [backendResults, results, user]);

  const activeResult = useMemo(() => {
    const found = resultId
      ? studentResults.find((r) => r.id === resultId || r.backendAttemptId === resultId) ||
        results.find((r) => r.id === resultId)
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
  }, [resultId, results, studentResults, user]);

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
                  {r.examTitle} ({r.percentage}%)
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Quick Summary Strip */}
      <div className="bg-white border border-tce-border rounded-md shadow-card px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2.5">
          <StatusBadge
            status={activeResult.attemptStatus === 'TERMINATED' ? 'TERMINATED' : activeResult.passed ? 'Pass' : 'Fail'}
          />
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
    </div>
  );
}
