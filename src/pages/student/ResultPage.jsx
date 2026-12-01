import React, { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Award } from 'lucide-react';
import ResultPDF from '../../components/ResultPDF';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useExamPortal } from '../../context/ExamPortalContext';
import { formatDateTime } from '../../utils/dateUtils';

export default function ResultPage() {
  const { resultId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { results } = useExamPortal();

  const studentResults = useMemo(
    () => results.filter((r) => r.studentId === user?.id || r.email === user?.email),
    [results, user]
  );

  const activeResult = useMemo(() => {
    if (resultId) return results.find((r) => r.id === resultId);
    return studentResults[0] || null;
  }, [resultId, results, studentResults]);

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
