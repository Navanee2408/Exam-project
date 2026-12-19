import React from 'react';
import { Download, Printer } from 'lucide-react';
import tceEmblem from '../assets/tce-emblem.png';
import StatusBadge from './StatusBadge';
import { formatDateTime } from '../utils/dateUtils';
import { formatRegisterNumber, generateResultPDF } from '../utils/pdfGenerator';

export default function ResultPDF({ result, isAdminView = false }) {
  if (!result) return null;
  if (!isAdminView && result.resultsPublished === false) {
    return null;
  }

  const isTerminated = result.attemptStatus === 'TERMINATED';
  const passFailEnabled = Boolean(result.passFailEnabled);
  const displayRegisterNumber = formatRegisterNumber(result.registerNumber);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2.5 no-print">
        <button
          type="button"
          onClick={() => window.print()}
          className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded text-xs font-semibold bg-white border border-tce-border text-tce-charcoal hover:bg-gray-50"
        >
          <Printer className="w-3.5 h-3.5 text-tce-blue" />
          Print Result
        </button>
        <button
          type="button"
          onClick={() => generateResultPDF(result)}
          className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded text-xs font-semibold bg-tce-maroon hover:bg-tce-maroon-dark text-white"
        >
          <Download className="w-3.5 h-3.5" />
          Download Result PDF
        </button>
      </div>

      <div className="print-only-sheet bg-white border-2 border-tce-maroon/80 rounded-md shadow-card max-w-3xl mx-auto p-3 sm:p-6 lg:p-8">
        <div className="border border-tce-blue/40 p-3.5 sm:p-5 space-y-4 sm:space-y-5">
          <div className="flex flex-col sm:flex-row items-center gap-3 sm:gap-4 pb-4 border-b-2 border-tce-maroon">
            <img
              src={tceEmblem}
              alt="Thiagarajar College of Engineering Emblem"
              className="w-14 h-14 sm:w-16 sm:h-16 object-contain shrink-0"
            />
            <div className="flex-1 text-center sm:text-left">
              <h2 className="text-sm sm:text-lg font-heading font-extrabold text-tce-maroon tracking-tight">
                THIAGARAJAR COLLEGE OF ENGINEERING
              </h2>
              <p className="text-xs text-tce-muted">
                Madurai - 625 015, Tamil Nadu, India • Academic Project Prototype
              </p>
              <p className="text-xs font-heading font-bold text-tce-blue mt-1 uppercase tracking-wider">
                Online Examination Result Statement
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="bg-tce-surface border border-tce-border rounded p-3.5 space-y-1.5">
              <p className="text-[11px] font-heading font-bold text-tce-blue uppercase">
                Candidate Details
              </p>
              <p>
                <span className="text-tce-muted">Student Name:</span>{' '}
                <strong className="text-tce-charcoal">{result.studentName}</strong>
              </p>
              <p>
                <span className="text-tce-muted">Register Number:</span>{' '}
                <strong className="font-mono text-tce-charcoal">{displayRegisterNumber}</strong>
              </p>
              <p>
                <span className="text-tce-muted">Result Ref ID:</span>{' '}
                <strong className="font-mono text-tce-charcoal">{result.id}</strong>
              </p>
              <p className="break-all sm:break-normal">
                <span className="text-tce-muted">Email:</span>{' '}
                <span className="text-tce-charcoal">{result.email}</span>
              </p>
            </div>

            <div className="bg-tce-surface border border-tce-border rounded p-3.5 space-y-1.5">
              <p className="text-[11px] font-heading font-bold text-tce-blue uppercase">
                Examination &amp; Attempt Details
              </p>
              <p>
                <span className="text-tce-muted">Examination:</span>{' '}
                <strong className="text-tce-charcoal">{result.examTitle}</strong>
              </p>
              <p>
                <span className="text-tce-muted">Attempt #:</span>{' '}
                <strong className="font-mono">{result.attemptNumber || 1}</strong> •{' '}
                <StatusBadge status={result.attemptStatus || 'SUBMITTED'} />
              </p>
              <p>
                <span className="text-tce-muted">Tab Switches:</span>{' '}
                <strong className="font-mono">{result.tabSwitchCount || 0}</strong>
              </p>
              <p>
                <span className="text-tce-muted">Submission Time:</span>{' '}
                <span className="text-tce-charcoal">{formatDateTime(result.submittedAt)}</span>
              </p>
            </div>
          </div>

          <div className="overflow-hidden border border-tce-border rounded">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-tce-blue text-white font-heading">
                  <th className="py-2 px-3 text-left">Evaluation Metric</th>
                  <th className="py-2 px-3 text-right">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-tce-border">
                <tr>
                  <td className="py-2 px-3">Total Questions</td>
                  <td className="py-2 px-3 text-right font-mono font-semibold">
                    {result.totalQuestions}
                  </td>
                </tr>
                <tr className="bg-tce-surface/50">
                  <td className="py-2 px-3">Correct Answers</td>
                  <td className="py-2 px-3 text-right font-mono font-semibold text-tce-green">
                    {result.correctAnswers ?? '—'}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-3">Wrong Answers</td>
                  <td className="py-2 px-3 text-right font-mono font-semibold text-tce-maroon">
                    {result.wrongAnswers ?? '—'}
                  </td>
                </tr>
                <tr className="bg-tce-surface/50">
                  <td className="py-2 px-3">Unanswered</td>
                  <td className="py-2 px-3 text-right font-mono">
                    {result.unansweredQuestions ?? '—'}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-semibold">Obtained Marks</td>
                  <td className="py-2 px-3 text-right font-mono font-bold">
                    {result.obtainedMarks !== null && result.obtainedMarks !== undefined
                      ? `${result.obtainedMarks} / ${result.maxMarks}`
                      : '—'}
                  </td>
                </tr>
                <tr className="bg-tce-surface/50">
                  <td className="py-2 px-3 font-semibold">Percentage</td>
                  <td className="py-2 px-3 text-right font-mono font-bold text-tce-blue">
                    {result.percentage !== null && result.percentage !== undefined
                      ? `${Number(result.percentage).toFixed(2)}%`
                      : '—'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div
            className={`px-4 py-3 rounded border text-center font-heading font-bold text-sm ${
              isTerminated || (passFailEnabled && result.passed === false)
                ? 'bg-tce-maroon-tint border-tce-maroon text-tce-maroon'
                : passFailEnabled && result.passed === true
                ? 'bg-emerald-50 border-tce-green text-tce-green'
                : 'bg-tce-blue-tint border-tce-blue/40 text-tce-blue'
            }`}
          >
            {isTerminated
              ? `ATTEMPT TERMINATED — ${result.terminationReason || 'Session terminated by monitoring policy'}`
              : passFailEnabled && result.passed === true
              ? `FINAL RESULT: PASS (${Number(result.percentage).toFixed(2)}%)`
              : passFailEnabled && result.passed === false
              ? `FINAL RESULT: FAIL (${Number(result.percentage).toFixed(2)}%)`
              : `RECORDED SCORE: ${result.obtainedMarks ?? '—'} / ${result.maxMarks ?? '—'} (${
                  result.percentage !== null && result.percentage !== undefined
                    ? `${Number(result.percentage).toFixed(2)}%`
                    : '—'
                })`}
          </div>

          <div className="pt-3 border-t border-tce-border flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[10px] text-tce-muted">
            <span>Generated on: {formatDateTime(new Date().toISOString())}</span>
            <span>Academic Project Prototype — Not an official TCE examination transcript.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
