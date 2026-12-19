import { FormEvent, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';

interface LoginScreenProps {
  authError: string | null;
  onClearError: () => void;
  onSignInWithCredentials: (
    usernameOrEmail: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onSendPasswordReset: (
    usernameOrEmail: string
  ) => Promise<{ ok: boolean; message: string }>;
  onSignInWithGoogle: () => Promise<void>;
}

function NextaLogoMark() {
  return (
    <svg
      width="36"
      height="36"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="28" height="28" rx="8" fill="var(--app-brand-mark)" />
      <path
        d="M8 20V8L15.2 17.5L20 8V20"
        stroke="white"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}

export function LoginScreen({
  authError,
  onClearError,
  onSignInWithCredentials,
  onSendPasswordReset,
  onSignInWithGoogle,
}: LoginScreenProps) {
  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const displayedError = localError || authError;

  const switchMode = (next: 'login' | 'reset') => {
    setMode(next);
    setLocalError(null);
    setResetNotice(null);
    onClearError();
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();
    if (!identifier.trim()) {
      setLocalError('Enter your username or email address.');
      return;
    }
    if (!password) {
      setLocalError('Enter your password.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await onSignInWithCredentials(identifier, password);
      if (!result.ok && result.error) {
        setLocalError(result.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setResetNotice(null);
    onClearError();
    if (!identifier.trim()) {
      setLocalError('Enter your registered email address.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await onSendPasswordReset(identifier);
      if (result.ok) {
        setResetNotice(result.message);
      } else {
        setLocalError(result.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLocalError(null);
    setGoogleBusy(true);
    try {
      await onSignInWithGoogle();
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full flex bg-[var(--app-canvas)] text-slate-900 dark:text-slate-100"
      data-testid="login-screen"
    >
      {/* Left Executive Brand Panel */}
      <div
        className="hidden lg:flex lg:w-[44%] xl:w-[42%] flex-col justify-between p-12 border-r relative overflow-hidden"
        style={{
          backgroundColor: 'var(--app-sidebar-bg)',
          color: 'var(--app-sidebar-text)',
          borderColor: 'var(--app-sidebar-border)',
        }}
      >
        <div className="absolute -right-24 -bottom-24 w-80 h-80 rounded-full bg-white/[0.03] pointer-events-none" />
        <div className="absolute -left-20 top-1/3 w-64 h-64 rounded-full bg-emerald-400/[0.06] pointer-events-none" />

        <div className="relative z-10 flex items-center gap-3.5">
          <NextaLogoMark />
          <div>
            <p className="text-lg font-bold tracking-tight font-display leading-tight">
              Nexta Professional
            </p>
            <p
              className="text-xs mt-0.5"
              style={{ color: 'var(--app-sidebar-muted)' }}
            >
              CA Practice &amp; Finance Suite
            </p>
          </div>
        </div>

        <div className="relative z-10 space-y-6 max-w-md">
          <h1 className="text-3xl xl:text-4xl font-bold tracking-tight leading-[1.15] font-display">
            Protected practice workspace for every partner and staff member.
          </h1>
          <p
            className="text-sm leading-relaxed"
            style={{ color: 'var(--app-sidebar-muted)' }}
          >
            Sign in with your assigned username or email and password to access client filings, GPS site attendance, payroll statements, and ledgers permitted for your role.
          </p>

          <div
            className="pt-6 border-t space-y-3 text-xs"
            style={{ borderColor: 'var(--app-sidebar-border)' }}
          >
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span style={{ color: 'var(--app-sidebar-text)' }}>
                Role-based module controls managed centrally by your admin
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span style={{ color: 'var(--app-sidebar-text)' }}>
                Credentials are verified directly through Firebase Authentication — never stored in plain text
              </span>
            </div>
          </div>
        </div>

        <p
          className="relative z-10 text-xs"
          style={{ color: 'var(--app-sidebar-muted)' }}
        >
          Need a login or forgot a username? Contact your practice administrator.
        </p>
      </div>

      {/* Right Sign-In Form Panel */}
      <div className="flex-1 flex flex-col justify-center items-center px-6 py-10 sm:px-10">
        <div className="w-full max-w-[420px]">
          {/* Mobile Brand Header */}
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <NextaLogoMark />
            <div>
              <p className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 font-display">
                Nexta Professional
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                CA Practice &amp; Finance Suite
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-7 sm:p-8 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
            {mode === 'login' ? (
              <>
                <div className="mb-6">
                  <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    Sign in to Nexta
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Enter your username or email and password to continue.
                  </p>
                </div>

                <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
                  <div>
                    <label
                      htmlFor="login-identifier"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Username or Email
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-identifier"
                        type="text"
                        autoComplete="username"
                        autoFocus
                        value={identifier}
                        onChange={(e) => {
                          setIdentifier(e.target.value);
                          if (localError) setLocalError(null);
                        }}
                        placeholder="priya or priya@firm.com"
                        data-testid="login-identifier-input"
                        className="w-full h-11 pl-10 pr-3.5 text-sm bg-slate-50/70 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 focus:outline-none transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        data-testid="login-forgot-btn"
                        className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (localError) setLocalError(null);
                        }}
                        placeholder="Enter your password"
                        data-testid="login-password-input"
                        className="w-full h-11 pl-10 pr-11 text-sm bg-slate-50/70 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 focus:outline-none transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {displayedError && (
                    <div
                      role="alert"
                      data-testid="login-error"
                      className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 text-xs text-red-700 dark:text-red-300 leading-relaxed"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{displayedError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || googleBusy}
                    data-testid="login-submit-btn"
                    className="w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 rounded-xl shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                    {submitting ? 'Signing in...' : 'Sign In'}
                  </button>
                </form>

                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                    or
                  </span>
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={submitting || googleBusy}
                  data-testid="login-google-btn"
                  className="w-full h-10 inline-flex items-center justify-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <GoogleIcon />
                  {googleBusy ? 'Connecting...' : 'Admin Google Sign-In'}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 mb-5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to sign in
                </button>

                <div className="mb-6">
                  <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    Reset password
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Enter your registered email address to receive a password reset link.
                  </p>
                </div>

                <form onSubmit={handleResetSubmit} className="space-y-4" noValidate>
                  <div>
                    <label
                      htmlFor="reset-email"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Registered Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reset-email"
                        type="text"
                        autoComplete="email"
                        autoFocus
                        value={identifier}
                        onChange={(e) => {
                          setIdentifier(e.target.value);
                          if (localError) setLocalError(null);
                        }}
                        placeholder="priya@firm.com"
                        data-testid="reset-email-input"
                        className="w-full h-11 pl-10 pr-3.5 text-sm bg-slate-50/70 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 focus:outline-none transition-colors"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                      Short usernames without an inbox cannot receive reset emails — ask the admin to reset those accounts.
                    </p>
                  </div>

                  {displayedError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 text-xs text-red-700 dark:text-red-300 leading-relaxed"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{displayedError}</span>
                    </div>
                  )}

                  {resetNotice && (
                    <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{resetNotice}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    data-testid="reset-submit-btn"
                    className="w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 rounded-xl shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? 'Sending...' : 'Send Reset Link'}
                  </button>
                </form>
              </>
            )}
          </div>

          <p className="mt-5 text-center text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            New user accounts are created by the practice admin under <span className="font-semibold text-slate-700 dark:text-slate-300">User Access</span>.
          </p>
        </div>
      </div>
    </div>
  );
}
