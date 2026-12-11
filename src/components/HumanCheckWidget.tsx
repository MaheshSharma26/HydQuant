import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, Copy, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  formatTurnstileClientError,
  type TurnstileClientErrorInfo,
} from '../shared/turnstileErrors';
import type { HumanChallengeMode, HumanChallengeResponse } from '../shared/types';

export interface VerifiedHumanToken {
  mode: HumanChallengeMode;
  turnstile_verification_token?: string;
  turnstile_token?: string;
  challenge_token?: string;
  challenge_nonce?: string;
}

interface HumanCheckWidgetProps {
  resetKey: number;
  onVerified: (verified: VerifiedHumanToken | null) => void;
}

interface TurnstileApi {
  render: (
    container: string | HTMLElement,
    options: {
      sitekey: string;
      theme?: 'light' | 'dark' | 'auto';
      size?: 'normal' | 'compact' | 'flexible';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'timeout-callback'?: () => void;
      'unsupported-callback'?: () => void;
      'error-callback'?: (errorCode?: string | number) => boolean | void;
    }
  ) => string;
  getResponse: (widgetId?: string) => string | undefined;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
    onloadTurnstileCallback?: () => void;
  }
}

const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onloadTurnstileCallback&render=explicit';

let turnstileScriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstileScript(): Promise<TurnstileApi> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser window unavailable'));
  }
  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }
  if (turnstileScriptPromise) {
    return turnstileScriptPromise;
  }

  turnstileScriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const finish = () => {
      if (window.turnstile) {
        resolve(window.turnstile);
      } else {
        turnstileScriptPromise = null;
        reject(new Error('Cloudflare Turnstile script loaded without API'));
      }
    };

    window.onloadTurnstileCallback = finish;

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${TURNSTILE_SCRIPT_SRC}"]`
    );
    if (existing) {
      existing.addEventListener('load', finish, { once: true });
      existing.addEventListener(
        'error',
        () => {
          turnstileScriptPromise = null;
          reject(new Error('Failed to load Cloudflare Turnstile script'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onerror = () => {
      turnstileScriptPromise = null;
      reject(new Error('Failed to load Cloudflare Turnstile script'));
    };
    document.head.appendChild(script);
  });

  return turnstileScriptPromise;
}

/**
 * Cloudflare Turnstile Integration (WeWeb-style client + server verification flow):
 * 1) Renders official Cloudflare Turnstile into #cf-turnstile-container via turnstile.render().
 * 2) On pass, captures token (callback / turnstile.getResponse()) and immediately verifies it
 *    server-side via POST /api/auth/verify-turnstile -> Cloudflare siteverify API.
 * 3) Unlocks the parent form's Sign In / Create Account button only when server returns success: true.
 */
export function HumanCheckWidget({ resetKey, onVerified }: HumanCheckWidgetProps) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'verifying' | 'verified' | 'error'>(
    'loading'
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [clientError, setClientError] = useState<TurnstileClientErrorInfo | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);
  const [challenge, setChallenge] = useState<HumanChallengeResponse | null>(null);
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  const fetchChallenge = useCallback(async () => {
    setStatus('loading');
    setErrorMsg(null);
    setClientError(null);
    onVerified(null);
    try {
      const res = await fetch('/api/auth/challenge');
      if (!res.ok) throw new Error('Failed to load Cloudflare Turnstile configuration.');
      const data = (await res.json()) as HumanChallengeResponse;
      setChallenge(data);
      setStatus('ready');
    } catch {
      setChallenge(null);
      setStatus('error');
      setErrorMsg('Could not load Cloudflare Turnstile.');
    }
  }, [onVerified]);

  useEffect(() => {
    void fetchChallenge();
  }, [fetchChallenge, resetKey]);

  // Mount official Cloudflare Turnstile widget into #cf-turnstile-container
  useEffect(() => {
    if (challenge?.mode !== 'cloudflare_turnstile' || !challenge.site_key) {
      return;
    }
    let cancelled = false;

    const verifyTokenWithServer = async (rawToken: string) => {
      setStatus('verifying');
      setErrorMsg(null);
      try {
        const res = await fetch('/api/auth/verify-turnstile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: rawToken }),
        });
        const data = (await res.json()) as {
          success?: boolean;
          verification_token?: string;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !data.success || !data.verification_token) {
          setStatus('error');
          setErrorMsg(data.error || 'Cloudflare verification rejected. Please retry.');
          onVerified(null);
          return;
        }
        setStatus('verified');
        onVerified({
          mode: 'cloudflare_turnstile',
          turnstile_verification_token: data.verification_token,
          turnstile_token: rawToken,
        });
      } catch {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg('Unable to reach verification server.');
          onVerified(null);
        }
      }
    };

    const mountWidget = async () => {
      try {
        const api = await loadTurnstileScript();
        if (cancelled || !turnstileContainerRef.current) return;

        if (turnstileWidgetIdRef.current) {
          try {
            api.remove(turnstileWidgetIdRef.current);
          } catch {
            // Ignore cleanup errors
          }
          turnstileWidgetIdRef.current = null;
        }

        turnstileContainerRef.current.innerHTML = '';
        const widgetId = api.render(turnstileContainerRef.current, {
          sitekey: challenge.site_key!,
          theme: 'dark',
          size: 'flexible',
          callback: (token: string) => {
            if (cancelled) return;
            const resolvedToken = token || api.getResponse(widgetId) || '';
            if (resolvedToken) {
              void verifyTokenWithServer(resolvedToken);
            }
          },
          'expired-callback': () => {
            if (cancelled) return;
            setStatus('ready');
            setClientError(null);
            setErrorMsg('Verification expired. Complete the check again.');
            onVerified(null);
          },
          'timeout-callback': () => {
            if (cancelled) return;
            const info = formatTurnstileClientError('110600', window.location.hostname);
            setStatus('error');
            setClientError(info);
            setErrorMsg(info.message);
            onVerified(null);
          },
          'unsupported-callback': () => {
            if (cancelled) return;
            setStatus('error');
            setClientError(null);
            setErrorMsg('This browser environment is not supported by Cloudflare Turnstile.');
            onVerified(null);
          },
          'error-callback': (errorCode?: string | number) => {
            if (cancelled) return true;
            const info = formatTurnstileClientError(errorCode, window.location.hostname);
            setStatus('error');
            setClientError(info);
            setErrorMsg(info.message);
            onVerified(null);
            return true;
          },
        });
        turnstileWidgetIdRef.current = widgetId;
      } catch {
        if (!cancelled) {
          setStatus('error');
          setClientError(null);
          setErrorMsg('Failed to load Cloudflare Turnstile script.');
          onVerified(null);
        }
      }
    };

    void mountWidget();

    return () => {
      cancelled = true;
      if (turnstileWidgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(turnstileWidgetIdRef.current);
        } catch {
          // Ignore cleanup errors
        }
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [challenge, onVerified]);

  const handleRetry = () => {
    setClientError(null);
    setErrorMsg(null);
    if (turnstileWidgetIdRef.current && window.turnstile) {
      setStatus('ready');
      onVerified(null);
      try {
        window.turnstile.reset(turnstileWidgetIdRef.current);
        return;
      } catch {
        // Fallback to full reload
      }
    }
    void fetchChallenge();
  };

  const handleCopyHostname = async (host: string) => {
    try {
      await navigator.clipboard.writeText(host);
      setCopiedHost(true);
      window.setTimeout(() => setCopiedHost(false), 1800);
    } catch {
      // Clipboard API unavailable in some frames
    }
  };

  return (
    <div
      className={`rounded-[2px] border px-3.5 py-3 transition-colors ${
        status === 'verified'
          ? 'border-emerald-500/40 bg-emerald-950/25'
          : status === 'error'
            ? 'border-rose-500/40 bg-rose-950/25'
            : 'border-white/15 bg-[#0A0A0A]'
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-neutral-200">
          <ShieldCheck className="h-3.5 w-3.5 text-[#E5C27D]" aria-hidden="true" />
          <span>Cloudflare Turnstile</span>
        </div>
        {status === 'verified' ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Server Verified</span>
          </span>
        ) : status === 'verifying' || status === 'loading' ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#E5C27D]">
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            <span>{status === 'verifying' ? 'Validating token...' : 'Loading widget...'}</span>
          </span>
        ) : status === 'error' ? (
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E5C27D] hover:underline"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Retry
          </button>
        ) : (
          <span className="text-[10px] uppercase tracking-[0.12em] text-neutral-500">
            Bot Protection
          </span>
        )}
      </div>

      {/* Dedicated Cloudflare Turnstile DOM target (#cf-turnstile-container) */}
      <div
        id="cf-turnstile-container"
        ref={turnstileContainerRef}
        className="min-h-[65px] w-full overflow-x-auto"
      />

      {clientError?.isDomainError && clientError.hostname ? (
        <div
          role="alert"
          className="mt-2 rounded-[2px] border border-rose-500/40 bg-[#121212] px-3 py-2 text-[11px] text-rose-200"
        >
          <p className="font-bold text-rose-300">{clientError.title}</p>
          <p className="mt-1 leading-relaxed text-neutral-300">
            Add this hostname in{' '}
            <span className="font-semibold text-white">
              Cloudflare Dashboard → Turnstile → Hostname Management
            </span>
            , then click Retry:
          </p>
          <div className="mt-1.5 flex items-center justify-between gap-2 rounded-[2px] border border-white/15 bg-[#0A0A0A] px-2 py-1">
            <code className="truncate font-mono text-[11px] font-semibold text-white">
              {clientError.hostname}
            </code>
            <button
              type="button"
              onClick={() => void handleCopyHostname(clientError.hostname!)}
              className="inline-flex shrink-0 items-center gap-1 rounded-[2px] bg-white px-2 py-0.5 text-[10px] font-bold text-[#0A0A0A] hover:bg-neutral-200"
            >
              {copiedHost ? (
                <>
                  <Check className="h-3 w-3" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        errorMsg && (
          <p role="alert" className="mt-2 text-[11px] font-medium text-rose-400">
            {clientError?.title ? `${clientError.title}: ${errorMsg}` : errorMsg}
          </p>
        )
      )}
    </div>
  );
}
