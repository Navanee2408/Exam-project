import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Info,
  Loader2,
  Lock,
  Mail,
  Shield,
  UserCheck,
} from 'lucide-react';
import tceEmblem from '../assets/tce-emblem.png';
import { useAuth } from '../context/AuthContext';
import { useExamPortal } from '../context/ExamPortalContext';
import { useToast } from '../context/ToastContext';
import { ALLOWED_STUDENT_DOMAIN } from '../utils/validation';

const SAMPLE_STUDENT_ACCOUNTS = [
  { label: 'Aravindhan (CSE - 22C001)', email: 'aravindhan.22cs@student.tce.edu.in' },
  { label: 'Meenakshi (CSE - 22C014)', email: 'meenakshi.22cs@student.tce.edu.in' },
  { label: 'Divyadharshini (IT - 22T019)', email: 'divyadharshini.22it@student.tce.edu.in' },
];

export default function LoginPage() {
  const [activeTab, setActiveTab] = useState('student'); // 'student' | 'admin'
  const [studentEmail, setStudentEmail] = useState('aravindhan.22cs@student.tce.edu.in');
  const [adminEmail, setAdminEmail] = useState('admin@tce.edu');
  const [adminPassword, setAdminPassword] = useState('TceAdmin@2026');
  const [error, setError] = useState('');

  const { loginStudent, loginAdmin, loading } = useAuth();
  const { students } = useExamPortal();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const handleStudentGoogleLogin = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await loginStudent(studentEmail, students);
      addToast({
        title: 'Student Sign-In Successful',
        message: 'Verified @student.tce.edu.in prototype session active.',
        type: 'success',
      });
      navigate('/student', { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to verify TCE student Google account.');
    }
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await loginAdmin(adminEmail, adminPassword);
      addToast({
        title: 'Administrator Sign-In Successful',
        message: 'Welcome to the TCE Examination Control Portal.',
        type: 'success',
      });
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid administrator credentials.');
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F2F3F6] flex flex-col justify-between">
      {/* Subtle Top Institutional Strip */}
      <div className="h-1.5 w-full bg-gradient-to-r from-tce-maroon via-tce-blue to-tce-maroon" />

      <div className="flex-1 flex items-center justify-center p-4 lg:p-8">
        <div className="w-full max-w-4xl bg-white border border-tce-border rounded-lg shadow-elevated overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Institutional Panel */}
          <div className="lg:col-span-5 bg-tce-blue-dark text-white p-6 lg:p-8 flex flex-col justify-between relative overflow-hidden">
            {/* Subtle architectural crest watermark */}
            <div className="relative z-10 space-y-5">
              <div className="flex items-center gap-3.5">
                <div className="bg-white rounded-lg p-1.5 shadow-sm shrink-0">
                  <img
                    src={tceEmblem}
                    alt="Thiagarajar College of Engineering Official Emblem"
                    className="w-14 h-14 object-contain"
                  />
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-widest text-blue-200 font-semibold">
                    Madurai • Est. 1957
                  </p>
                  <h1 className="text-base font-heading font-bold leading-snug text-white">
                    Thiagarajar College of Engineering
                  </h1>
                </div>
              </div>

              <div className="border-t border-white/15 pt-4 space-y-2">
                <span className="inline-block px-2.5 py-0.5 rounded bg-tce-maroon text-white text-[10px] font-heading font-semibold uppercase tracking-wider">
                  Online Examination Portal
                </span>
                <p className="text-xs text-blue-100 leading-relaxed">
                  Structured assessment delivery, role-based academic administration, and
                  best-effort browser activity logging for engineering evaluations.
                </p>
              </div>

              <div className="space-y-2.5 pt-2 text-xs text-blue-100">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    Students must sign in with a verified{' '}
                    <code className="text-white font-mono">@{ALLOWED_STUDENT_DOMAIN}</code>{' '}
                    Google workspace account.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    Distraction-free examination workspace with live timer and auto-save.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Instant A4 institutional result PDF generation after submission.</span>
                </div>
              </div>
            </div>

            <div className="relative z-10 mt-6 pt-4 border-t border-white/15 text-[11px] text-blue-200/90 leading-relaxed">
              <strong className="text-white">Academic Project Prototype:</strong> This portal is an
              academic frontend prototype and is not an official college-authorized examination
              service.
            </div>
          </div>

          {/* Right Authentication Panel */}
          <div className="lg:col-span-7 p-6 lg:p-8 flex flex-col justify-center">
            <div className="mb-5">
              <h2 className="text-lg font-heading font-bold text-tce-charcoal">
                Portal Sign In
              </h2>
              <p className="text-xs text-tce-muted mt-0.5">
                Select your institutional role to access the examination system.
              </p>
            </div>

            {/* Role Tabs */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-tce-surface border border-tce-border rounded-md mb-5">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('student');
                  setError('');
                }}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded text-xs font-heading font-semibold transition-colors ${
                  activeTab === 'student'
                    ? 'bg-tce-maroon text-white shadow-sm'
                    : 'text-tce-charcoal hover:bg-white'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                Student Google Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('admin');
                  setError('');
                }}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded text-xs font-heading font-semibold transition-colors ${
                  activeTab === 'admin'
                    ? 'bg-tce-blue text-white shadow-sm'
                    : 'text-tce-charcoal hover:bg-white'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                Admin Login
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded border border-red-200 bg-tce-maroon-tint flex items-start gap-2 text-xs text-tce-maroon">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {activeTab === 'student' ? (
              <form onSubmit={handleStudentGoogleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-tce-charcoal mb-1">
                    TCE Student Google Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-tce-muted absolute left-3 top-2.5" />
                    <input
                      type="email"
                      value={studentEmail}
                      onChange={(e) => setStudentEmail(e.target.value)}
                      placeholder="username@student.tce.edu.in"
                      className="w-full pl-9 pr-3 py-2 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
                      required
                    />
                  </div>
                  <p className="text-[11px] text-tce-muted mt-1">
                    Domain enforced: <span className="font-mono font-medium">@student.tce.edu.in</span>
                  </p>
                </div>

                {/* Quick select fictional sample accounts */}
                <div>
                  <p className="text-[11px] font-medium text-tce-muted mb-1.5">
                    Prototype Sample Student Accounts:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {SAMPLE_STUDENT_ACCOUNTS.map((acc) => (
                      <button
                        key={acc.email}
                        type="button"
                        onClick={() => {
                          setStudentEmail(acc.email);
                          setError('');
                        }}
                        className={`px-2 py-1 rounded text-[11px] border transition-colors ${
                          studentEmail === acc.email
                            ? 'bg-tce-blue-tint border-tce-blue text-tce-blue font-semibold'
                            : 'bg-tce-surface border-tce-border text-tce-charcoal hover:bg-white'
                        }`}
                      >
                        {acc.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded border border-tce-border bg-white hover:bg-tce-surface text-tce-charcoal font-heading font-semibold text-xs flex items-center justify-center gap-2.5 shadow-sm transition-colors disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-tce-maroon" />
                  ) : (
                    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                  )}
                  <span>{loading ? 'Verifying TCE Google Account...' : 'Continue with Google (@student.tce.edu.in)'}</span>
                </button>

                <div className="p-2.5 rounded bg-tce-blue-tint/60 border border-blue-200/70 flex items-start gap-2 text-[11px] text-tce-blue">
                  <Info className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>OAuth Integration Note:</strong> This prototype simulates Google
                    Workspace sign-in locally (`VITE_USE_MOCK_API=true`). In production, the Google
                    ID token is verified on the Node.js backend to confirm `hd=student.tce.edu.in`.
                  </span>
                </div>
              </form>
            ) : (
              <form onSubmit={handleAdminLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-tce-charcoal mb-1">
                    Administrator Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-tce-muted absolute left-3 top-2.5" />
                    <input
                      type="email"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="admin@tce.edu"
                      className="w-full pl-9 pr-3 py-2 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-tce-charcoal mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-tce-muted absolute left-3 top-2.5" />
                    <input
                      type="password"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Enter administrator password"
                      className="w-full pl-9 pr-3 py-2 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
                      required
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded bg-tce-surface border border-tce-border text-[11px] text-tce-muted">
                  Prototype Admin Demo: <code className="text-tce-charcoal font-mono">admin@tce.edu</code> /{' '}
                  <code className="text-tce-charcoal font-mono">TceAdmin@2026</code>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded bg-tce-maroon hover:bg-tce-maroon-dark text-white font-heading font-semibold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                  <span>{loading ? 'Authenticating...' : 'Sign In as Examination Admin'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      <footer className="py-2.5 px-4 text-center text-[11px] text-tce-muted border-t border-tce-border bg-white">
        Thiagarajar College of Engineering • Online Examination System Prototype • For Academic Evaluation Only
      </footer>
    </div>
  );
}
