import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { evaluatePasswordPolicy } from '../../shared/passwordPolicy.ts';
import { formatSiteVerifyError } from '../../shared/turnstileErrors.ts';
import type {
  AuthLoginResult,
  AuthSessionResponse,
  AuthUser,
  HumanChallengeResponse,
  TotpSetupResponse,
} from '../../shared/types.ts';
import {
  consumePasswordResetTokenAndSetPassword,
  createPasswordResetTokenRecord,
  createUserRecord,
  disableUserTotp,
  enableUserTotp,
  findPasswordResetTokenByHash,
  findUserByEmail,
  findUserById,
  findUserSecurityById,
  getDatabase,
  setPendingTotpSecret,
  updateUserBackupCodes,
  updateUserDisplayName,
  updateUserPasswordHash,
} from '../db/database.ts';
import {
  buildOtpAuthUri,
  generateBackupCodes,
  generateQrCodeDataUrl,
  generateTotpSecret,
  hashBackupCode,
  verifyTotpCode,
} from './totp.ts';

// Signing key: read from process.env.SESSION_SECRET or fall back to an ephemeral 32-byte key in memory
const SESSION_SECRET_BUFFER = process.env.SESSION_SECRET?.trim()
  ? crypto.createHash('sha256').update(process.env.SESSION_SECRET.trim()).digest()
  : crypto.randomBytes(32);

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const CHALLENGE_TTL_MS = 1000 * 60 * 5; // 5 minutes
const PASSWORD_RESET_TTL_MS = 1000 * 60 * 30; // 30 minutes
const RESET_RATE_WINDOW_MS = 1000 * 60 * 15; // 15 minutes
const RESET_RATE_MAX_REQUESTS = 5;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESET_TOKEN_REGEX = /^[a-f0-9]{64}$/i;

const resetRateBuckets = new Map<string, number[]>();

