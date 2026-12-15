import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2, Lock, Mail } from 'lucide-react';
import tceEmblem from '../assets/tce-emblem.png';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { GOOGLE_CLIENT_ID } from '../services/authService';
import { ALLOWED_STUDENT_DOMAIN } from '../utils/validation';

export default function LoginPage() {
  const [activeTab, setActiveTab] = useState('student'); // 'student' | 'admin'
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [error, setError] = useState('');
  const [gisReady, setGisReady] = useState(() =>
    Boolean(typeof window !== 'undefined' && window.google?.accounts?.id)
  );
  const [gisLoadError, setGisLoadError] = useState('');

  const googleButtonRef = useRef(null);

  const { loginStudent, loginAdmin, loading } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const handleGoogleCredential = useCallback(
    async (response) => {
      setError('');
      if (!response?.credential) {
        setError('Google Sign-In did not return a valid credential token.');
        return;
      }

      try {
        const result = await loginStudent(response.credential);
        addToast({
          title: 'Student Sign-In Successful',
          message: `Signed in as ${result.user.email}`,
          type: 'success',
        });
        navigate('/student', { replace: true });
      } catch (err) {
        setError(err.message || 'Unable to verify TCE student Google account.');
      }
    },
    [loginStudent, addToast, navigate]
  );

  // Detect Google Identity Services script readiness
  useEffect(() => {
    if (activeTab !== 'student' || !GOOGLE_CLIENT_ID) return undefined;

    if (window.google?.accounts?.id) {
      setGisReady(true);
      setGisLoadError('');
      return undefined;
    }

    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      if (window.google?.accounts?.id) {
        setGisReady(true);
        setGisLoadError('');
        clearInterval(timer);
      } else if (attempts >= 40) {
        setGisLoadError(
          'Unable to load Google Sign-In services. Check your connection or allow accounts.google.com.'
        );
        clearInterval(timer);
      }
    }, 150);

    return () => clearInterval(timer);
  }, [activeTab]);

  // Initialize and render the official Google Sign-In button
  useEffect(() => {
    if (
      activeTab !== 'student' ||
      !gisReady ||
      !GOOGLE_CLIENT_ID ||
      !googleButtonRef.current ||
      !window.google?.accounts?.id
    ) {
      return;
    }

    const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 360;
    const responsiveButtonWidth = Math.min(320, Math.max(220, viewportWidth - 88));

    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: handleGoogleCredential,
      hosted_domain: ALLOWED_STUDENT_DOMAIN,
      auto_select: false,
      cancel_on_tap_outside: true,
    });

    googleButtonRef.current.innerHTML = '';
    window.google.accounts.id.renderButton(googleButtonRef.current, {
      theme: 'outline',
      size: 'large',
      type: 'standard',
      text: 'continue_with',
      shape: 'rectangular',
      width: responsiveButtonWidth,
      logo_alignment: 'left',
    });
  }, [activeTab, gisReady, handleGoogleCredential]);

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
    <div className="min-h-dvh w-full overflow-x-hidden bg-tce-surface flex flex-col justify-between">
      <div className="h-1.5 w-full bg-tce-maroon shrink-0" />

      <main className="flex-1 flex items-center justify-center px-3 py-5 sm:p-6">
        <div className="w-full max-w-md bg-white border border-tce-border rounded-lg shadow-card overflow-hidden">
          {/* Institutional Header */}
          <div className="bg-tce-blue-dark text-white px-5 py-5 text-center space-y-2.5 border-b border-tce-border">
            <div className="bg-white rounded-md p-1.5 w-14 h-14 mx-auto flex items-center justify-center shadow-sm">
              <img
                src={tceEmblem}
                alt="Thiagarajar College of Engineering Official Emblem"
                className="w-11 h-11 object-contain"
              />
            </div>
            <div className="space-y-0.5">
              <h1 className="text-sm sm:text-base font-heading font-bold tracking-wide text-white uppercase">
                THIAGARAJAR COLLEGE OF ENGINEERING
              </h1>
              <p className="text-xs text-blue-100">Madurai - 625 015</p>
            </div>
            <div className="pt-1">
              <span className="inline-block px-3 py-1 rounded bg-tce-maroon text-white text-[11px] font-heading font-semibold uppercase tracking-wider">
                Online Examination Portal
              </span>
            </div>
          </div>

          {/* Role Switcher & Forms */}
          <div className="p-4 sm:p-6 space-y-4">
            <div className="grid grid-cols-2 gap-1 p-1 bg-tce-surface border border-tce-border rounded-md">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('student');
                  setError('');
                }}
                className={`min-h-[40px] py-2 px-2 sm:px-3 rounded text-xs font-heading font-semibold transition-colors ${
                  activeTab === 'student'
                    ? 'bg-tce-maroon text-white shadow-sm'
                    : 'text-tce-charcoal hover:bg-white'
                }`}
              >
                Student Google Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('admin');
                  setError('');
                }}
                className={`min-h-[40px] py-2 px-2 sm:px-3 rounded text-xs font-heading font-semibold transition-colors ${
                  activeTab === 'admin'
                    ? 'bg-tce-blue text-white shadow-sm'
                    : 'text-tce-charcoal hover:bg-white'
                }`}
              >
                Admin Login
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded border border-red-200 bg-tce-maroon-tint flex items-start gap-2 text-xs text-tce-maroon"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="break-words">{error}</span>
              </div>
            )}

            {activeTab === 'student' ? (
              <div className="py-2 flex flex-col items-center justify-center min-h-[76px]">
                {!GOOGLE_CLIENT_ID ? (
                  <div className="w-full p-3 rounded border border-amber-200 bg-amber-50 text-xs text-amber-800 text-center">
                    Google Sign-In is not configured (`VITE_GOOGLE_CLIENT_ID` is missing).
                  </div>
                ) : gisLoadError ? (
                  <div className="w-full p-3 rounded border border-red-200 bg-tce-maroon-tint text-xs text-tce-maroon text-center">
                    {gisLoadError}
                  </div>
                ) : (
                  <>
                    {loading ? (
                      <div className="inline-flex items-center gap-2 py-2 px-3 text-xs font-semibold text-tce-maroon">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Signing in...</span>
                      </div>
                    ) : !gisReady ? (
                      <div className="inline-flex items-center gap-2 py-2 text-xs text-tce-muted">
                        <Loader2 className="w-4 h-4 animate-spin text-tce-blue" />
                        <span>Loading Google Sign-In...</span>
                      </div>
                    ) : null}
                    <div
                      ref={googleButtonRef}
                      className={loading || !gisReady ? 'hidden' : 'w-full flex justify-center'}
                      data-testid="google-signin-button"
                    />
                  </>
                )}
              </div>
            ) : (
              <form onSubmit={handleAdminLogin} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="admin-email-input"
                    className="block text-xs font-medium text-tce-charcoal mb-1"
                  >
                    Administrator Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-tce-muted absolute left-3 top-3" />
                    <input
                      id="admin-email-input"
                      type="email"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="admin@tce.edu"
                      className="w-full min-h-[40px] pl-9 pr-3 py-2 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-password-input"
                    className="block text-xs font-medium text-tce-charcoal mb-1"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-tce-muted absolute left-3 top-3" />
                    <input
                      id="admin-password-input"
                      type="password"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Enter administrator password"
                      className="w-full min-h-[40px] pl-9 pr-3 py-2 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[42px] py-2.5 px-4 rounded bg-tce-maroon hover:bg-tce-maroon-dark text-white font-heading font-semibold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{loading ? 'Authenticating...' : 'Sign In as Examination Admin'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </main>

      <footer className="py-2.5 px-4 text-center text-[11px] text-tce-muted border-t border-tce-border bg-white shrink-0">
        Academic Project Prototype
      </footer>
    </div>
  );
}
