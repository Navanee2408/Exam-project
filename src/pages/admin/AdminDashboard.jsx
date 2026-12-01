import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Award,
  CheckSquare,
  FilePlus2,
  FileText,
  Play,
  Square,
  Users,
} from 'lucide-react';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import ConfirmationModal from '../../components/ConfirmationModal';
import { useExamPortal } from '../../context/ExamPortalContext';
import { useToast } from '../../context/ToastContext';
import { formatDateShort } from '../../utils/dateUtils';
import { validateExamReadyToPublish } from '../../utils/validation';

export default function AdminDashboard() {
  const {
    exams,
    students,
    attempts,
    getExamQuestionsOrdered,
    startExam,
    endExam,
  } = useExamPortal();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [confirmAction, setConfirmAction] = useState(null); // { type: 'start'|'end', exam }

  const liveExamsCount = exams.filter((e) => e.status === 'Live').length;
  const currentlyWritingCount = attempts.filter((a) =>
    ['Active', 'Warning', 'Final Warning'].includes(a.status)
  ).length;

  const handleConfirm = () => {
    if (!confirmAction) return;
    const { type, exam } = confirmAction;
    if (type === 'start') {
      const attached = getExamQuestionsOrdered(exam.id);
      const check = validateExamReadyToPublish(exam.totalMarks, attached);
      if (!check.ready) {
        addToast({
          title: 'Cannot Start Examination',
          message: check.message,
          type: 'error',
        });
        setConfirmAction(null);
        return;
      }
      startExam(exam.id);
      addToast({
        title: 'Examination is Now LIVE',
        message: `${exam.title} is now open for eligible students.`,
        type: 'success',
      });
    } else if (type === 'end') {
      endExam(exam.id);
      addToast({
        title: 'Examination Ended',
        message: `${exam.title} has been closed.`,
        type: 'info',
      });
    }
    setConfirmAction(null);
  };

  return (
    <div className="space-y-4">
      {/* 4 Compact Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Total Students"
          value={students.length}
          subtitle="Registered @student.tce.edu.in"
          icon={Users}
          accent="blue"
        />
        <StatCard
          title="Total Examinations"
          value={exams.length}
          subtitle="Draft, published, live & closed"
          icon={FileText}
          accent="maroon"
        />
        <StatCard
          title="Active Examinations"
          value={liveExamsCount}
          subtitle="Currently LIVE"
          icon={CheckSquare}
          accent="green"
        />
        <StatCard
          title="Currently Writing Exams"
          value={currentlyWritingCount}
          subtitle="Active student sessions"
          icon={Activity}
          accent="maroon"
        />
      </div>

      {/* Compact Examinations Table */}
      <div className="bg-white border border-tce-border rounded-md shadow-card overflow-hidden">
        <div className="px-4 py-3 border-b border-tce-border bg-tce-surface/60 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-heading font-bold text-tce-charcoal uppercase tracking-wide">
              Examinations Overview
            </h2>
            <p className="text-[11px] text-tce-muted">
              Examinations only become LIVE when explicitly started by the administrator.
            </p>
          </div>
          <Link
            to="/admin/create-exam"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-tce-maroon hover:bg-tce-maroon-dark text-white"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            Create Examination
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-tce-surface/40 border-b border-tce-border text-[11px] font-heading font-semibold text-tce-muted uppercase">
                <th className="py-2.5 px-3">Exam Name</th>
                <th className="py-2.5 px-3">Subject</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-tce-border">
              {exams.map((ex) => (
                <tr key={ex.id} className="hover:bg-tce-surface/50">
                  <td className="py-2.5 px-3">
                    <p className="font-semibold text-tce-charcoal">{ex.title}</p>
                    <p className="text-[11px] text-tce-muted">
                      {ex.code} • {ex.durationMinutes} min • {ex.totalMarks} marks
                    </p>
                  </td>
                  <td className="py-2.5 px-3 text-tce-charcoal">{ex.subject}</td>
                  <td className="py-2.5 px-3 text-tce-muted whitespace-nowrap">
                    {formatDateShort(ex.examDate)}
                  </td>
                  <td className="py-2.5 px-3">
                    <StatusBadge status={ex.status} showDot={ex.status === 'Live'} />
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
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
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/monitoring?examId=${ex.id}`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium bg-tce-blue-tint text-tce-blue hover:bg-blue-100"
                      >
                        <Activity className="w-3 h-3" />
                        Monitor
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/results?examId=${ex.id}`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border border-tce-border bg-white hover:bg-tce-surface text-tce-charcoal"
                      >
                        <Award className="w-3 h-3" />
                        Results
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmationModal
        isOpen={Boolean(confirmAction)}
        title={confirmAction?.type === 'start' ? 'Start Examination Now?' : 'End Examination Now?'}
        message={
          confirmAction?.type === 'start'
            ? `Starting "${confirmAction?.exam?.title}" will immediately set its status to LIVE and allow eligible students to enter using the exam password.`
            : `Ending "${confirmAction?.exam?.title}" will close entry for all students and mark the examination as Completed.`
        }
        confirmLabel={confirmAction?.type === 'start' ? 'Start Exam (Go Live)' : 'End Examination'}
        variant={confirmAction?.type === 'start' ? 'blue' : 'maroon'}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleConfirm}
      />
    </div>
  );
}
