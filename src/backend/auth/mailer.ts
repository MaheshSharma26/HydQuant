import nodemailer from 'nodemailer';

export type EmailTransportMode = 'resend' | 'smtp' | 'unconfigured';

export class EmailTransportNotConfiguredError extends Error {
  constructor() {
    super(
      'Email delivery is not configured yet. Add RESEND_API_KEY (or SMTP_HOST, SMTP_USER, SMTP_PASS) in Secrets or .env to send password reset links.'
    );
    this.name = 'EmailTransportNotConfiguredError';
  }
}

function sanitizeEnv(value?: string): string {
  return (value || '').trim().replace(/^["']|["']$/g, '').trim();
}

export function getEmailTransportConfig(): {
  mode: EmailTransportMode;
  configured: boolean;
  from: string;
  resendApiKey?: string;
  smtp?: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
  };
} {
  const resendApiKey = sanitizeEnv(process.env.RESEND_API_KEY);
  const emailFrom = sanitizeEnv(process.env.EMAIL_FROM || process.env.SMTP_FROM);

  if (resendApiKey) {
    return {
      mode: 'resend',
      configured: true,
      from: emailFrom || 'HydQuant <onboarding@resend.dev>',
      resendApiKey,
    };
  }

  const smtpHost = sanitizeEnv(process.env.SMTP_HOST);
  const smtpUser = sanitizeEnv(process.env.SMTP_USER);
  const smtpPass = sanitizeEnv(process.env.SMTP_PASS);
  const rawPort = Number(sanitizeEnv(process.env.SMTP_PORT) || '465');
  const smtpPort = Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : 465;

  if (smtpHost && smtpUser && smtpPass) {
    return {
      mode: 'smtp',
      configured: true,
      from: emailFrom || `HydQuant <${smtpUser}>`,
      smtp: {
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        user: smtpUser,
        pass: smtpPass,
      },
    };
  }

  return {
    mode: 'unconfigured',
    configured: false,
    from: emailFrom || 'HydQuant <no-reply@hydquant.local>',
  };
}

const SAFE_HOST_PATTERN = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/;

/**
 * Safely constructs the password reset verification link.
 * Prefers configured APP_URL; otherwise validates request protocol + host strictly
 * to prevent Host-header poisoning or open-redirect injection.
 */
export function buildSafePasswordResetUrl(
  rawToken: string,
  options?: { appUrl?: string; requestProtocol?: string; requestHost?: string }
): string {
  const configuredAppUrl = sanitizeEnv(options?.appUrl ?? process.env.APP_URL);
  let baseOrigin = 'http://localhost:3000';

  if (configuredAppUrl) {
    try {
      const parsed = new URL(configuredAppUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        baseOrigin = parsed.origin;
      }
    } catch {
      // Fall through to validated request host
    }
  } else if (options?.requestHost && SAFE_HOST_PATTERN.test(options.requestHost.trim())) {
    const cleanHost = options.requestHost.trim();
    const isLocal = cleanHost.startsWith('localhost') || cleanHost.startsWith('127.0.0.1');
    const proto = options.requestProtocol === 'https' || !isLocal ? 'https' : 'http';
    baseOrigin = `${proto}://${cleanHost}`;
  }

  const url = new URL('/', baseOrigin);
  url.searchParams.set('reset_token', rawToken);
  return url.toString();
}

export function escapeHtml(input: string): string {
  return String(input || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function sendPasswordResetEmail(params: {
  toEmail: string;
  displayName: string;
  resetUrl: string;
  expiresMinutes: number;
}): Promise<{ mode: EmailTransportMode }> {
  const cfg = getEmailTransportConfig();
  if (!cfg.configured) {
    throw new EmailTransportNotConfiguredError();
  }

  const safeName = escapeHtml(params.displayName || 'Trader');
  const safeUrl = escapeHtml(params.resetUrl);
  const subject = 'Reset your HydQuant password';

  const textBody = [
    `Hi ${params.displayName || 'Trader'},`,
    '',
    'We received a request to reset your HydQuant account password.',
    `Verify and set a new password using this single-use link (expires in ${params.expiresMinutes} minutes):`,
    params.resetUrl,
    '',
    'If you did not request a password reset, you can safely ignore this email.',
  ].join('\n');

  const htmlBody = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;color:#0B1F4B;">
      <div style="display:inline-block;background:#0B1F4B;color:#FCD72B;font-weight:800;font-size:16px;padding:6px 12px;border-radius:8px;letter-spacing:0.04em;">HQ</div>
      <h2 style="margin:20px 0 8px;font-size:20px;color:#0B1F4B;">Reset your password</h2>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
        Hi ${safeName}, click the button below to verify your email link and create a new combination password for your HydQuant account.
      </p>
      <p style="margin:24px 0;">
        <a href="${safeUrl}" style="display:inline-block;background:#0B1F4B;color:#FCD72B;font-weight:700;font-size:14px;text-decoration:none;padding:12px 24px;border-radius:9999px;">
          Verify Email &amp; Reset Password
        </a>
      </p>
      <p style="margin:0 0 8px;font-size:12px;color:#64748B;">
        This single-use link expires in ${params.expiresMinutes} minutes. If the button does not open, paste this URL into your browser:
      </p>
      <p style="margin:0 0 16px;font-size:12px;word-break:break-all;color:#1D4ED8;">${safeUrl}</p>
      <hr style="border:none;border-top:1px solid #E2E8F0;margin:16px 0;" />
      <p style="margin:0;font-size:11px;color:#64748B;">
        If you did not request this password reset, no changes were made to your account.
      </p>
    </div>
  `.trim();

  if (cfg.mode === 'resend' && cfg.resendApiKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: cfg.from,
        to: [params.toEmail],
        subject,
        text: textBody,
        html: htmlBody,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      throw new Error('Email provider rejected the reset email request. Check RESEND_API_KEY and EMAIL_FROM.');
    }
    return { mode: 'resend' };
  }

  if (cfg.mode === 'smtp' && cfg.smtp) {
    const transporter = nodemailer.createTransport({
      host: cfg.smtp.host,
      port: cfg.smtp.port,
      secure: cfg.smtp.secure,
      auth: {
        user: cfg.smtp.user,
        pass: cfg.smtp.pass,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
    });

    await transporter.sendMail({
      from: cfg.from,
      to: params.toEmail,
      subject,
      text: textBody,
      html: htmlBody,
    });
    return { mode: 'smtp' };
  }

  throw new EmailTransportNotConfiguredError();
}
