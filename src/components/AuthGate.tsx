import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookAudio,
  ClipboardList,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Mail,
  Mic,
  RefreshCw,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import authStudioVisual from '../assets/images/auth_studio_visual_1795922493400.jpg';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  AlertBanner,
  IconBadge,
  SegmentedTabs,
  StudioButton,
  StudioWaveMotif,
  SurfaceCard,
} from './ui/StudioUI';
import {
  validateEmailAddress,
  validateSignInForm,
  validateSignUpForm,
} from '../utils/authValidation';

interface AuthGateProps {
  user: User | null;
  emailVerified: boolean;
  signingIn: boolean;
  authError: string | null;
  onClearError: () => void;
  onSignInWithGoogle: () => Promise<void>;
  onSignInWithEmail: (email: string, password: string) => Promise<boolean>;
  onSignUpWithEmail: (displayName: string, email: string, password: string) => Promise<boolean>;
  onSendPasswordReset: (email: string) => Promise<boolean>;
  onResendVerification: () => Promise<boolean>;
  onRefreshSession: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
}

type AuthScreenMode = 'signin' | 'signup' | 'reset';

const STUDIO_HIGHLIGHTS = [
  {
    icon: BookAudio,
    title: 'Audiobooks & Two-Host Podcasts',
    description: 'Convert books and scripts into expressive Khmer and English audio.',
  },
  {
    icon: Mic,
    title: 'Studio Voice Direction',
    description: 'Shape vocal pace, pitch, and delivery style across curated voices.',
  },
  {
    icon: ClipboardList,
    title: 'Meeting Notes to Reports',
    description: 'Record discussions and organize summaries, decisions, and tasks.',
  },
];

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 text-sm bg-canvas/70 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-navy-700/15 focus:border-navy-700 transition-colors';

