import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { evaluatePasswordPolicy } from '../shared/passwordPolicy';
import type { AuthLoginResult, AuthSessionResponse } from '../shared/types';
import { HumanCheckWidget, type VerifiedHumanToken } from './HumanCheckWidget';
import { HydQuantLogo } from './HydQuantLogo';
import { PasswordStrengthBox } from './PasswordStrengthBox';
import { ProfitGainVisualizer } from './ProfitGainVisualizer';

interface AuthScreenProps {
  initialMode?: 'login' | 'register';
  pendingTicker?: string | null;
  onBackToHome: () => void;
  onAuthenticated: (session: AuthSessionResponse) => void;
}

export function AuthScreen({
  initialMode = 'login',
  pendingTicker,
  onBackToHome,
  onAuthenticated,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [hasUsers, setHasUsers] = useState<boolean | null>(null);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [humanToken, setHumanToken] = useState<VerifiedHumanToken | null>(null);
  const [challengeResetKey, setChallengeResetKey] = useState(0);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        const res = await fetch('/api/auth/status');
        if (res.ok && active) {
          const data = (await res.json()) as { has_users?: boolean };
          const exists = Boolean(data.has_users);
          setHasUsers(exists);
          if (!exists && initialMode === 'login') {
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
  }, [initialMode]);

  const handleHumanVerified = useCallback((verified: VerifiedHumanToken | null) => {
    setHumanToken(verified);
  }, []);

  const passwordPolicy = evaluatePasswordPolicy(password, email);
  const canSubmitPrimary =
    !isSubmitting &&
    humanToken !== null &&
    email.trim().length > 0 &&
    password.length > 0 &&
    (mode === 'login' || (displayName.trim().length >= 2 && passwordPolicy.valid));

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError(null);
    setChallengeResetKey((k) => k + 1);
  };

  const handlePrimarySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!humanToken) {
      setError('Complete the Cloudflare Turnstile verification check before continuing.');
      return;
    }
    if (mode === 'register' && !passwordPolicy.valid) {
      setError(
        'Your password does not meet all combination criteria. Use uppercase, lowercase, numbers, and symbols — or click Suggest Strong Password.'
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

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-white text-[#0B1F4B] lg:flex-row">
      {/* LEFT PANEL: Alpaca Signature Yellow & Deep Royal Blue Brand Showcase */}
      <section className="relative flex flex-col justify-between border-b border-amber-300 bg-gradient-to-br from-[#FCD72B] via-[#FEF08A] to-[#FFFBEB] p-6 sm:p-8 lg:w-[48%] lg:border-r lg:border-b-0 lg:p-10">
        {/* Top-left Logo + Back to Home */}
        <div className="flex items-center justify-between gap-4">
          <HydQuantLogo size="lg" />
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#0B1F4B]/20 bg-white/90 px-4 py-1.5 text-xs font-bold text-[#0B1F4B] hover:bg-white transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
        </div>

        {/* Center-left Headline + Live Market Going Up Animation */}
        <div className="my-8 space-y-6 lg:my-10">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#0B1F4B] sm:text-3xl lg:text-4xl [text-wrap:balance]">
              Trade Smarter Across NSE, BSE &amp; Foreign Stocks
            </h1>
            <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-[#0B1F4B]/80">
              Create your secured HydQuant account to unlock calibrated Walk-Forward ML signals, High-Risk vs. Low-Risk guidance, deterministic ATR risk sizing, and 72-hour news impact analysis.
            </p>
          </div>

          <ProfitGainVisualizer variant="hero" />
        </div>

        {/* Bottom Left Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#0B1F4B]/15 pt-4 text-xs font-semibold text-[#0B1F4B]/75">
          <span>NSE (.NS) · BSE (.BO) · NASDAQ / NYSE</span>
          <span className="font-mono">Cloudflare Turnstile &amp; Scrypt Protected</span>
        </div>
      </section>

      {/* RIGHT PANEL: Crisp Alpaca-Style White Auth Card */}
      <section className="flex flex-1 flex-col justify-between bg-[#F8FAFC] p-6 sm:p-8 lg:p-12">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="font-semibold text-[#0B1F4B]">HydQuant Account Portal</span>
          <button
            type="button"
            onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
            className="font-bold text-[#1D4ED8] hover:underline"
          >
            {mode === 'login' ? 'Need an account? Sign up' : 'Already have an account? Log in'}
          </button>
        </div>

        <div className="mx-auto my-8 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <h2
                id="auth-form-heading"
                className="font-display text-xl font-extrabold text-[#0B1F4B]"
              >
                {mode === 'login' ? 'Log in to HydQuant' : 'Create your HydQuant account'}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {pendingTicker
                  ? `Authenticate to analyze ${pendingTicker} on the live Trading Desk.`
                  : hasUsers === false
                    ? 'Create your first secured trader account to open the desk.'
                    : mode === 'login'
                      ? 'Welcome back. Complete the Cloudflare Turnstile check to enter your desk.'
                      : 'Starts with $10,000 US or ₹1,00,000 NSE/BSE paper capital.'}
              </p>
            </div>
            <Lock className="h-5 w-5 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
          </div>

          {/* Segmented Log In / Sign Up Switcher */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mb-5 grid grid-cols-2 rounded-full border border-amber-300/80 bg-[#FFFBEB] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`min-h-[40px] rounded-full text-xs font-bold transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-[#0B1F4B] text-[#FCD72B] shadow-xs'
                  : 'text-[#0B1F4B]/70 hover:text-[#0B1F4B]'
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => switchMode('register')}
              className={`min-h-[40px] rounded-full text-xs font-bold transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-[#0B1F4B] text-[#FCD72B] shadow-xs'
                  : 'text-[#0B1F4B]/70 hover:text-[#0B1F4B]'
              }`}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={handlePrimarySubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-display-name"
                  className="block text-xs font-semibold text-[#0B1F4B]"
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
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0B1F4B] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-[#0B1F4B]"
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
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0B1F4B] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100 focus:outline-none"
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
            )}

            {/* Official Cloudflare Turnstile Human Verification Widget */}
            <HumanCheckWidget
              resetKey={challengeResetKey}
              onVerified={handleHumanVerified}
            />

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={!canSubmitPrimary}
              className="min-h-[46px] w-full rounded-full bg-[#0B1F4B] px-4 py-2.5 text-sm font-bold text-[#FCD72B] hover:bg-[#15316F] disabled:cursor-not-allowed disabled:opacity-45 transition-colors"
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

          <div className="mt-5 flex items-start gap-2 border-t border-slate-100 pt-4 text-[11px] leading-relaxed text-slate-600">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
            <span>
              Accounts enforce scrypt password hashing and server-verified Cloudflare Turnstile bot protection.
            </span>
          </div>
        </div>

        <div className="text-center text-xs text-slate-500">
          HydQuant · Quantitative ML &amp; Multi-Market Paper Trading Copilot
        </div>
      </section>
    </div>
  );
}
