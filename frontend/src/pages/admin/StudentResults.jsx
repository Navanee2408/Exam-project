import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpDown,
  Download,
  Eye,
  FileDown,
  Loader2,
  Printer,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import ResultPDF from '../../components/ResultPDF';
import { useExamPortal } from '../../context/ExamPortalContext';
import { useToast } from '../../context/ToastContext';
import { adminService } from '../../services/adminService';
import { exportToCSV } from '../../utils/csvExport';
import { formatDateTime } from '../../utils/dateUtils';
import { generateCompleteExamResultsPDF } from '../../utils/pdfGenerator';
import {
  matchesExamIdentifier,
  mergeExamsWithBackend,
  mergeResultsWithBackend,
} from '../../utils/resultMerge';

export default function StudentResults() {
  const [searchParams] = useSearchParams();
  const paramExamId = searchParams.get('examId') || 'ALL';

  const { results: localResults, exams: localExams } = useExamPortal();
  const { addToast } = useToast();

  const [backendExams, setBackendExams] = useState([]);
  const [backendResults, setBackendResults] = useState([]);
  const [registerDirectory, setRegisterDirectory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [examFilter, setExamFilter] = useState(paramExamId);
  const [resultFilter, setResultFilter] = useState('ALL'); // ALL | PASS | FAIL
  const [attemptStatusFilter, setAttemptStatusFilter] = useState('ALL'); // ALL | SUBMITTED | TERMINATED
  const [sortMarks, setSortMarks] = useState('none'); // none | desc | asc
  const [selectedResult, setSelectedResult] = useState(null);

  useEffect(() => {
    setExamFilter(paramExamId);
  }, [paramExamId]);

  const fetchBackendResults = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [resultsPayload, dirPayload] = await Promise.all([
        adminService.getResults({ limit: 200 }),
        adminService.getStudentRegisterDirectory().catch(() => null),
      ]);
      setBackendExams(resultsPayload?.exams || []);
      setBackendResults(resultsPayload?.results || []);
      if (dirPayload) setRegisterDirectory(dirPayload);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Unable to fetch latest examination results from server.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBackendResults();
  }, [fetchBackendResults]);

  const allExams = useMemo(
    () => mergeExamsWithBackend(backendExams, localExams),
    [backendExams, localExams]
  );

  const resolvedResults = useMemo(
    () =>
      mergeResultsWithBackend({
        backendResults,
        localResults,
        registerDirectory,
      }),
    [backendResults, localResults, registerDirectory]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = resolvedResults.filter((r) => {
      const matchExam = matchesExamIdentifier(r, examFilter, allExams);
      const matchedExam = allExams.find((ex) => matchesExamIdentifier(r, ex.id, [ex]));
      const passFailEnabled =
        typeof r.passFailEnabled === 'boolean'
          ? r.passFailEnabled
          : Boolean(matchedExam?.passFailEnabled);
      const isPass = passFailEnabled && r.attemptStatus !== 'TERMINATED' && r.passed === true;
      const isFail =
        r.attemptStatus === 'TERMINATED' || (passFailEnabled && r.passed === false);
      const matchResult =
        resultFilter === 'ALL' ||
        (resultFilter === 'PASS' && isPass) ||
        (resultFilter === 'FAIL' && isFail);
      const matchAttemptStatus =
        attemptStatusFilter === 'ALL' || (r.attemptStatus || 'SUBMITTED') === attemptStatusFilter;
      const matchSearch =
        !q ||
        (r.studentName || '').toLowerCase().includes(q) ||
        (r.registerNumber || '').toLowerCase().includes(q) ||
        (r.email || '').toLowerCase().includes(q);
      return matchExam && matchResult && matchAttemptStatus && matchSearch;
    });

    if (sortMarks === 'desc') {
      return [...list].sort(
        (a, b) => Number(b.obtainedMarks ?? -1) - Number(a.obtainedMarks ?? -1)
      );
    }
    if (sortMarks === 'asc') {
      return [...list].sort(
        (a, b) => Number(a.obtainedMarks ?? -1) - Number(b.obtainedMarks ?? -1)
      );
    }
    return list;
  }, [resolvedResults, allExams, search, examFilter, resultFilter, attemptStatusFilter, sortMarks]);

  const selectedExamObj = useMemo(() => {
    if (examFilter !== 'ALL') {
      return (
        allExams.find(
          (e) =>
            String(e.id) === String(examFilter) ||
            String(e.mongoId || '') === String(examFilter) ||
            String(e.externalId || '') === String(examFilter)
        ) || null
      );
    }
    return (
      allExams.find((e) =>
        resolvedResults.some((r) => matchesExamIdentifier(r, e.id, allExams))
      ) || allExams[0]
    );
  }, [examFilter, allExams, resolvedResults]);

  const handleDownloadCompletePDF = async () => {
    if (!selectedExamObj) {
      addToast({
        title: 'No Examination Selected',
        message: 'Select an examination to download its complete results PDF.',
        type: 'warning',
      });
      return;
    }

    let freshResults = resolvedResults;
    try {
      const [resultsPayload, dirPayload] = await Promise.all([
        adminService.getResults({ limit: 200 }),
        adminService.getStudentRegisterDirectory().catch(() => registerDirectory),
      ]);
      if (resultsPayload) {
        setBackendExams(resultsPayload.exams || []);
        setBackendResults(resultsPayload.results || []);
      }
      if (dirPayload) setRegisterDirectory(dirPayload);
      freshResults = mergeResultsWithBackend({
        backendResults: resultsPayload?.results || backendResults,
        localResults,
        registerDirectory: dirPayload || registerDirectory,
      });
    } catch {
      // fall back to currently loaded resolvedResults
    }

    const examResults = freshResults.filter((r) =>
      matchesExamIdentifier(r, selectedExamObj.id, allExams)
    );
    if (examResults.length === 0) {
      addToast({
        title: 'No Results Available',
        message: 'Select an examination that has at least one student result record.',
        type: 'warning',
      });
      return;
    }
    await generateCompleteExamResultsPDF({ exam: selectedExamObj, examResults });
    addToast({
      title: 'Exam Report PDF Downloaded',
      message: `Complete results report generated for ${selectedExamObj.title}.`,
      type: 'success',
    });
  };

  const handleExportCSV = () => {
    const headers = [
      'S.No',
      'Register Number',
      'Student Name',
      'Email',
      'Correct',
      'Wrong',
      'Unanswered',
      'Marks',
      'Percentage',
      'Result',
      'Attempt Status',
      'Submission Time',
    ];
    const rows = filtered.map((r, idx) => {
      const matchedExam = allExams.find((ex) => matchesExamIdentifier(r, ex.id, [ex]));
      const passFailEnabled =
        typeof r.passFailEnabled === 'boolean'
          ? r.passFailEnabled
          : Boolean(matchedExam?.passFailEnabled);
      return [
        idx + 1,
        r.registerNumber,
        r.studentName,
        r.email,
        r.correctAnswers ?? '—',
        r.wrongAnswers ?? '—',
        r.unansweredQuestions ?? '—',
        r.obtainedMarks !== null && r.obtainedMarks !== undefined
          ? `${r.obtainedMarks} / ${r.maxMarks}`
          : `${r.answeredQuestionCount ?? 0} / ${r.totalQuestions ?? 0} ans`,
        r.percentage !== null && r.percentage !== undefined ? `${r.percentage}%` : '—',
        r.attemptStatus === 'TERMINATED'
          ? 'TERMINATED'
          : !passFailEnabled
          ? 'Not Evaluated'
          : r.passed === true
          ? 'PASS'
          : r.passed === false
          ? 'FAIL'
          : 'SUBMITTED',
        r.attemptStatus || 'SUBMITTED',
        formatDateTime(r.submittedAt),
      ];
    });
    exportToCSV('tce_exam_results.csv', headers, rows);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-tce-border rounded-md shadow-card p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3 no-print">
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
          <div className="relative w-full sm:w-48">
            <Search className="w-3.5 h-3.5 text-tce-muted absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, reg no, email..."
              className="pl-8 pr-3 py-1.5 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue w-full"
            />
          </div>

          <select
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value)}
            aria-label="Filter by Examination"
            className="px-2.5 py-1.5 text-xs border border-tce-border rounded bg-white w-full sm:max-w-[220px]"
          >
            <option value="ALL">All Examinations</option>
            {allExams.map((ex) => (
              <option key={ex.id || ex.mongoId} value={ex.id}>
                {ex.title}
              </option>
            ))}
          </select>

          <select
            value={resultFilter}
            onChange={(e) => setResultFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-tce-border rounded bg-white"
          >
            <option value="ALL">All Results</option>
            <option value="PASS">PASS</option>
            <option value="FAIL">FAIL</option>
          </select>

          <select
            value={attemptStatusFilter}
            onChange={(e) => setAttemptStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-tce-border rounded bg-white"
          >
            <option value="ALL">All Attempt Statuses</option>
            <option value="SUBMITTED">SUBMITTED</option>
            <option value="TERMINATED">TERMINATED</option>
          </select>

          <button
            type="button"
            onClick={() =>
              setSortMarks((s) => (s === 'none' ? 'desc' : s === 'desc' ? 'asc' : 'none'))
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium border border-tce-border bg-tce-surface hover:bg-white text-tce-charcoal"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-tce-blue" />
            Marks: {sortMarks === 'desc' ? 'High→Low' : sortMarks === 'asc' ? 'Low→High' : 'Default'}
          </button>

          <button
            type="button"
            onClick={fetchBackendResults}
            disabled={loading}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium border border-tce-border bg-white hover:bg-tce-surface text-tce-charcoal disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-tce-blue ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadCompletePDF}
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-semibold bg-tce-maroon hover:bg-tce-maroon-dark text-white"
          >
            <FileDown className="w-3.5 h-3.5 shrink-0" />
            <span>DOWNLOAD COMPLETE EXAM RESULTS PDF</span>
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-tce-blue hover:bg-tce-blue-dark text-white"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border border-tce-border bg-white hover:bg-tce-surface text-tce-charcoal"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            Print
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded border border-red-200 bg-tce-maroon-tint text-xs text-tce-maroon flex items-center gap-2 no-print">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Exact Requested Columns Table */}
      <div className="bg-white border border-tce-border rounded-md shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-tce-surface border-b border-tce-border text-[11px] font-heading font-semibold text-tce-muted uppercase">
                <th className="py-2.5 px-2.5">S.No</th>
                <th className="py-2.5 px-2.5">Register Number</th>
                <th className="py-2.5 px-2.5">Student Name</th>
                <th className="py-2.5 px-2.5">Email</th>
                <th className="py-2.5 px-2.5 text-center">Correct</th>
                <th className="py-2.5 px-2.5 text-center">Wrong</th>
                <th className="py-2.5 px-2.5 text-center">Unanswered</th>
                <th className="py-2.5 px-2.5 text-center">Marks</th>
                <th className="py-2.5 px-2.5 text-center">Percentage</th>
                <th className="py-2.5 px-2.5">Result</th>
                <th className="py-2.5 px-2.5">Attempt Status</th>
                <th className="py-2.5 px-2.5 text-right no-print">Individual PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-tce-border">
              {loading && filtered.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-8 text-center text-tce-muted">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-tce-blue" />
                      Loading student examination results...
                    </span>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-8 text-center text-tce-muted">
                    No student results match your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((r, idx) => {
                  const matchedExam = allExams.find((ex) => matchesExamIdentifier(r, ex.id, [ex]));
                  const passFailEnabled =
                    typeof r.passFailEnabled === 'boolean'
                      ? r.passFailEnabled
                      : Boolean(matchedExam?.passFailEnabled);
                  const outcome =
                    r.attemptStatus === 'TERMINATED'
                      ? 'TERMINATED'
                      : !passFailEnabled
                      ? 'Not Evaluated'
                      : r.passed === true
                      ? 'PASS'
                      : r.passed === false
                      ? 'FAIL'
                      : 'SUBMITTED';
                  return (
                    <tr key={`${r.id}-${r.backendAttemptId || idx}`} className="hover:bg-tce-surface/50">
                      <td className="py-2.5 px-2.5 font-mono text-tce-muted">{idx + 1}</td>
                      <td className="py-2.5 px-2.5 font-mono font-semibold text-tce-blue">
                        {r.registerNumber}
                      </td>
                      <td className="py-2.5 px-2.5 font-semibold text-tce-charcoal whitespace-nowrap">
                        {r.studentName}
                      </td>
                      <td className="py-2.5 px-2.5 text-tce-muted max-w-[180px] truncate">
                        {r.email}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-mono text-tce-green font-semibold">
                        {r.correctAnswers ?? '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-mono text-tce-maroon font-semibold">
                        {r.wrongAnswers ?? '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-mono">
                        {r.unansweredQuestions ?? '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-mono font-semibold whitespace-nowrap">
                        {r.obtainedMarks !== null && r.obtainedMarks !== undefined
                          ? `${r.obtainedMarks} / ${r.maxMarks}`
                          : `${r.answeredQuestionCount ?? 0} / ${r.totalQuestions ?? 0} ans`}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-mono">
                        {r.percentage !== null && r.percentage !== undefined
                          ? `${r.percentage}%`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-2.5">
                        <StatusBadge status={outcome} />
                      </td>
                      <td className="py-2.5 px-2.5">
                        <StatusBadge status={r.attemptStatus || 'SUBMITTED'} />
                      </td>
                      <td className="py-2.5 px-2.5 text-right no-print">
                        <button
                          type="button"
                          onClick={() => setSelectedResult(r)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium bg-tce-blue-tint text-tce-blue hover:bg-blue-100 whitespace-nowrap"
                        >
                          <Eye className="w-3 h-3" />
                          View / PDF
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4">
          <div className="bg-tce-surface border border-tce-border rounded-lg shadow-elevated max-w-4xl w-full max-h-[92dvh] flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-3 bg-white border-b border-tce-border flex items-center justify-between gap-2 no-print">
              <h3 className="text-xs sm:text-sm font-heading font-bold text-tce-charcoal truncate">
                Candidate Result — {selectedResult.studentName} ({selectedResult.registerNumber})
              </h3>
              <button
                type="button"
                onClick={() => setSelectedResult(null)}
                className="p-1 text-tce-muted hover:text-tce-charcoal shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 sm:p-5">
              <ResultPDF result={selectedResult} isAdminView />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