export function AuthGate({
  user,
  emailVerified,
  signingIn,
  authError,
  onClearError,
  onSignInWithGoogle,
  onSignInWithEmail,
  onSignUpWithEmail,
  onSendPasswordReset,
  onResendVerification,
  onRefreshSession,
  onSignOut,
}: AuthGateProps) {
  const [mode, setMode] = useState<AuthScreenMode>('signin');
  const [displayName, setDisplayName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [checkingVerification, setCheckingVerification] = useState<boolean>(false);
  const [resendingEmail, setResendingEmail] = useState<boolean>(false);
  const [resendCooldown, setResendCooldown] = useState<number>(0);
  const [heroImgFailed, setHeroImgFailed] = useState<boolean>(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const switchMode = (nextMode: AuthScreenMode) => {
    setMode(nextMode);
    setLocalError(null);
    setNotice(null);
    onClearError();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setNotice(null);
    onClearError();

    if (mode === 'signin') {
      const err = validateSignInForm({ email, password });
      if (err) {
        setLocalError(err);
        return;
      }
      await onSignInWithEmail(email, password);
      return;
    }

    if (mode === 'signup') {
      const err = validateSignUpForm({ displayName, email, password, confirmPassword });
      if (err) {
        setLocalError(err);
        return;
      }
      await onSignUpWithEmail(displayName, email, password);
      return;
    }

    const emailErr = validateEmailAddress(email);
    if (emailErr) {
      setLocalError(emailErr);
      return;
    }
    const ok = await onSendPasswordReset(email);
    if (ok) {
      setNotice(
        'If an account exists for that email address, a password reset link has been sent to your inbox.',
      );
    }
  };

  const handleCheckVerification = async () => {
    setCheckingVerification(true);
    setLocalError(null);
    setNotice(null);
    try {
      const verified = await onRefreshSession();
      if (!verified) {
        setLocalError(
          'Your email is not verified yet. Please open the verification link in your inbox, then try again.',
        );
      }
    } finally {
      setCheckingVerification(false);
    }
  };

  const handleResendVerification = async () => {
    if (resendCooldown > 0 || resendingEmail) return;
    setResendingEmail(true);
    setLocalError(null);
    setNotice(null);
    try {
      const ok = await onResendVerification();
      if (ok) {
        setNotice(
          'A fresh verification link has been sent. Please check your inbox and spam folder.',
        );
        setResendCooldown(30);
      }
    } finally {
      setResendingEmail(false);
    }
  };

  const visibleError = localError || authError;

  // Email verification gate for newly registered Email/Password users
  if (user && !emailVerified) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center px-4 py-10">
        <SurfaceCard padding="lg" className="w-full max-w-md space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/logo-mark.png"
                alt="Samleng Studio logo"
                className="w-10 h-10 rounded-xl object-cover border border-slate-200/80 shadow-xs shrink-0"
              />
              <div>
                <div className="text-base font-bold tracking-tight text-navy-950">
                  Samleng Studio
                </div>
                <div className="text-xs text-slate-500">Email verification</div>
              </div>
            </div>
            <StudioWaveMotif className="text-gold-500 shrink-0" />
          </div>

          <div className="pt-1 space-y-2.5">
            <IconBadge tone="gold" size="lg">
              <Mail className="w-5 h-5" />
            </IconBadge>
            <h1 className="text-xl font-bold tracking-tight text-navy-950">
              Verify your email to continue
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              We sent a verification link to{' '}
              <span className="font-semibold text-navy-900">{user.email}</span>. Click the link in
              your inbox to activate your Samleng Studio workspace.
            </p>
          </div>

          {visibleError && <AlertBanner tone="error" message={visibleError} />}
          {notice && <AlertBanner tone="success" message={notice} />}

          <div className="space-y-2.5 pt-1">
            <StudioButton
              variant="primary"
              size="lg"
              fullWidth
              disabled={checkingVerification}
              onClick={() => void handleCheckVerification()}
            >
              {checkingVerification ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {checkingVerification
                  ? 'Checking verification...'
                  : 'I have verified my email — Continue'}
              </span>
            </StudioButton>

            <StudioButton
              variant="secondary"
              size="md"
              fullWidth
              disabled={resendingEmail || resendCooldown > 0}
              onClick={() => void handleResendVerification()}
            >
              <span>
                {resendCooldown > 0
                  ? `Resend verification email (${resendCooldown}s)`
                  : resendingEmail
                    ? 'Sending link...'
                    : 'Resend verification email'}
              </span>
            </StudioButton>

            <StudioButton
              variant="ghost"
              size="sm"
              fullWidth
              onClick={() => void onSignOut()}
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign out and use another account</span>
            </StudioButton>
          </div>
        </SurfaceCard>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center px-4 py-6 sm:py-10">
      <div className="w-full max-w-[960px] bg-white rounded-3xl border border-slate-200/90 shadow-[0_12px_36px_rgba(15,44,89,0.08)] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left Brand Showcase Panel */}
        <aside className="lg:col-span-6 bg-navy-900 text-white p-5 sm:p-7 lg:p-9 flex flex-col justify-between gap-5 lg:gap-6">
          <div className="space-y-4 lg:space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/logo-mark.png"
                  alt="Samleng Studio logo"
                  className="w-10 h-10 rounded-xl object-cover border border-white/15 shadow-xs shrink-0"
                />
                <div>
                  <div className="text-base font-bold tracking-tight text-white">
                    Samleng Studio
                  </div>
                  <div className="text-xs text-navy-200">
                    Khmer &amp; English Audio Suite
                  </div>
                </div>
              </div>
              <StudioWaveMotif className="text-gold-400 shrink-0" />
            </div>

            {!heroImgFailed && (
              <div className="h-36 sm:h-48 lg:h-auto lg:aspect-[4/3] w-full rounded-2xl overflow-hidden border border-white/15 bg-navy-950 shadow-sm">
                <img
                  src={authStudioVisual}
                  alt="Samleng Studio microphone, golden soundwave, headphones, and open storybook illustration"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover object-center"
                />
              </div>
            )}

            <div className="space-y-1.5 lg:space-y-2">
              <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-white leading-snug">
                Bring stories, voices, and meetings to life.
              </h1>
              <p className="text-xs sm:text-sm text-navy-100/90 leading-relaxed">
                Your all-in-one studio for chaptered audiobooks, two-host podcasts, natural Khmer
                narration, and organized meeting reports.
              </p>
            </div>
          </div>

          <ul className="hidden lg:grid grid-cols-1 gap-3 pt-4 border-t border-white/10">
            {STUDIO_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="w-8 h-8 rounded-lg bg-gold-500/15 border border-gold-400/25 text-gold-400 inline-flex items-center justify-center shrink-0 mt-0.5"
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">{item.title}</div>
                    <div className="text-[11px] text-navy-200 leading-snug mt-0.5">
                      {item.description}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Right Authentication Form Panel */}
        <section className="lg:col-span-6 p-6 sm:p-8 lg:p-10 flex flex-col justify-center">
          <div className="w-full max-w-[380px] mx-auto">
            {mode === 'reset' ? (
              <div className="mb-5">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-navy-800 mb-3 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Back to Sign In</span>
                </button>
                <h2 className="text-xl font-bold tracking-tight text-navy-950">
                  Reset your password
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                  Enter your registered email address and we will send you a password reset link.
                </p>
              </div>
            ) : (
              <div className="mb-6 space-y-5">
                <SegmentedTabs
                  ariaLabel="Account authentication mode"
                  fullWidth
                  value={mode}
                  onChange={(next) => switchMode(next)}
                  items={[
                    { id: 'signin', label: 'Sign In' },
                    { id: 'signup', label: 'Sign Up' },
                  ]}
                />

                <div>
                  <h2 className="text-xl font-bold tracking-tight text-navy-950">
                    {mode === 'signin' ? 'Welcome back' : 'Create your account'}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1">
                    {mode === 'signin'
                      ? 'Sign in with your email and password or Google account.'
                      : 'Register once to sync your recordings, scripts, and meeting reports.'}
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-4">
              {visibleError && <AlertBanner tone="error" message={visibleError} />}
              {notice && <AlertBanner tone="success" message={notice} />}

              <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-3.5">
                {mode === 'signup' && (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-slate-700">Full Name</span>
                    <input
                      type="text"
                      autoComplete="name"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Sokha Chan"
                      className={INPUT_CLASS}
                    />
                  </label>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700">Email Address</span>
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className={INPUT_CLASS}
                  />
                </label>

                {mode !== 'reset' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="auth-password" className="text-xs font-semibold text-slate-700">
                        Password
                      </label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          onClick={() => switchMode('reset')}
                          className="text-xs font-semibold text-navy-700 hover:text-gold-700 transition-colors"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          mode === 'signup'
                            ? 'At least 8 characters with letters & numbers'
                            : 'Enter your password'
                        }
                        className={`${INPUT_CLASS} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-navy-800 rounded-md transition-colors"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'signup' && (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-slate-700">Confirm Password</span>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className={INPUT_CLASS}
                    />
                  </label>
                )}

                <div className="pt-1">
                  <StudioButton
                    type="submit"
                    variant="primary"
                    size="lg"
                    fullWidth
                    disabled={signingIn}
                  >
                    {signingIn && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                    <span>
                      {mode === 'signin'
                        ? signingIn
                          ? 'Signing in...'
                          : 'Sign In'
                        : mode === 'signup'
                          ? signingIn
                            ? 'Creating account...'
                            : 'Create Account'
                          : 'Send Reset Link'}
                    </span>
                  </StudioButton>
                </div>
              </form>

              {mode !== 'reset' && (
                <>
                  <div className="relative py-1">
                    <div className="absolute inset-0 flex items-center" aria-hidden="true">
                      <div className="w-full border-t border-slate-200" />
                    </div>
                    <div className="relative flex justify-center text-xs">
                      <span className="bg-white px-3 text-slate-400 font-medium">
                        or continue with
                      </span>
                    </div>
                  </div>

                  <GoogleSignInButton
                    onClick={() => void onSignInWithGoogle()}
                    disabled={signingIn}
                    label={signingIn ? 'Connecting to Google...' : 'Sign in with Google'}
                    fullWidth
                  />
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