function signPayload(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET_BUFFER)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedPayload<T>(token: string): T | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET_BUFFER)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf-8');
  const expectedBuf = Buffer.from(expectedSig, 'utf-8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as T;
  } catch {
    return null;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;

  const expectedBuf = Buffer.from(hashHex, 'hex');
  const actualBuf = crypto.scryptSync(password, salt, expectedBuf.length);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

const TURNSTILE_SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
// Official Cloudflare Turnstile public always-pass testing keys (developers.cloudflare.com/turnstile/troubleshooting/testing/)
// Used automatically in preview/dev until production TURNSTILE_SITE_KEY & TURNSTILE_SECRET_KEY are set in environment secrets.
const CLOUDFLARE_PUBLIC_TEST_SITE_KEY = '1x00000000000000000000AA';
const CLOUDFLARE_PUBLIC_TEST_SECRET_KEY = '1x0000000000000000000000000000000AA';

export interface LocalHumanChallengeResponse extends HumanChallengeResponse {
  mode: 'local_shield';
  challenge_token: string;
  nonce: string;
}

function sanitizeEnvKey(value?: string): string {
  return (value || '').trim().replace(/^["']|["']$/g, '').trim();
}

export function getTurnstileConfig(): {
  configured: boolean;
  usingTestKeys: boolean;
  siteKey: string;
  secretKey: string;
} {
  const envSiteKey = sanitizeEnvKey(
    process.env.TURNSTILE_SITE_KEY ||
      process.env.VITE_TURNSTILE_SITE_KEY ||
      process.env.CLOUDFLARE_TURNSTILE_SITE_KEY
  );
  const envSecretKey = sanitizeEnvKey(
    process.env.TURNSTILE_SECRET_KEY || process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY
  );
  const hasProdKeys = Boolean(envSiteKey && envSecretKey);
  return {
    configured: true,
    usingTestKeys: !hasProdKeys,
    siteKey: hasProdKeys ? envSiteKey : CLOUDFLARE_PUBLIC_TEST_SITE_KEY,
    secretKey: hasProdKeys ? envSecretKey : CLOUDFLARE_PUBLIC_TEST_SECRET_KEY,
  };
}

async function verifyCloudflareTurnstileDetailed(
  token: string,
  remoteIp?: string
): Promise<{ success: boolean; errorCodes?: string[] }> {
  const { secretKey } = getTurnstileConfig();
  const trimmed = String(token || '').trim();
  if (!trimmed || trimmed.length > 2048) {
    return { success: false, errorCodes: ['missing-input-response'] };
  }

  try {
    const body = new URLSearchParams({
      secret: secretKey,
      response: trimmed,
    });
    if (remoteIp && remoteIp.length <= 64) {
      body.set('remoteip', remoteIp);
    }

    const res = await fetch(TURNSTILE_SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) return { success: false, errorCodes: ['siteverify-http-error'] };
    const data = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
    return {
      success: data.success === true,
      errorCodes: Array.isArray(data['error-codes']) ? data['error-codes'] : undefined,
    };
  } catch {
    return { success: false, errorCodes: ['siteverify-network-error'] };
  }
}

/**
 * Verifies a Cloudflare Turnstile client token server-side against Cloudflare's official
 * siteverify API (free tier up to 1M verifications/month). Fails closed on any error.
 */
export async function verifyCloudflareTurnstile(
  token: string,
  remoteIp?: string
): Promise<boolean> {
  const result = await verifyCloudflareTurnstileDetailed(token, remoteIp);
  return result.success;
}

/**
 * Issues a short-lived HMAC-signed server proof token once Cloudflare's siteverify API
 * confirms a user's Turnstile challenge passed (prevents duplicate-token rejection on form submit).
 */
export function issueTurnstileProofToken(): string {
  const now = Date.now();
  return signPayload({
    typ: 'turnstile_verified',
    jti: crypto.randomBytes(12).toString('hex'),
    iat: now,
    exp: now + CHALLENGE_TTL_MS,
  });
}

export function verifyTurnstileProofToken(proofToken: string): boolean {
  const parsed = verifySignedPayload<{ typ?: string; exp?: number }>(proofToken);
  if (!parsed || parsed.typ !== 'turnstile_verified' || !parsed.exp) {
    return false;
  }
  return Date.now() <= parsed.exp;
}

export async function verifyTurnstileAndIssueProof(
  token: string,
  remoteIp?: string
): Promise<{ success: boolean; verification_token?: string; error?: string }> {
  const result = await verifyCloudflareTurnstileDetailed(token, remoteIp);
  if (!result.success) {
    return {
      success: false,
      error: formatSiteVerifyError(result.errorCodes),
    };
  }
  return {
    success: true,
    verification_token: issueTurnstileProofToken(),
  };
}

/**
 * Issues a signed local HMAC human-verification challenge token.
 */
export function issueHumanChallenge(): LocalHumanChallengeResponse {
  const nonce = crypto.randomBytes(16).toString('hex');
  const now = Date.now();
  const challengeToken = signPayload({
    typ: 'human_challenge',
    nonce,
    iat: now,
    exp: now + CHALLENGE_TTL_MS,
  });
  return {
    mode: 'local_shield',
    challenge_token: challengeToken,
    nonce,
    issued_at: new Date(now).toISOString(),
  };
}

/**
 * Issues Cloudflare Turnstile widget configuration for the login/signup form.
 */
export function issueAuthChallenge(): HumanChallengeResponse {
  const cfg = getTurnstileConfig();
  return {
    mode: 'cloudflare_turnstile',
    site_key: cfg.siteKey,
    using_test_keys: cfg.usingTestKeys,
    issued_at: new Date().toISOString(),
  };
}

export function verifyHumanChallenge(challengeToken: string, nonce: string): boolean {
  const parsed = verifySignedPayload<{ typ?: string; nonce?: string; exp?: number }>(
    challengeToken
  );
  if (!parsed || parsed.typ !== 'human_challenge' || !parsed.nonce || !parsed.exp) {
    return false;
  }
  if (Date.now() > parsed.exp) return false;

  const expected = Buffer.from(parsed.nonce, 'utf-8');
  const actual = Buffer.from(String(nonce || ''), 'utf-8');
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export async function verifyAuthHumanCheck(input: {
  turnstileVerificationToken?: string;
  turnstileToken?: string;
  challengeToken?: string;
  challengeNonce?: string;
  remoteIp?: string;
}): Promise<boolean> {
  if (input.turnstileVerificationToken && verifyTurnstileProofToken(input.turnstileVerificationToken)) {
    return true;
  }
  if (input.turnstileToken) {
    return verifyCloudflareTurnstile(input.turnstileToken, input.remoteIp);
  }
  if (input.challengeToken && input.challengeNonce) {
    return verifyHumanChallenge(input.challengeToken, input.challengeNonce);
  }
  return false;
}

export function issueSessionToken(user: AuthUser): string {
  return signPayload({
    typ: 'session',
    sub: user.id,
    email: user.email,
    exp: Date.now() + TOKEN_TTL_MS,
  });
}

export function verifySessionToken(
  token: string,
  db: DatabaseSync = getDatabase()
): AuthUser | null {
  const parsed = verifySignedPayload<{ typ?: string; sub?: number; exp?: number }>(token);
  if (!parsed || !parsed.sub || !parsed.exp || Date.now() > parsed.exp) {
    return null;
  }
  if (parsed.typ && parsed.typ !== 'session') return null;
  return findUserById(parsed.sub, db);
}

export function assertStrongPassword(password: string, email?: string): void {
  const result = evaluatePasswordPolicy(password, email);
  if (!result.valid) {
    const missing = result.checks
      .filter((c) => !c.passed)
      .map((c) => c.label)
      .join(', ');
    throw new Error(`Password does not meet security criteria: ${missing}.`);
  }
}

export function registerUser(
  input: { email: string; displayName: string; password: string },
  db: DatabaseSync = getDatabase()
): AuthSessionResponse {
  const email = input.email.trim().toLowerCase();
  const displayName = input.displayName.trim();
  const password = input.password;

  if (!EMAIL_REGEX.test(email)) {
    throw new Error('Enter a valid email address.');
  }
  if (displayName.length < 2 || displayName.length > 60) {
    throw new Error('Display name must be between 2 and 60 characters.');
  }
  assertStrongPassword(password, email);

  const existing = findUserByEmail(email, db);
  if (existing) {
    throw new Error('An account with this email already exists. Log in instead.');
  }

  const passwordHash = hashPassword(password);
  const user = createUserRecord({ email, displayName, passwordHash }, db);
  const token = issueSessionToken(user);
  return { token, user };
}

export function authenticateUser(
  input: { email: string; password: string },
  db: DatabaseSync = getDatabase()
): AuthLoginResult {
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (!EMAIL_REGEX.test(email) || !password) {
    throw new Error('Enter both your email address and password.');
  }

  const record = findUserByEmail(email, db);
  if (!record || !verifyPassword(password, record.password_hash)) {
    throw new Error('Invalid email or password.');
  }

  if (record.totp_enabled && record.totp_secret) {
    const mfaChallengeToken = signPayload({
      typ: 'mfa_step',
      sub: record.id,
      exp: Date.now() + CHALLENGE_TTL_MS,
    });
    return {
      requires_2fa: true,
      mfa_challenge_token: mfaChallengeToken,
      email_hint: record.email,
    };
  }

  const user: AuthUser = {
    id: record.id,
    email: record.email,
    display_name: record.display_name,
    totp_enabled: record.totp_enabled,
    created_at: record.created_at,
  };
  const token = issueSessionToken(user);
  return { token, user };
}

export function verifyMfaLogin(
  input: { mfaChallengeToken: string; code: string },
  db: DatabaseSync = getDatabase()
): AuthSessionResponse {
  const parsed = verifySignedPayload<{ typ?: string; sub?: number; exp?: number }>(
    input.mfaChallengeToken
  );
  if (!parsed || parsed.typ !== 'mfa_step' || !parsed.sub || !parsed.exp || Date.now() > parsed.exp) {
    throw new Error('2FA verification session expired. Please log in again.');
  }

  const record = findUserSecurityById(parsed.sub, db);
  if (!record || !record.totp_enabled || !record.totp_secret) {
    throw new Error('Authenticator 2FA is not active on this account.');
  }

  const rawCode = (input.code || '').trim();
  let verified = verifyTotpCode(record.totp_secret, rawCode);

  if (!verified && record.backup_code_hashes.length > 0) {
    const hashed = hashBackupCode(rawCode);
    const matchIdx = record.backup_code_hashes.findIndex((h) => h === hashed);
    if (matchIdx !== -1) {
      verified = true;
      const remaining = record.backup_code_hashes.filter((_, idx) => idx !== matchIdx);
      updateUserBackupCodes(record.id, remaining, db);
    }
  }

  if (!verified) {
    throw new Error('Invalid 6-digit authenticator code or backup code.');
  }

  const user: AuthUser = {
    id: record.id,
    email: record.email,
    display_name: record.display_name,
    totp_enabled: record.totp_enabled,
    created_at: record.created_at,
  };
  const token = issueSessionToken(user);
  return { token, user };
}

export function updateProfileName(
  userId: number,
  displayName: string,
  db: DatabaseSync = getDatabase()
): AuthUser {
  const trimmed = displayName.trim();
  if (trimmed.length < 2 || trimmed.length > 60) {
    throw new Error('Display name must be between 2 and 60 characters.');
  }
  return updateUserDisplayName(userId, trimmed, db);
}

export function changeUserPassword(
  input: { userId: number; currentPassword: string; newPassword: string },
  db: DatabaseSync = getDatabase()
): void {
  const record = findUserSecurityById(input.userId, db);
  if (!record) throw new Error('Account not found.');
  if (!verifyPassword(input.currentPassword, record.password_hash)) {
    throw new Error('Current password is incorrect.');
  }
  assertStrongPassword(input.newPassword, record.email);
  const nextHash = hashPassword(input.newPassword);
  updateUserPasswordHash(record.id, nextHash, db);
}

export function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function maskEmailAddress(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  if (!domain) return '***';
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export function checkPasswordResetRateLimit(key: string): boolean {
  const now = Date.now();
  const normalized = key.trim().toLowerCase() || 'unknown';
  const recent = (resetRateBuckets.get(normalized) ?? []).filter(
    (ts) => now - ts < RESET_RATE_WINDOW_MS
  );
  if (recent.length >= RESET_RATE_MAX_REQUESTS) {
    resetRateBuckets.set(normalized, recent);
    return false;
  }
  recent.push(now);
  resetRateBuckets.set(normalized, recent);
  return true;
}

export function createPasswordResetRequest(
  emailInput: string,
  db: DatabaseSync = getDatabase()
): {
  userFound: boolean;
  email?: string;
  displayName?: string;
  rawToken?: string;
  expiresMinutes: number;
} {
  const email = emailInput.trim().toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    throw new Error('Enter a valid email address.');
  }

  const record = findUserByEmail(email, db);
  if (!record) {
    return { userFound: false, expiresMinutes: 30 };
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = Date.now() + PASSWORD_RESET_TTL_MS;

  createPasswordResetTokenRecord(
    {
      userId: record.id,
      tokenHash,
      expiresAt,
    },
    db
  );

  return {
    userFound: true,
    email: record.email,
    displayName: record.display_name,
    rawToken,
    expiresMinutes: 30,
  };
}

export function verifyPasswordResetToken(
  rawToken: string,
  db: DatabaseSync = getDatabase()
): { valid: true; email_masked: string; expires_at: string } | { valid: false; error: string } {
  const trimmed = String(rawToken || '').trim();
  if (!RESET_TOKEN_REGEX.test(trimmed)) {
    return { valid: false, error: 'This password reset link is invalid or malformed.' };
  }

  const record = findPasswordResetTokenByHash(hashResetToken(trimmed), db);
  if (!record) {
    return { valid: false, error: 'This password reset link is invalid or has already expired.' };
  }
  if (record.used_at) {
    return { valid: false, error: 'This password reset link has already been used. Request a new one.' };
  }
  if (Date.now() > record.expires_at) {
    return { valid: false, error: 'This password reset link has expired. Request a new reset email.' };
  }

  return {
    valid: true,
    email_masked: maskEmailAddress(record.email),
    expires_at: new Date(record.expires_at).toISOString(),
  };
}

export function confirmPasswordReset(
  input: { rawToken: string; newPassword: string },
  db: DatabaseSync = getDatabase()
): { email: string } {
  const trimmed = String(input.rawToken || '').trim();
  if (!RESET_TOKEN_REGEX.test(trimmed)) {
    throw new Error('This password reset link is invalid or expired.');
  }

  const record = findPasswordResetTokenByHash(hashResetToken(trimmed), db);
  if (!record || record.used_at || Date.now() > record.expires_at) {
    throw new Error('This password reset link is invalid, expired, or already used. Request a new link.');
  }

  assertStrongPassword(input.newPassword, record.email);
  const nextHash = hashPassword(input.newPassword);

  const consumed = consumePasswordResetTokenAndSetPassword(
    {
      tokenId: record.id,
      userId: record.user_id,
      passwordHash: nextHash,
    },
    db
  );
  if (!consumed) {
    throw new Error('This password reset link was already used. Request a new reset email.');
  }

  return { email: record.email };
}

export async function beginTotpSetup(
  userId: number,
  db: DatabaseSync = getDatabase()
): Promise<TotpSetupResponse> {
  const record = findUserSecurityById(userId, db);
  if (!record) throw new Error('Account not found.');

  const secret = generateTotpSecret();
  setPendingTotpSecret(userId, secret, db);

  const otpauthUri = buildOtpAuthUri(record.email, secret, 'HydQuant');
  const qrDataUrl = await generateQrCodeDataUrl(otpauthUri);

  return {
    secret,
    otpauth_uri: otpauthUri,
    qr_data_url: qrDataUrl,
    issuer: 'HydQuant',
    account_label: record.email,
  };
}

export function confirmAndEnableTotp(
  userId: number,
  code: string,
  db: DatabaseSync = getDatabase()
): { user: AuthUser; backup_codes: string[] } {
  const record = findUserSecurityById(userId, db);
  if (!record || !record.totp_secret) {
    throw new Error('Start authenticator setup first to generate a QR code and setup key.');
  }

  if (!verifyTotpCode(record.totp_secret, code)) {
    throw new Error('Code did not match your authenticator app. Check the current 6-digit code and try again.');
  }

  const backupCodes = generateBackupCodes(6);
  const hashes = backupCodes.map(hashBackupCode);
  const user = enableUserTotp(userId, record.totp_secret, hashes, db);

  return { user, backup_codes: backupCodes };
}

export function disableTotpForUser(
  userId: number,
  password: string,
  db: DatabaseSync = getDatabase()
): AuthUser {
  const record = findUserSecurityById(userId, db);
  if (!record) throw new Error('Account not found.');
  if (!verifyPassword(password, record.password_hash)) {
    throw new Error('Enter your current password to disable 2FA.');
  }
  return disableUserTotp(userId, db);
}
