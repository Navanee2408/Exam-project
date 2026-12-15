import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Hash,
  Loader2,
  Mail,
  Save,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { studentService } from '../../services/studentService';

const REGISTER_NUMBER_REGEX = /^[A-Za-z0-9]{5,20}$/;

export default function StudentProfile() {
  const { user, updateUser } = useAuth();
  const { addToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [registerNumber, setRegisterNumber] = useState(user?.registerNumber || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    studentService
      .getProfile()
      .then((profile) => {
        if (!active || !profile) return;
        setRegisterNumber(profile.registerNumber || '');
        updateUser(profile);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err?.response?.data?.message || err?.message || 'Unable to load student profile.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [updateUser]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const trimmed = registerNumber.trim();
    if (!trimmed) {
      setError('Register Number is required and cannot be empty.');
      return;
    }

    if (!REGISTER_NUMBER_REGEX.test(trimmed)) {
      setError(
        'Register Number must be 5 to 20 alphanumeric characters with no spaces or symbols (e.g., 22CS001 or 0022101).'
      );
      return;
    }

    setSaving(true);
    try {
      const res = await studentService.updateRegisterNumber(trimmed);
      if (res?.user) {
        updateUser(res.user);
        setRegisterNumber(res.user.registerNumber || '');
      }
      const msg = res?.message || 'Register Number updated successfully.';
      setSuccess(msg);
      addToast({
        title: 'Profile Updated',
        message: msg,
        type: 'success',
      });
    } catch (err) {
      const errMsg =
        err?.response?.data?.message ||
        err?.response?.data?.details?.[0]?.message ||
        err?.message ||
        'Unable to save Register Number.';
      setError(errMsg);
      addToast({
        title: 'Update Failed',
        message: errMsg,
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const isCompleted = Boolean(user?.registerNumber && user.registerNumber.trim());

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="bg-white border border-tce-border rounded-md shadow-card overflow-hidden">
        <div className="px-5 py-3.5 bg-tce-surface border-b border-tce-border flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-heading font-bold text-tce-charcoal">
              Student Profile &amp; Register Number
            </h2>
            <p className="text-[11px] text-tce-muted">
              Verify your Google-authenticated institutional identity and keep your TCE Register Number up to date.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
              user?.active !== false
                ? 'bg-emerald-50 text-tce-green border-emerald-200'
                : 'bg-tce-maroon-tint text-tce-maroon border-red-200'
            }`}
          >
            <ShieldCheck className="w-3 h-3" />
            {user?.active !== false ? 'Account Active' : 'Deactivated'}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {loading ? (
            <div className="py-6 text-center text-xs text-tce-muted">
              <Loader2 className="w-4 h-4 animate-spin inline mr-1.5 text-tce-blue" />
              Loading student profile...
            </div>
          ) : (
            <>
              {error && (
                <div
                  role="alert"
                  className="p-2.5 rounded bg-tce-maroon-tint border border-red-200 text-xs text-tce-maroon flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
              {success && (
                <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200 text-xs text-tce-green flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{success}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-tce-charcoal mb-1">
                    Student Name (Read-Only)
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-tce-muted absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={user?.name || ''}
                      disabled
                      readOnly
                      className="w-full pl-9 pr-3 py-2 text-xs border border-tce-border rounded bg-tce-surface text-tce-muted cursor-not-allowed"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-tce-charcoal mb-1">
                    Institutional Email (Read-Only)
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-tce-muted absolute left-3 top-2.5" />
                    <input
                      type="email"
                      value={user?.email || ''}
                      disabled
                      readOnly
                      className="w-full pl-9 pr-3 py-2 text-xs border border-tce-border rounded bg-tce-surface text-tce-muted cursor-not-allowed"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3 rounded bg-tce-blue-tint/50 border border-blue-200 text-[11px] text-tce-blue">
                Your name and <span className="font-mono">@student.tce.edu.in</span> email are synced from Google OAuth and cannot be modified manually.
              </div>

              <div className="border-t border-tce-border pt-4 space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="student-register-number"
                    className="block text-xs font-semibold text-tce-charcoal"
                  >
                    TCE Register Number
                  </label>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                      isCompleted
                        ? 'bg-emerald-50 text-tce-green'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {isCompleted ? 'Profile Complete' : 'Register Number Required'}
                  </span>
                </div>

                <div className="relative">
                  <Hash className="w-4 h-4 text-tce-muted absolute left-3 top-2.5" />
                  <input
                    id="student-register-number"
                    type="text"
                    value={registerNumber}
                    onChange={(e) => setRegisterNumber(e.target.value)}
                    placeholder="Enter Register Number (e.g., 22CS001 or 0022101)"
                    maxLength={20}
                    className="w-full pl-9 pr-3 py-2 text-xs font-mono border border-tce-border rounded focus:outline-none focus:border-tce-blue"
                  />
                </div>
                <p className="text-[11px] text-tce-muted">
                  Must be unique (5–20 alphanumeric characters; leading zeros are preserved). Shown on examination records and result PDFs.
                </p>
              </div>

              <div className="flex items-center justify-end pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-tce-maroon hover:bg-tce-maroon-dark text-white text-xs font-heading font-semibold disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{saving ? 'Saving...' : 'Save Register Number'}</span>
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
