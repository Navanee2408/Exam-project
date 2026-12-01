import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Eye,
  RefreshCw,
  Search,
  ShieldX,
  Users,
  XCircle,
} from 'lucide-react';
import StatCard from '../../components/StatCard';
import MonitoringTable from '../../components/MonitoringTable';
import StatusBadge from '../../components/StatusBadge';
import ConfirmationModal from '../../components/ConfirmationModal';
import { useExamPortal } from '../../context/ExamPortalContext';
import { formatDateTime, formatTime12h } from '../../utils/dateUtils';

export default function ExamMonitoring() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { attempts, exams, approveReattempt, rejectReattempt } = useExamPortal();

  const defaultExam =
    searchParams.get('examId') ||
    exams.find((e) => e.status === 'Live')?.id ||
    'ALL';

  const [activeTab, setActiveTab] = useState('live'); // 'live' | 'terminated'
  const [examFilter, setExamFilter] = useState(defaultExam);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [lastUpdated, setLastUpdated] = useState(() => new Date().toISOString());

  const [reattemptModal, setReattemptModal] = useState(null);
  const [reattemptDuration, setReattemptDuration] = useState(45);

  const examScopedAttempts = useMemo(() => {
    return attempts.filter((a) => examFilter === 'ALL' || a.examId === examFilter);
  }, [attempts, examFilter]);

  const summary = useMemo(() => {
    const attending = examScopedAttempts.filter((a) =>
      ['Active', 'Warning', 'Final Warning'].includes(a.status)
    ).length;
    const active = examScopedAttempts.filter((a) => a.status === 'Active').length;
    const warning = examScopedAttempts.filter((a) =>
      ['Warning', 'Final Warning'].includes(a.status)
    ).length;
    const terminated = examScopedAttempts.filter((a) => a.status === 'Terminated').length;
    const submitted = examScopedAttempts.filter((a) => a.status === 'Submitted').length;
    return { attending, active, warning, terminated, submitted };
  }, [examScopedAttempts]);

  const liveFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return examScopedAttempts.filter((a) => {
      const effectiveStatus =
        a.status === 'Terminated' && a.reattemptStatus === 'Approved'
          ? 'Reattempt Approved'
          : a.status;

      const matchStatus = statusFilter === 'ALL' || effectiveStatus === statusFilter;
      const matchSearch =
        !q ||
        a.studentName.toLowerCase().includes(q) ||
        a.registerNumber.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [examScopedAttempts, statusFilter, search]);

  const terminatedAttempts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return examScopedAttempts.filter((a) => {
      if (a.status !== 'Terminated') return false;
      return (
        !q ||
        a.studentName.toLowerCase().includes(q) ||
        a.registerNumber.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q)
      );
    });
  }, [examScopedAttempts, search]);

  const openApproveModal = (attempt) => {
    const exam = exams.find((e) => e.id === attempt.examId);
    setReattemptDuration(exam?.durationMinutes || 45);
    setReattemptModal({ action: 'approve', attempt });
  };

  const handleConfirmReattemptAction = () => {
    if (!reattemptModal) return;
    if (reattemptModal.action === 'approve') {
      approveReattempt(reattemptModal.attempt.id, reattemptDuration);
    } else {
      rejectReattempt(reattemptModal.attempt.id);
    }
    setReattemptModal(null);
  };

  return (
    <div className="space-y-4">
      {/* Top Examination Selector & Live Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard title="Total Attending" value={summary.attending} icon={Users} accent="blue" />
        <StatCard title="Active Students" value={summary.active} icon={Activity} accent="green" />
        <StatCard
          title="Warning Students"
          value={summary.warning}
          icon={AlertTriangle}
          accent="amber"
        />
        <StatCard
          title="Terminated"
          value={summary.terminated}
          icon={ShieldX}
          accent="maroon"
        />
        <StatCard
          title="Submitted"
          value={summary.submitted}
          icon={CheckCircle2}
          accent="blue"
        />
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-tce-border rounded-md shadow-card p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className={`px-3 py-1.5 rounded text-xs font-heading font-semibold transition-colors ${
              activeTab === 'live'
                ? 'bg-tce-blue text-white'
                : 'bg-tce-surface text-tce-charcoal hover:bg-gray-200'
            }`}
          >
            Live Students ({liveFiltered.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('terminated')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-heading font-semibold transition-colors ${
              activeTab === 'terminated'
                ? 'bg-tce-maroon text-white'
                : 'bg-tce-maroon-tint text-tce-maroon hover:bg-red-100'
            }`}
          >
            <ShieldX className="w-3.5 h-3.5" />
            TERMINATED STUDENTS ({terminatedAttempts.length})
          </button>

          <select
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-tce-border rounded bg-white max-w-[230px] font-medium"
            aria-label="Select Examination"
          >
            <option value="ALL">All Examinations</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title} ({ex.status})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-tce-muted absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, reg no, email..."
              className="pl-8 pr-3 py-1.5 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue w-48"
            />
          </div>

          {activeTab === 'live' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-tce-border rounded bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="Active">ACTIVE</option>
              <option value="Warning">WARNING</option>
              <option value="Final Warning">FINAL WARNING</option>
              <option value="Terminated">TERMINATED</option>
              <option value="Submitted">SUBMITTED</option>
              <option value="Disconnected">DISCONNECTED</option>
              <option value="Reattempt Approved">REATTEMPT APPROVED</option>
            </select>
          )}

          <button
            type="button"
            onClick={() => setLastUpdated(new Date().toISOString())}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border border-tce-border bg-white hover:bg-tce-surface text-tce-charcoal"
          >
            <RefreshCw className="w-3.5 h-3.5 text-tce-blue" />
            Refresh
          </button>
          <span className="text-[11px] text-tce-muted whitespace-nowrap">
            Updated: {formatTime12h(lastUpdated)}
          </span>
        </div>
      </div>

      {activeTab === 'live' ? (
        <MonitoringTable
          sessions={liveFiltered}
          onViewDetails={(attempt) => navigate(`/admin/monitoring/${attempt.id}`)}
        />
      ) : (
        <div className="bg-white border border-tce-border rounded-md shadow-card overflow-hidden">
          <div className="px-4 py-2.5 bg-tce-maroon-tint/70 border-b border-red-200 flex items-center justify-between">
            <h2 className="text-xs font-heading font-bold text-tce-maroon uppercase tracking-wide">
              TERMINATED STUDENTS — Retry Approval Queue
            </h2>
            <span className="text-[11px] text-tce-maroon">
              Student-specific &amp; exam-specific retry permissions
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-tce-surface border-b border-tce-border text-[11px] font-heading font-semibold text-tce-muted uppercase">
                  <th className="py-2.5 px-3">Student Name</th>
                  <th className="py-2.5 px-3">Register No.</th>
                  <th className="py-2.5 px-3">College Email</th>
                  <th className="py-2.5 px-3">Exam Name</th>
                  <th className="py-2.5 px-3 text-center">Switches</th>
                  <th className="py-2.5 px-3">Termination Time</th>
                  <th className="py-2.5 px-3">Termination Reason</th>
                  <th className="py-2.5 px-3">Reattempt Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-tce-border">
                {terminatedAttempts.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-tce-muted">
                      No terminated student attempts recorded for the selected examination.
                    </td>
                  </tr>
                ) : (
                  terminatedAttempts.map((a) => (
                    <tr
                      key={a.id}
                      onClick={() => navigate(`/admin/monitoring/${a.id}`)}
                      className="hover:bg-tce-surface/60 cursor-pointer"
                    >
                      <td className="py-2.5 px-3 font-semibold text-tce-charcoal whitespace-nowrap">
                        {a.studentName}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-tce-blue">{a.registerNumber}</td>
                      <td className="py-2.5 px-3 text-tce-muted max-w-[160px] truncate">
                        {a.email}
                      </td>
                      <td className="py-2.5 px-3 max-w-[180px] truncate">{a.examName}</td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-tce-maroon">
                        {a.tabSwitchCount}
                      </td>
                      <td className="py-2.5 px-3 text-tce-muted whitespace-nowrap">
                        {formatDateTime(a.terminationTime)}
                      </td>
                      <td className="py-2.5 px-3 text-tce-charcoal max-w-[180px] truncate">
                        {a.terminationReason}
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusBadge
                          status={
                            a.reattemptStatus === 'Approved'
                              ? 'REATTEMPT APPROVED'
                              : a.reattemptStatus === 'Rejected'
                              ? 'REATTEMPT REJECTED'
                              : a.reattemptStatus || 'Pending'
                          }
                        />
                      </td>
                      <td
                        className="py-2.5 px-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/monitoring/${a.id}`)}
                            className="p-1.5 rounded border border-tce-border hover:bg-tce-blue-tint text-tce-blue"
                            title="View Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {a.reattemptStatus !== 'Approved' &&
                            a.reattemptStatus !== 'Used' && (
                              <button
                                type="button"
                                onClick={() => openApproveModal(a)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold bg-tce-green hover:bg-emerald-800 text-white"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                APPROVE RETRY
                              </button>
                            )}
                          {a.reattemptStatus === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => setReattemptModal({ action: 'reject', attempt: a })}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold bg-tce-maroon hover:bg-tce-maroon-dark text-white"
                            >
                              <XCircle className="w-3 h-3" />
                              REJECT RETRY
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={Boolean(reattemptModal)}
        title={
          reattemptModal?.action === 'approve'
            ? 'Approve Student Retry?'
            : 'Reject Student Retry?'
        }
        message={
          reattemptModal?.action === 'approve'
            ? `Approve a new attempt for ${reattemptModal?.attempt?.studentName} (${reattemptModal?.attempt?.registerNumber})? This creates a separate attempt record, resets tab switches to 0, preserves previous answers & termination history, and requires exam password re-entry.`
            : `Reject retry request for ${reattemptModal?.attempt?.studentName}? Status will be set to REATTEMPT REJECTED and entry will remain blocked.`
        }
        details={
          reattemptModal?.action === 'approve' ? (
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="reattempt-dur" className="font-medium text-tce-charcoal">
                Fresh Attempt Duration (minutes):
              </label>
              <input
                id="reattempt-dur"
                type="number"
                min="5"
                value={reattemptDuration}
                onChange={(e) => setReattemptDuration(e.target.value)}
                className="w-20 px-2 py-1 border border-tce-border rounded bg-white text-tce-charcoal font-mono"
              />
            </div>
          ) : null
        }
        confirmLabel={reattemptModal?.action === 'approve' ? 'APPROVE RETRY' : 'REJECT RETRY'}
        variant={reattemptModal?.action === 'approve' ? 'blue' : 'maroon'}
        onCancel={() => setReattemptModal(null)}
        onConfirm={handleConfirmReattemptAction}
      />
    </div>
  );
}
