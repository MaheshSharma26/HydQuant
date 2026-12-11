import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { evaluatePasswordPolicy } from '../shared/passwordPolicy';
import type { AuthLoginResult, AuthSessionResponse } from '../shared/types';
import { HumanCheckWidget, type VerifiedHumanToken } from './HumanCheckWidget';
import { HydQuantLogo } from './HydQuantLogo';
import { PasswordStrengthBox } from './PasswordStrengthBox';
import { ProfitGainVisualizer } from './ProfitGainVisualizer';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

interface AuthScreenProps {
  initialMode?: 'login' | 'register';
  initialResetToken?: string | null;
  pendingTicker?: string | null;
  onClearResetToken?: () => void;
  onBackToHome: () => void;
  onAuthenticated: (session: AuthSessionResponse) => void;
}

export function AuthScreen({
  initialMode = 'login',
  initialResetToken = null,
  pendingTicker,
  onClearResetToken,
  onBackToHome,
  onAuthenticated,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>(() =>
    initialResetToken ? 'reset' : initialMode
  );
  const [hasUsers, setHasUsers] = useState<boolean | null>(null);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [humanToken, setHumanToken] = useState<VerifiedHumanToken | null>(null);
  const [challengeResetKey, setChallengeResetKey] = useState(0);

  // Forgot Password & Email Verification Reset state
  const [forgotSentMessage, setForgotSentMessage] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState<string | null>(initialResetToken);
  const [resetVerifyState, setResetVerifyState] = useState<
    'idle' | 'verifying' | 'valid' | 'invalid'
  >(initialResetToken ? 'verifying' : 'idle');
  const [resetMaskedEmail, setResetMaskedEmail] = useState<string | null>(null);
  const [resetVerifyError, setResetVerifyError] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [resetCompletedMessage, setResetCompletedMessage] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialResetToken) {
      setResetToken(initialResetToken);
      setMode('reset');
    } else {
      setMode(initialMode);
    }
  }, [initialMode, initialResetToken]);

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        const res = await fetch('/api/auth/status');
        if (res.ok && active) {
          const data = (await res.json()) as { has_users?: boolean };
          const exists = Boolean(data.has_users);
          setHasUsers(exists);
          if (!exists && initialMode === 'login' && !initialResetToken) {
            setMode('register');
          }
        }
      } catch {
        // Keep current mode
      }
    };
    void checkStatus();
    return () => {
      active = false;
    };
  }, [initialMode, initialResetToken]);

  // Verify email reset link token immediately when opened in 'reset' mode
  useEffect(() => {
    if (mode !== 'reset' || !resetToken) return;
    let active = true;
    setResetVerifyState('verifying');
    setResetVerifyError(null);
    setResetCompletedMessage(null);
    setError(null);

    const verifyToken = async () => {
      try {
        const res = await fetch('/api/auth/reset-password/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: resetToken }),
        });
        const data = (await res.json()) as {
          valid?: boolean;
          email_masked?: string;
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !data.valid) {
          setResetVerifyState('invalid');
          setResetVerifyError(
            data.error || 'This password reset link is invalid, expired, or already used.'
          );
          return;
        }
        setResetMaskedEmail(data.email_masked ?? null);
        setResetVerifyState('valid');
      } catch {
        if (active) {
          setResetVerifyState('invalid');
          setResetVerifyError('Could not verify your reset link right now. Please try again.');
        }
      }
    };

    void verifyToken();
    return () => {
      active = false;
    };
  }, [mode, resetToken]);

  const handleHumanVerified = useCallback((verified: VerifiedHumanToken | null) => {
    setHumanToken(verified);
  }, []);

  const passwordPolicy = evaluatePasswordPolicy(password, email);
  const newPasswordPolicy = evaluatePasswordPolicy(newPassword, resetMaskedEmail || undefined);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmNewPassword;

  const canSubmitPrimary =
    !isSubmitting &&
    humanToken !== null &&
    email.trim().length > 0 &&
    password.length > 0 &&
    (mode === 'login' || (displayName.trim().length >= 2 && passwordPolicy.valid));

  const canSubmitForgot =
    !isSubmitting && humanToken !== null && email.trim().length > 0;

  const canSubmitReset =
    !isSubmitting &&
    resetVerifyState === 'valid' &&
    newPasswordPolicy.valid &&
    passwordsMatch;

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setForgotSentMessage(null);
    if (nextMode !== 'reset') {
      setResetToken(null);
      setResetVerifyState('idle');
      setResetVerifyError(null);
      setNewPassword('');
      setConfirmNewPassword('');
      setResetCompletedMessage(null);
      onClearResetToken?.();
    }
    if (nextMode === 'login' || nextMode === 'register' || nextMode === 'forgot') {
      setChallengeResetKey((k) => k + 1);
    }
  };

  const handlePrimarySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!humanToken) {
      setError('Complete the Cloudflare Turnstile verification check before continuing.');
      return;
    }
    if (mode === 'register' && !passwordPolicy.valid) {
      setError(
        'Your password does not meet all combination criteria. Include uppercase, lowercase, numbers, and symbols.'
      );
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? {
              email: email.trim(),
              display_name: displayName.trim(),
              password,
              turnstile_verification_token: humanToken.turnstile_verification_token,
              turnstile_token: humanToken.turnstile_token,
              challenge_token: humanToken.challenge_token,
              challenge_nonce: humanToken.challenge_nonce,
            }
          : {
              email: email.trim(),
              password,
              turnstile_verification_token: humanToken.turnstile_verification_token,
              turnstile_token: humanToken.turnstile_token,
              challenge_token: humanToken.challenge_token,
              challenge_nonce: humanToken.challenge_nonce,
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as Partial<AuthLoginResult> & { error?: string };
      if (!res.ok) {
        setChallengeResetKey((k) => k + 1);
        throw new Error(data.error || 'Authentication failed. Check your credentials.');
      }

      if (!data.token || !data.user) {
        throw new Error('Unexpected authentication response.');
      }

      onAuthenticated({ token: data.token, user: data.user });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete authentication.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!humanToken) {
      setError('Complete the Cloudflare Turnstile verification check before requesting a link.');
      return;
    }

    setError(null);
    setForgotSentMessage(null);
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          turnstile_verification_token: humanToken.turnstile_verification_token,
          turnstile_token: humanToken.turnstile_token,
          challenge_token: humanToken.challenge_token,
          challenge_nonce: humanToken.challenge_nonce,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setChallengeResetKey((k) => k + 1);
        throw new Error(data.error || 'Unable to send password reset email.');
      }
      setForgotSentMessage(
        data.message ||
          'If an account matches that email, a password reset link has been sent. Check your inbox.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send password reset email.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetConfirmSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetToken) {
      setError('Missing verification token. Request a new password reset link.');
      return;
    }
    if (!newPasswordPolicy.valid) {
      setError('Your new password must meet all combination security criteria.');
      return;
    }
    if (!passwordsMatch) {
      setError('New password and confirmation do not match.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/auth/reset-password/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: resetToken,
          new_password: newPassword,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        email?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update password.');
      }
      if (data.email) {
        setEmail(data.email);
      }
      setPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setResetToken(null);
      onClearResetToken?.();
      setResetCompletedMessage(
        data.message || 'Your password has been updated. You can now log in with your new password.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update your password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const headingTitle =
    mode === 'forgot'
      ? 'forgot your password?'
      : mode === 'reset'
        ? 'set a new password'
        : mode === 'login'
          ? 'sign in to your desk'
          : 'create your free account';

  const headingSubtitle =
    mode === 'forgot'
      ? 'Enter your email address and we will send a single-use verification link to reset your password.'
      : mode === 'reset'
        ? 'Your email verification link unlocks a secure combination password reset.'
        : pendingTicker
          ? `Sign in to view the full estimated price prediction & paper trade desk for ${pendingTicker}.`
          : hasUsers === false
            ? 'Create your first secured account with ₹1,00,000 / $10,000 virtual paper cash.'
            : mode === 'login'
              ? 'Complete the verification check to enter your live predictions & paper trading desk.'
              : 'Starts immediately with ₹1,00,000 (NSE/BSE) or $10,000 (US) virtual paper cash.';

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[#0A0A0A] text-[#F5F5F5] lg:flex-row">
      {/* LEFT PANEL: CRED Obsidian Editorial Brand Showcase */}
      <section className="relative flex flex-col justify-between border-b border-white/10 bg-[radial-gradient(ellipse_at_top_left,_rgba(229,194,125,0.12)_0%,_#0D0D0D_55%,_#0A0A0A_100%)] p-6 sm:p-8 lg:w-[48%] lg:border-r lg:border-b-0 lg:p-10">
        <div className="flex items-center justify-between gap-4">
          <HydQuantLogo size="lg" />
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[2px] border border-white/15 bg-[#121212] px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-neutral-200 hover:border-white/40 hover:text-white transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
        </div>

        <div className="my-8 space-y-6 lg:my-10">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E5C27D]">
              Predictions + Risk-Free Practice
            </p>
            <h1 className="mt-2 font-editorial text-3xl font-bold tracking-tight text-white sm:text-4xl [text-wrap:balance]">
              see target prices before you trade.
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-neutral-400">
              Sign in to view estimated price targets, safe stop-loss levels, and 72-hour news impact across NSE, BSE, and US stocks — and practice safely with virtual paper money.
            </p>
          </div>

          <ProfitGainVisualizer variant="hero" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-xs text-neutral-500">
          <span>NSE (.NS) · BSE (.BO) · NASDAQ / NYSE</span>
          <span className="font-mono text-neutral-400">Cloudflare Turnstile &amp; Scrypt Protected</span>
        </div>
      </section>

      {/* RIGHT PANEL: CRED Matte Charcoal Auth Card */}
      <section className="flex flex-1 flex-col justify-between bg-[#0A0A0A] p-6 sm:p-8 lg:p-12">
        <div className="flex items-center justify-between text-xs text-neutral-500">
          <span className="font-semibold uppercase tracking-[0.14em] text-neutral-300">
            Account Access
          </span>
          <button
            type="button"
            onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
            className="font-semibold text-[#E5C27D] hover:underline"
          >
            {mode === 'login'
              ? 'Need an account? Sign up'
              : mode === 'register'
                ? 'Already have an account? Log in'
                : 'Back to Log In'}
          </button>
        </div>

        <div className="mx-auto my-8 w-full max-w-md rounded-[2px] border border-white/15 bg-[#121212] p-6 sm:p-8">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <h2
                id="auth-form-heading"
                className="font-editorial text-2xl font-bold text-white"
              >
                {headingTitle}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-neutral-400">
                {headingSubtitle}
              </p>
            </div>
            {mode === 'forgot' ? (
              <Mail className="h-5 w-5 shrink-0 text-[#E5C27D]" aria-hidden="true" />
            ) : mode === 'reset' ? (
              <KeyRound className="h-5 w-5 shrink-0 text-[#E5C27D]" aria-hidden="true" />
            ) : (
              <Lock className="h-5 w-5 shrink-0 text-[#E5C27D]" aria-hidden="true" />
            )}
          </div>

          {/* Segmented Log In / Sign Up Switcher */}
          {(mode === 'login' || mode === 'register') && (
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="mb-5 grid grid-cols-2 border border-white/15 bg-[#0A0A0A] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`min-h-[40px] rounded-[2px] text-xs font-bold uppercase tracking-[0.1em] transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white text-[#0A0A0A]'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`min-h-[40px] rounded-[2px] text-xs font-bold uppercase tracking-[0.1em] transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white text-[#0A0A0A]'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Sign Up
              </button>
            </div>
          )}

          {/* MODE 1 & 2: LOG IN / SIGN UP */}
          {(mode === 'login' || mode === 'register') && (
            <form onSubmit={handlePrimarySubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-display-name"
                    className="block text-xs font-semibold text-neutral-300"
                  >
                    Full Name / Trader Handle
                  </label>
                  <input
                    id="auth-display-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Alex Quant"
                    className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#0A0A0A] px-3.5 py-2 text-sm text-white placeholder:text-neutral-600 focus:border-[#E5C27D] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-semibold text-neutral-300"
                >
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="trader@hydquant.local"
                  className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#0A0A0A] px-3.5 py-2 text-sm text-white placeholder:text-neutral-600 focus:border-[#E5C27D] focus:outline-none"
                />
              </div>

              {mode === 'register' ? (
                <PasswordStrengthBox
                  id="auth-password"
                  label="Combination Password"
                  value={password}
                  email={email}
                  onChange={setPassword}
                  autoComplete="new-password"
                  showPolicyChecklist
                />
              ) : (
                <div className="space-y-1.5">
                  <PasswordStrengthBox
                    id="auth-password"
                    label="Password"
                    value={password}
                    email={email}
                    onChange={setPassword}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    showPolicyChecklist={false}
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-semibold text-[#E5C27D] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C27D]"
                    >
                      Forgot password?
                    </button>
                  </div>
                </div>
              )}

              {/* Official Cloudflare Turnstile Human Verification Widget */}
              <HumanCheckWidget
                resetKey={challengeResetKey}
                onVerified={handleHumanVerified}
              />

              {error && (
                <div
                  role="alert"
                  className="rounded-[2px] border border-rose-500/40 bg-rose-950/40 px-3 py-2.5 text-xs text-rose-300"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={!canSubmitPrimary}
                className="cred-btn-primary min-h-[46px] w-full rounded-[2px] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.14em] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isSubmitting
                  ? mode === 'register'
                    ? 'Creating Account...'
                    : 'Signing In...'
                  : mode === 'register'
                    ? 'Create Account'
                    : 'Log In to Desk'}
              </button>
            </form>
          )}

          {/* MODE 3: FORGOT PASSWORD */}
          {mode === 'forgot' && (
            <div className="space-y-4">
              {forgotSentMessage ? (
                <div className="space-y-4">
                  <div
                    role="status"
                    className="rounded-[2px] border border-emerald-500/40 bg-emerald-950/35 p-4 text-xs text-emerald-200"
                  >
                    <div className="flex items-center gap-2 font-bold text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Verification Link Sent</span>
                    </div>
                    <p className="mt-1.5 leading-relaxed text-emerald-200/90">
                      {forgotSentMessage}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="cred-btn-primary min-h-[44px] w-full rounded-[2px] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.12em]"
                    >
                      Back to Log In
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotSentMessage(null);
                        setChallengeResetKey((k) => k + 1);
                      }}
                      className="min-h-[40px] w-full rounded-[2px] border border-white/15 bg-transparent px-4 py-2 text-xs font-semibold text-neutral-300 hover:border-white/40 hover:text-white transition-colors"
                    >
                      Send Another Reset Link
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleForgotSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="forgot-email"
                      className="block text-xs font-semibold text-neutral-300"
                    >
                      Registered Email Address
                    </label>
                    <input
                      id="forgot-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="trader@hydquant.local"
                      className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#0A0A0A] px-3.5 py-2 text-sm text-white placeholder:text-neutral-600 focus:border-[#E5C27D] focus:outline-none"
                    />
                  </div>

                  <HumanCheckWidget
                    resetKey={challengeResetKey}
                    onVerified={handleHumanVerified}
                  />

                  {error && (
                    <div
                      role="alert"
                      className="rounded-[2px] border border-rose-500/40 bg-rose-950/40 px-3 py-2.5 text-xs text-rose-300"
                    >
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={!canSubmitForgot}
                    className="cred-btn-primary min-h-[46px] w-full rounded-[2px] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.14em] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isSubmitting ? 'Sending Reset Link...' : 'Send Reset Link'}
                  </button>

                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="text-xs font-semibold text-[#E5C27D] hover:underline"
                    >
                      Back to Log In
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* MODE 4: VERIFIED EMAIL RESET LINK -> CHANGE PASSWORD */}
          {mode === 'reset' && (
            <div className="space-y-4">
              {resetCompletedMessage ? (
                <div className="space-y-4">
                  <div
                    role="status"
                    className="rounded-[2px] border border-emerald-500/40 bg-emerald-950/35 p-4 text-xs text-emerald-200"
                  >
                    <div className="flex items-center gap-2 font-bold text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Password Updated</span>
                    </div>
                    <p className="mt-1.5 leading-relaxed text-emerald-200/90">
                      {resetCompletedMessage}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="cred-btn-primary min-h-[46px] w-full rounded-[2px] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.14em]"
                  >
                    Continue to Log In
                  </button>
                </div>
              ) : resetVerifyState === 'verifying' ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-[2px] border border-white/10 bg-[#0A0A0A] px-4 py-8 text-center">
                  <Loader2 className="h-5 w-5 animate-spin text-[#E5C27D]" aria-hidden="true" />
                  <p className="text-xs font-semibold text-neutral-200">
                    Verifying your email reset link...
                  </p>
                </div>
              ) : resetVerifyState === 'invalid' ? (
                <div className="space-y-4">
                  <div
                    role="alert"
                    className="rounded-[2px] border border-rose-500/40 bg-rose-950/35 p-4 text-xs text-rose-200"
                  >
                    <div className="flex items-center gap-2 font-bold text-rose-300">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Verification Link Expired or Invalid</span>
                    </div>
                    <p className="mt-1.5 leading-relaxed">{resetVerifyError}</p>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="cred-btn-primary min-h-[44px] w-full rounded-[2px] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.12em]"
                    >
                      Request a New Reset Link
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="min-h-[40px] w-full rounded-[2px] border border-white/15 bg-transparent px-4 py-2 text-xs font-semibold text-neutral-300 hover:border-white/40 hover:text-white transition-colors"
                    >
                      Back to Log In
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleResetConfirmSubmit} className="space-y-4">
                  <div className="flex items-center gap-2 rounded-[2px] border border-emerald-500/35 bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Email link verified
                      {resetMaskedEmail ? ` for ${resetMaskedEmail}` : ''}
                    </span>
                  </div>

                  <PasswordStrengthBox
                    id="reset-new-password"
                    label="New Combination Password"
                    value={newPassword}
                    email={resetMaskedEmail || undefined}
                    onChange={setNewPassword}
                    placeholder="Create your new combination password"
                    autoComplete="new-password"
                    showPolicyChecklist
                  />

                  <div>
                    <label
                      htmlFor="reset-confirm-password"
                      className="block text-xs font-semibold text-neutral-300"
                    >
                      Confirm New Password
                    </label>
                    <input
                      id="reset-confirm-password"
                      type="password"
                      required
                      autoComplete="new-password"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#0A0A0A] px-3.5 py-2 text-sm text-white placeholder:text-neutral-600 focus:border-[#E5C27D] focus:outline-none"
                    />
                    {confirmNewPassword.length > 0 && !passwordsMatch && (
                      <p className="mt-1 text-[11px] font-medium text-rose-400">
                        Passwords do not match.
                      </p>
                    )}
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-[2px] border border-rose-500/40 bg-rose-950/40 px-3 py-2.5 text-xs text-rose-300"
                    >
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={!canSubmitReset}
                    className="cred-btn-primary min-h-[46px] w-full rounded-[2px] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.14em] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isSubmitting ? 'Updating Password...' : 'Update Password'}
                  </button>
                </form>
              )}
            </div>
          )}

          <div className="mt-5 flex items-start gap-2 border-t border-white/10 pt-4 text-[11px] leading-relaxed text-neutral-500">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5C27D]" aria-hidden="true" />
            <span>
              Accounts enforce scrypt password hashing, single-use email reset verification links, and server-verified Cloudflare Turnstile protection.
            </span>
          </div>
        </div>

        <div className="text-center text-xs text-neutral-600">
          HydQuant · Stock Price Predictions &amp; Risk-Free Paper Trading
        </div>
      </section>
    </div>
  );
}
