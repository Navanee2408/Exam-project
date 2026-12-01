import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Award,
  CheckCircle2,
  Download,
  Edit2,
  Eye,
  FilePlus2,
  Play,
  Search,
  Square,
  X,
  XCircle,
} from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import ConfirmationModal from '../../components/ConfirmationModal';
import { useExamPortal } from '../../context/ExamPortalContext';
import { useToast } from '../../context/ToastContext';
import { formatDateShort, formatTime12h } from '../../utils/dateUtils';
import { validateExamReadyToPublish } from '../../utils/validation';
import { generateCompleteExamResultsPDF } from '../../utils/pdfGenerator';

const STATUS_TABS = ['All', 'Draft', 'Published', 'Live', 'Completed', 'Cancelled'];

export default function ManageExams() {
  const {
    exams,
    results,
    getExamQuestionsOrdered,
    publishExam,
    startExam,
    endExam,
    cancelExam,
  } = useExamPortal();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [confirmAction, setConfirmAction] = useState(null);
  const [previewExam, setPreviewExam] = useState(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exams.filter((ex) => {
      const matchStatus = statusFilter === 'All' || ex.status === statusFilter;
      const matchSearch =
        !q ||
        ex.title.toLowerCase().includes(q) ||
        ex.subject.toLowerCase().includes(q) ||
        ex.code?.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [exams, statusFilter, search]);

  const executeConfirmAction = () => {
    if (!confirmAction) return;
    const { type, exam } = confirmAction;

    if (type === 'publish' || type === 'start') {
      const attached = getExamQuestionsOrdered(exam.id);
      const check = validateExamReadyToPublish(exam.totalMarks, attached);
      if (!check.ready) {
        addToast({
          title: 'Validation Required',
          message: check.message,
          type: 'error',
        });
        setConfirmAction(null);
        return;
      }
    }

    if (type === 'publish') {
      publishExam(exam.id);
      addToast({
        title: 'Exam Published',
        message: `${exam.title} is now Published and visible to all authenticated students as WAITING FOR EXAMINATION.`,
        type: 'success',
      });
    } else if (type === 'start') {
      startExam(exam.id);
      addToast({
        title: 'Examination Started (LIVE)',
        message: `${exam.title} is now LIVE for all authenticated students.`,
        type: 'success',
      });
    } else if (type === 'end') {
      endExam(exam.id);
      addToast({
        title: 'Examination Ended',
        message: `${exam.title} has been marked Completed.`,
        type: 'info',
      });
    } else if (type === 'cancel') {
      cancelExam(exam.id);
      addToast({
        title: 'Examination Cancelled',
        message: `${exam.title} has been cancelled.`,
        type: 'warning',
      });
    }

    setConfirmAction(null);
  };

  const handleDownloadExamPDF = async (exam) => {
    const examResults = results.filter((r) => r.examId === exam.id);
    if (examResults.length === 0) {
      addToast({
        title: 'No Results Yet',
        message: 'No student attempts or results recorded for this examination yet.',
        type: 'warning',
      });
      return;
    }
    await generateCompleteExamResultsPDF({ exam, examResults });
    addToast({
      title: 'PDF Report Downloaded',
      message: `Complete results PDF generated for ${exam.title}.`,
      type: 'success',
    });
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-tce-border rounded-md shadow-card p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                statusFilter === tab
                  ? 'bg-tce-blue text-white'
                  : 'text-tce-charcoal hover:bg-tce-surface'
              }`}
            >
              {tab === 'All' ? 'All Exams' : `${tab} Exams`}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-tce-muted absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search exam title or subject..."
              className="pl-8 pr-3 py-1.5 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue w-52"
            />
          </div>
          <Link
            to="/admin/create-exam"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-tce-maroon hover:bg-tce-maroon-dark text-white"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            Create Exam
          </Link>
        </div>
      </div>

      <div className="bg-white border border-tce-border rounded-md shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-tce-surface border-b border-tce-border text-[11px] font-heading font-semibold text-tce-muted uppercase">
                <th className="py-2.5 px-3">Examination</th>
                <th className="py-2.5 px-3">Subject</th>
                <th className="py-2.5 px-3">Schedule</th>
                <th className="py-2.5 px-3 text-center">Questions / Marks</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Exam Controls &amp; Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-tce-border">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-tce-muted">
                    No examinations match the selected filter.
                  </td>
                </tr>
              ) : (
                filtered.map((ex) => {
                  const attached = getExamQuestionsOrdered(ex.id);
                  const sumMarks = attached.reduce((s, q) => s + Number(q.marks || 0), 0);
                  return (
                    <tr key={ex.id} className="hover:bg-tce-surface/50">
                      <td className="py-2.5 px-3">
                        {ex.code && (
                          <span className="text-[10px] font-mono text-tce-blue font-semibold">
                            {ex.code}
                          </span>
                        )}
                        <p className="font-semibold text-tce-charcoal">{ex.title}</p>
                      </td>
                      <td className="py-2.5 px-3 text-tce-charcoal">{ex.subject}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <p>{formatDateShort(ex.examDate)}</p>
                        <p className="text-[11px] text-tce-muted">
                          {formatTime12h(ex.startTime)} – {formatTime12h(ex.endTime)} ({ex.durationMinutes}m)
                        </p>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono whitespace-nowrap">
                        {attached.length} Qs • {sumMarks}/{ex.totalMarks} M
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusBadge status={ex.status} showDot={ex.status === 'Live'} />
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {ex.status === 'Draft' && (
                            <button
                              type="button"
                              onClick={() => setConfirmAction({ type: 'publish', exam: ex })}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-tce-blue hover:bg-tce-blue-dark text-white"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Publish Exam
                            </button>
                          )}
                          {ex.status === 'Published' && (
                            <button
                              type="button"
                              onClick={() => setConfirmAction({ type: 'start', exam: ex })}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-tce-green hover:bg-emerald-800 text-white"
                            >
                              <Play className="w-3 h-3" />
                              Start Exam
                            </button>
                          )}
                          {ex.status === 'Live' && (
                            <button
                              type="button"
                              onClick={() => setConfirmAction({ type: 'end', exam: ex })}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-tce-maroon hover:bg-tce-maroon-dark text-white"
                            >
                              <Square className="w-3 h-3" />
                              End Exam
                            </button>
                          )}
                          {(ex.status === 'Draft' || ex.status === 'Published') && (
                            <button
                              type="button"
                              onClick={() => setConfirmAction({ type: 'cancel', exam: ex })}
                              className="p-1.5 rounded border border-tce-border hover:bg-tce-maroon-tint text-tce-maroon"
                              title="Cancel Exam"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => navigate(`/admin/create-exam?edit=${ex.id}`)}
                            className="p-1.5 rounded border border-tce-border hover:bg-tce-surface text-tce-charcoal"
                            title="Edit Exam & Questions"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewExam(ex)}
                            className="p-1.5 rounded border border-tce-border hover:bg-tce-blue-tint text-tce-blue"
                            title="Preview Paper"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/monitoring?examId=${ex.id}`)}
                            className="p-1.5 rounded border border-tce-border hover:bg-tce-blue-tint text-tce-blue"
                            title="View Live Students"
                          >
                            <Activity className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/results?examId=${ex.id}`)}
                            className="p-1.5 rounded border border-tce-border hover:bg-tce-blue-tint text-tce-blue"
                            title="View Results"
                          >
                            <Award className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadExamPDF(ex)}
                            className="p-1.5 rounded border border-tce-border hover:bg-tce-maroon-tint text-tce-maroon"
                            title="Download Complete Results PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {previewExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="bg-white border border-tce-border rounded-lg shadow-elevated max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3 bg-tce-surface border-b border-tce-border flex items-center justify-between">
              <div>
                <h3 className="text-sm font-heading font-bold text-tce-charcoal">
                  {previewExam.title}
                </h3>
                <p className="text-[11px] text-tce-muted">
                  {previewExam.subject} • {previewExam.durationMinutes} mins • Max Marks:{' '}
                  {previewExam.totalMarks} • Max Tab Switches: {previewExam.maxTabSwitches || 5}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewExam(null)}
                className="text-tce-muted hover:text-tce-charcoal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
              {getExamQuestionsOrdered(previewExam.id).length === 0 ? (
                <p className="text-tce-muted text-center py-6">No questions attached yet.</p>
              ) : (
                getExamQuestionsOrdered(previewExam.id).map((q, idx) => (
                  <div key={q.id} className="border border-tce-border rounded p-3 space-y-1.5">
                    <p className="font-semibold text-tce-charcoal">
                      Q{idx + 1}. {q.questionText}{' '}
                      <span className="text-tce-muted font-normal">(+{q.marks}m)</span>
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {['A', 'B', 'C', 'D'].map((k) => (
                        <div
                          key={k}
                          className={`px-2 py-1 rounded border ${
                            q.correctOption === k
                              ? 'bg-emerald-50 border-tce-green text-tce-green font-semibold'
                              : 'bg-tce-surface border-tce-border'
                          }`}
                        >
                          {k}. {q.options[k]}
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'publish'
            ? 'Publish Examination?'
            : confirmAction?.type === 'start'
            ? 'Start Examination (Go LIVE)?'
            : confirmAction?.type === 'end'
            ? 'End Examination?'
            : 'Cancel Examination?'
        }
        message={
          confirmAction?.type === 'publish'
            ? `Publish "${confirmAction?.exam?.title}"? All authenticated students will see WAITING FOR EXAMINATION until you manually click START EXAM.`
            : confirmAction?.type === 'start'
            ? `Starting "${confirmAction?.exam?.title}" will make the exam LIVE immediately for all authenticated students.`
            : confirmAction?.type === 'end'
            ? `Ending "${confirmAction?.exam?.title}" will close the exam for all candidates.`
            : `Cancel "${confirmAction?.exam?.title}"?`
        }
        confirmLabel={
          confirmAction?.type === 'publish'
            ? 'Publish Exam'
            : confirmAction?.type === 'start'
            ? 'Start Exam'
            : confirmAction?.type === 'end'
            ? 'End Exam'
            : 'Cancel Exam'
        }
        variant={
          confirmAction?.type === 'publish' || confirmAction?.type === 'start' ? 'blue' : 'maroon'
        }
        onCancel={() => setConfirmAction(null)}
        onConfirm={executeConfirmAction}
      />
    </div>
  );
}
