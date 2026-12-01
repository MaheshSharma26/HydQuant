export interface TurnstileClientErrorInfo {
  code: string;
  title: string;
  message: string;
  isDomainError: boolean;
  hostname?: string;
}

/**
 * Maps official Cloudflare Turnstile client error codes (from error-callback)
 * into actionable user-facing guidance.
 */
export function formatTurnstileClientError(
  rawCode?: string | number | null,
  hostname?: string
): TurnstileClientErrorInfo {
  const code = String(rawCode ?? '').trim();
  const cleanHost = (hostname || '').trim();

  if (code === '110200') {
    return {
      code: '110200',
      title: 'Domain Not Authorized (Error 110200)',
      message: cleanHost
        ? `Add "${cleanHost}" under Cloudflare Dashboard → Turnstile → Widget Settings → Hostname Management, wait ~60s, then click Retry.`
        : 'Add this site hostname under Cloudflare Dashboard → Turnstile → Widget Settings → Hostname Management, wait ~60s, then click Retry.',
      isDomainError: true,
      hostname: cleanHost || undefined,
    };
  }

  if (code === '110100' || code === '110110' || code === '400020') {
    return {
      code,
      title: `Invalid Site Key (Error ${code})`,
      message:
        'Check that TURNSTILE_SITE_KEY matches the Site Key from your Cloudflare Turnstile widget.',
      isDomainError: false,
    };
  }

  if (code === '110600' || code === '110620') {
    return {
      code,
      title: `Verification Timed Out (Error ${code})`,
      message: 'The Cloudflare challenge expired before completing. Click Retry to run it again.',
      isDomainError: false,
    };
  }

  if (code) {
    return {
      code,
      title: `Cloudflare Turnstile Error ${code}`,
      message: 'Cloudflare Turnstile could not verify your browser. Click Retry to try again.',
      isDomainError: false,
    };
  }

  return {
    code: 'unknown',
    title: 'Verification Failed',
    message: 'Cloudflare Turnstile could not verify your browser. Click Retry to try again.',
    isDomainError: false,
  };
}

/**
 * Maps Cloudflare siteverify error-codes into non-sensitive troubleshooting messages.
 */
export function formatSiteVerifyError(errorCodes?: string[]): string {
  const codes = Array.isArray(errorCodes) ? errorCodes : [];
  if (codes.includes('invalid-input-secret') || codes.includes('missing-input-secret')) {
    return 'Cloudflare rejected TURNSTILE_SECRET_KEY. Verify your Secret Key in Secrets matches this Site Key.';
  }
  if (codes.includes('timeout-or-duplicate')) {
    return 'Turnstile token expired or was already used. Please retry the Cloudflare widget.';
  }
  if (codes.includes('invalid-input-response') || codes.includes('missing-input-response')) {
    return 'Invalid Turnstile response token. Please complete the Cloudflare check again.';
  }
  return 'Cloudflare Turnstile verification failed. Please retry the widget.';
}
