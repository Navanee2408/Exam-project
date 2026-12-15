import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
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
import { useToast } from '../../context/ToastContext';
import { adminService } from '../../services/adminService';
import { socketService } from '../../services/socketService';
import { formatDateTime, formatTime12h } from '../../utils/dateUtils';

export default function ExamMonitoring() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [activeTab, setActiveTab] = useState('live'); // 'live' | 'terminated'
  const [examFilter, setExamFilter] = useState(searchParams.get('examId') || 'ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [summary, setSummary] = useState({
    totalRegisteredStudents: 0,
    startedCount: 0,
    notStartedCount: 0,
    currentlyWritingCount: 0,
    submittedCount: 0,
    terminatedCount: 0,
  });
  const [examSummaries, setExamSummaries] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [lastUpdated, setLastUpdated] = useState(() => new Date().toISOString());

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reattemptModal, setReattemptModal] = useState(null);
  const [reattemptDuration, setReattemptDuration] = useState(45);
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchMonitoring = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminService.getMonitoringOverview({
        examId: examFilter,
        status: activeTab === 'terminated' ? 'Terminated' : statusFilter,
        search: debouncedSearch,
        page: 1,
        limit: 50,
      });
      setSummary(
        data.summary || {
          totalRegisteredStudents: 0,
          startedCount: 0,
          notStartedCount: 0,
          currentlyWritingCount: 0,
          submittedCount: 0,
          terminatedCount: 0,
        }
      );
      setExamSummaries(data.examSummaries || []);
      setAttempts(data.attempts || []);
      setLastUpdated(data.lastUpdatedAt || new Date().toISOString());
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Unable to load real-time exam monitoring data.'
      );
    } finally {
      setLoading(false);
    }
  }, [examFilter, activeTab, statusFilter, debouncedSearch]);

  useEffect(() => {
    fetchMonitoring();
  }, [fetchMonitoring]);

  // Real-time Socket.IO subscription for live participation updates
  useEffect(() => {
    const unsubUpdate = socketService.on('monitoring:attempt_updated', () => {
      fetchMonitoring();
    });
    const unsubAlert = socketService.on('monitoring:alert', (alert) => {
      if (alert?.title) {
        addToast({
          title: alert.title,
          message: alert.message || '',
          type: alert.type === 'ATTEMPT_TERMINATED' ? 'warning' : 'info',
          dedupKey: `mon-${alert.type}-${alert.timestamp}`,
        });
      }
      fetchMonitoring();
    });

    return () => {
      unsubUpdate();
      unsubAlert();
    };
  }, [fetchMonitoring, addToast]);

  const terminatedAttempts = useMemo(
    () => attempts.filter((a) => a.status === 'Terminated'),
    [attempts]
  );

  const openApproveModal = (attempt) => {
    setReattemptDuration(attempt.reattemptDurationMinutes || 45);
    setReattemptModal({ action: 'approve', attempt });
  };

  const handleConfirmReattemptAction = async () => {
    if (!reattemptModal) return;
    setActionBusy(true);
    try {
      if (reattemptModal.action === 'approve') {
        await adminService.approveReattempt(reattemptModal.attempt.id, Number(reattemptDuration));
        addToast({
          title: 'Retry Approved',
          message: `${reattemptModal.attempt.studentName} can now start a fresh attempt.`,
          type: 'success',
        });
      } else {
        await adminService.rejectReattempt(reattemptModal.attempt.id);
        addToast({
          title: 'Retry Rejected',
          message: `Retry rejected for ${reattemptModal.attempt.studentName}.`,
          type: 'info',
        });
      }
      setReattemptModal(null);
      await fetchMonitoring();
    } catch (err) {
      addToast({
        title: 'Action Failed',
        message: err?.response?.data?.message || err?.message || 'Unable to process retry action.',
        type: 'error',
      });
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Participation KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard
          title="Registered Students"
          value={summary.totalRegisteredStudents}
          icon={Users}
          accent="blue"
        />
        <StatCard title="Started Exam" value={summary.startedCount} icon={Activity} accent="blue" />
        <StatCard
          title="Not Started"
          value={summary.notStartedCount}
          icon={Clock}
          accent="amber"
        />
        <StatCard
          title="Currently Writing"
          value={summary.currentlyWritingCount}
          icon={Activity}
          accent="green"
        />
        <StatCard
          title="Submitted"
          value={summary.submittedCount}
          icon={CheckCircle2}
          accent="blue"
        />
        <StatCard
          title="Terminated"
          value={summary.terminatedCount}
          icon={ShieldX}
          accent="maroon"
        />
      </div>

      {/* Exam-wise Participation Overview */}
      {examSummaries.length > 0 && (
        <div className="bg-white border border-tce-border rounded-md shadow-card overflow-hidden">
          <div className="px-4 py-2 bg-tce-surface border-b border-tce-border flex items-center justify-between">
            <h2 className="text-xs font-heading font-bold text-tce-charcoal uppercase tracking-wide">
              Exam Participation Summary (Attempt-Verified)
            </h2>
            <span className="text-[11px] text-tce-muted">
              Only active attempt records count as currently writing
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-white border-b border-tce-border text-[11px] font-heading font-semibold text-tce-muted uppercase">
                  <th className="py-2 px-3">Exam Name</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-center">Registered</th>
                  <th className="py-2 px-3 text-center">Started</th>
                  <th className="py-2 px-3 text-center">Not Started</th>
                  <th className="py-2 px-3 text-center">Writing</th>
                  <th className="py-2 px-3 text-center">Submitted</th>
                  <th className="py-2 px-3 text-center">Terminated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-tce-border">
                {examSummaries.map((ex) => (
                  <tr
                    key={ex.examId}
                    onClick={() => setExamFilter(ex.examId)}
                    className={`cursor-pointer hover:bg-tce-surface/60 ${
                      examFilter === ex.examId ? 'bg-tce-blue-tint/40' : ''
                    }`}
                  >
                    <td className="py-2 px-3 font-semibold text-tce-charcoal">
                      {ex.title}{' '}
                      <span className="text-[11px] font-normal text-tce-muted">
                        ({ex.subject})
                      </span>
                    </td>
                    <td className="py-2 px-3">
                      <StatusBadge status={ex.status} />
                    </td>
                    <td className="py-2 px-3 text-center font-mono">{ex.totalRegisteredStudents}</td>
                    <td className="py-2 px-3 text-center font-mono text-tce-blue font-semibold">
                      {ex.startedCount}
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-tce-muted">
                      {ex.notStartedCount}
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-tce-green font-semibold">
                      {ex.currentlyWritingCount}
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-tce-blue">
                      {ex.submittedCount}
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-tce-maroon font-semibold">
                      {ex.terminatedCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="bg-white border border-tce-border rounded-md shadow-card p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className={`min-h-[36px] px-3 py-1.5 rounded text-xs font-heading font-semibold transition-colors ${
              activeTab === 'live'
                ? 'bg-tce-blue text-white'
                : 'bg-tce-surface text-tce-charcoal hover:bg-gray-200'
            }`}
          >
            Attempt Records ({attempts.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('terminated')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-heading font-semibold transition-colors ${
              activeTab === 'terminated'
                ? 'bg-tce-maroon text-white'
                : 'bg-tce-maroon-tint text-tce-maroon hover:bg-red-100'
            }`}
          >
            <ShieldX className="w-3.5 h-3.5" />
            TERMINATED STUDENTS ({summary.terminatedCount})
          </button>

          <select
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value)}
            className="w-full sm:w-auto px-2.5 py-1.5 text-xs border border-tce-border rounded bg-white sm:max-w-[240px] font-medium"
            aria-label="Select Examination"
          >
            <option value="ALL">All Examinations</option>
            {examSummaries.map((ex) => (
              <option key={ex.examId} value={ex.examId}>
                {ex.title} ({ex.status})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
          <div className="relative w-full sm:w-48">
            <Search className="w-3.5 h-3.5 text-tce-muted absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, reg no, email..."
              className="pl-8 pr-3 py-1.5 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue w-full"
            />
          </div>

          {activeTab === 'live' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-tce-border rounded bg-white"
              aria-label="Filter by attempt status"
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
            onClick={fetchMonitoring}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border border-tce-border bg-white hover:bg-tce-surface text-tce-charcoal disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-tce-blue ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <span className="text-[11px] text-tce-muted whitespace-nowrap">
            Updated: {formatTime12h(lastUpdated)}
          </span>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded border border-red-200 bg-tce-maroon-tint text-xs text-tce-maroon flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && attempts.length === 0 ? (
        <div className="bg-white border border-tce-border rounded-md shadow-card py-12 text-center text-xs text-tce-muted">
          <Loader2 className="w-4 h-4 animate-spin inline mr-2 text-tce-blue" />
          Loading live attempt monitoring records...
        </div>
      ) : activeTab === 'live' ? (
        <MonitoringTable
          sessions={attempts}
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
                      <td className="py-2.5 px-3 font-mono text-tce-blue">
                        {a.registerNumber || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-tce-muted max-w-[160px] truncate">
                        {a.studentEmail}
                      </td>
                      <td className="py-2.5 px-3 max-w-[180px] truncate">{a.examName}</td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-tce-maroon">
                        {a.tabSwitchCount}
                      </td>
                      <td className="py-2.5 px-3 text-tce-muted whitespace-nowrap">
                        {a.terminatedAt ? formatDateTime(a.terminatedAt) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-tce-charcoal max-w-[180px] truncate">
                        {a.terminationReason || 'Exceeded tab switching limit'}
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
                          {a.reattemptStatus !== 'Approved' && a.reattemptStatus !== 'Used' && (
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
          reattemptModal?.action === 'approve' ? 'Approve Student Retry?' : 'Reject Student Retry?'
        }
        message={
          reattemptModal?.action === 'approve'
            ? `Approve a new attempt for ${reattemptModal?.attempt?.studentName} (${
                reattemptModal?.attempt?.registerNumber || reattemptModal?.attempt?.studentEmail
              })?`
            : `Reject retry request for ${reattemptModal?.attempt?.studentName}?`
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
                max="240"
                value={reattemptDuration}
                onChange={(e) => setReattemptDuration(e.target.value)}
                className="w-20 px-2 py-1 border border-tce-border rounded bg-white text-tce-charcoal font-mono"
              />
            </div>
          ) : null
        }
        confirmLabel={
          actionBusy
            ? 'Processing...'
            : reattemptModal?.action === 'approve'
            ? 'APPROVE RETRY'
            : 'REJECT RETRY'
        }
        variant={reattemptModal?.action === 'approve' ? 'blue' : 'maroon'}
        onCancel={() => !actionBusy && setReattemptModal(null)}
        onConfirm={handleConfirmReattemptAction}
      />
    </div>
  );
}
