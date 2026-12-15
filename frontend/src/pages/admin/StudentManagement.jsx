import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import StatCard from '../../components/StatCard';
import ConfirmationModal from '../../components/ConfirmationModal';
import { useToast } from '../../context/ToastContext';
import { adminService } from '../../services/adminService';
import { formatDateShort, formatDateTime } from '../../utils/dateUtils';

export default function StudentManagement() {
  const { addToast } = useToast();

  const [students, setStudents] = useState([]);
  const [counts, setCounts] = useState({
    totalRegisteredStudents: 0,
    activeStudentsCount: 0,
    inactiveStudentsCount: 0,
  });
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedDetail, setSelectedDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [confirmToggle, setConfirmToggle] = useState(null);
  const [togglingId, setTogglingId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminService.getStudents({
        search: debouncedSearch,
        status: statusFilter,
        page,
        limit: 10,
      });
      setStudents(data.students || []);
      setCounts(
        data.counts || {
          totalRegisteredStudents: 0,
          activeStudentsCount: 0,
          inactiveStudentsCount: 0,
        }
      );
      setPagination(data.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 });
    } catch (err) {
      setError(
        err?.response?.data?.message || err?.message || 'Unable to load registered students.'
      );
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, page]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  const handleViewStudent = async (student) => {
    setDetailLoading(true);
    setSelectedDetail({ student, attempts: [] });
    try {
      const data = await adminService.getStudentById(student.id);
      setSelectedDetail(data);
    } catch (err) {
      addToast({
        title: 'Unable to Load Profile',
        message: err?.response?.data?.message || err?.message || 'Failed to fetch student details.',
        type: 'error',
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleConfirmStatusToggle = async () => {
    if (!confirmToggle) return;
    const target = confirmToggle;
    const nextActive = !target.active;
    setTogglingId(target.id);
    try {
      const res = await adminService.updateStudentStatus(target.id, nextActive);
      addToast({
        title: nextActive ? 'Student Activated' : 'Student Deactivated',
        message: res.message || `${target.name} status updated.`,
        type: 'success',
      });
      if (selectedDetail?.student?.id === target.id) {
        setSelectedDetail((prev) => (prev ? { ...prev, student: res.student } : prev));
      }
      await fetchStudents();
    } catch (err) {
      addToast({
        title: 'Status Update Failed',
        message: err?.response?.data?.message || err?.message || 'Could not update student status.',
        type: 'error',
      });
    } finally {
      setTogglingId(null);
      setConfirmToggle(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatCard
          title="Total Registered Students"
          value={counts.totalRegisteredStudents}
          icon={Users}
          accent="blue"
        />
        <StatCard
          title="Active Student Accounts"
          value={counts.activeStudentsCount}
          icon={UserCheck}
          accent="green"
        />
        <StatCard
          title="Deactivated Accounts"
          value={counts.inactiveStudentsCount}
          icon={UserX}
          accent="maroon"
        />
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-tce-border rounded-md shadow-card p-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-tce-muted absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search student name or email..."
              className="pl-8 pr-3 py-1.5 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue w-full"
              aria-label="Search students"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1.5 text-xs border border-tce-border rounded bg-white w-full sm:w-auto"
            aria-label="Filter by student status"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Deactivated Only</option>
          </select>
        </div>

        <button
          type="button"
          onClick={fetchStudents}
          disabled={loading}
          className="w-full sm:w-auto min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border border-tce-border bg-white hover:bg-tce-surface text-tce-charcoal disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-tce-blue ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 rounded border border-red-200 bg-tce-maroon-tint text-xs text-tce-maroon flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Students Table */}
      <div className="bg-white border border-tce-border rounded-md shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-tce-surface border-b border-tce-border text-[11px] font-heading font-semibold text-tce-muted uppercase">
                <th className="py-2.5 px-3">Student Name</th>
                <th className="py-2.5 px-3">Student Email</th>
                <th className="py-2.5 px-3">Register No.</th>
                <th className="py-2.5 px-3">Profile Status</th>
                <th className="py-2.5 px-3">Registered On</th>
                <th className="py-2.5 px-3">Last Login</th>
                <th className="py-2.5 px-3">Account Status</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-tce-border">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-tce-muted">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-tce-blue" />
                      Loading registered TCE students...
                    </span>
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-tce-muted">
                    No Google-registered student accounts match the current filter.
                  </td>
                </tr>
              ) : (
                students.map((student) => (
                  <tr key={student.id} className="hover:bg-tce-surface/60">
                    <td className="py-2.5 px-3 font-semibold text-tce-charcoal whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        {student.avatarUrl ? (
                          <img
                            src={student.avatarUrl}
                            alt={student.name}
                            className="w-6 h-6 rounded-full object-cover border border-tce-border"
                          />
                        ) : (
                          <span className="w-6 h-6 rounded-full bg-tce-blue-tint text-tce-blue text-[10px] font-bold flex items-center justify-center shrink-0">
                            {student.avatarInitials || student.name?.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <span>{student.name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-tce-muted">{student.email}</td>
                    <td className="py-2.5 px-3 font-mono text-tce-blue">
                      {student.registerNumber ? (
                        student.registerNumber
                      ) : (
                        <span className="font-sans text-tce-muted italic">Not Provided</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                          student.registerNumber
                            ? 'bg-tce-blue-tint text-tce-blue'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {student.registerNumber ? 'Completed' : 'Pending Reg. No.'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-tce-muted whitespace-nowrap">
                      {student.createdAt ? formatDateShort(student.createdAt) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-tce-muted whitespace-nowrap">
                      {student.lastLoginAt ? formatDateTime(student.lastLoginAt) : '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          student.active
                            ? 'bg-emerald-50 text-tce-green border border-emerald-200'
                            : 'bg-tce-maroon-tint text-tce-maroon border border-red-200'
                        }`}
                      >
                        {student.active ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleViewStudent(student)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-tce-border bg-white hover:bg-tce-blue-tint text-tce-blue font-medium"
                        >
                          <Eye className="w-3 h-3" />
                          Profile
                        </button>
                        <button
                          type="button"
                          disabled={togglingId === student.id}
                          onClick={() => setConfirmToggle(student)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold text-white transition-colors disabled:opacity-60 ${
                            student.active
                              ? 'bg-tce-maroon hover:bg-tce-maroon-dark'
                              : 'bg-tce-green hover:bg-emerald-800'
                          }`}
                        >
                          {student.active ? (
                            <>
                              <UserX className="w-3 h-3" />
                              Deactivate
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              Activate
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-2.5 bg-tce-surface border-t border-tce-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-tce-muted">
          <span>
            Showing {students.length} of {pagination.total} student records
          </span>
          <div className="inline-flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1 rounded border border-tce-border bg-white hover:bg-gray-50 disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-medium text-tce-charcoal">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              className="p-1 rounded border border-tce-border bg-white hover:bg-gray-50 disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Individual Student Profile Modal */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-tce-border rounded-md shadow-elevated w-full max-w-lg overflow-hidden">
            <div className="px-4 py-3 bg-tce-surface border-b border-tce-border flex items-center justify-between">
              <h3 className="text-sm font-heading font-bold text-tce-charcoal">
                Student Profile &amp; Attempt Summary
              </h3>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="p-1 rounded hover:bg-gray-200 text-tce-muted"
                aria-label="Close student profile"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3 bg-tce-surface/70 p-3 rounded border border-tce-border">
                <div>
                  <span className="text-[10px] uppercase text-tce-muted block">Name</span>
                  <span className="font-semibold text-tce-charcoal">
                    {selectedDetail.student.name}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-tce-muted block">Register Number</span>
                  <span className="font-mono text-tce-blue">
                    {selectedDetail.student.registerNumber || 'Not Provided'}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-[10px] uppercase text-tce-muted block">College Email</span>
                  <span className="text-tce-charcoal">{selectedDetail.student.email}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-tce-muted block">Created At</span>
                  <span>
                    {selectedDetail.student.createdAt
                      ? formatDateTime(selectedDetail.student.createdAt)
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-tce-muted block">Last Login</span>
                  <span>
                    {selectedDetail.student.lastLoginAt
                      ? formatDateTime(selectedDetail.student.lastLoginAt)
                      : '—'}
                  </span>
                </div>
              </div>

              <div>
                <h4 className="text-[11px] font-heading font-bold text-tce-charcoal uppercase mb-2">
                  Recorded Examination Attempts
                </h4>
                {detailLoading ? (
                  <div className="py-4 text-center text-tce-muted">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-1.5" />
                    Loading attempt history...
                  </div>
                ) : !selectedDetail.attempts?.length ? (
                  <p className="py-3 text-tce-muted">No examination attempts recorded yet.</p>
                ) : (
                  <div className="divide-y divide-tce-border border border-tce-border rounded">
                    {selectedDetail.attempts.map((att) => (
                      <div key={att.id} className="p-2.5 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-tce-charcoal">{att.examTitle}</p>
                          <p className="text-[11px] text-tce-muted">
                            Attempt #{att.attemptNumber} • Answered {att.answeredQuestionCount}/
                            {att.totalQuestionCount} • Tab Switches: {att.tabSwitchCount}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-tce-surface border border-tce-border text-[11px] font-semibold">
                          {att.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={Boolean(confirmToggle)}
        title={confirmToggle?.active ? 'Deactivate Student Account?' : 'Activate Student Account?'}
        message={
          confirmToggle?.active
            ? `Deactivate ${confirmToggle?.name} (${confirmToggle?.email})? They will be blocked from signing in or taking examinations until reactivated.`
            : `Reactivate ${confirmToggle?.name} (${confirmToggle?.email})?`
        }
        confirmLabel={confirmToggle?.active ? 'Deactivate' : 'Activate'}
        variant={confirmToggle?.active ? 'maroon' : 'blue'}
        onCancel={() => setConfirmToggle(null)}
        onConfirm={handleConfirmStatusToggle}
      />
    </div>
  );
}
