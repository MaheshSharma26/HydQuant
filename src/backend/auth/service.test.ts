import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  authenticateUser,
  beginTotpSetup,
  changeUserPassword,
  confirmAndEnableTotp,
  confirmPasswordReset,
  createPasswordResetRequest,
  disableTotpForUser,
  hashPassword,
  hashResetToken,
  issueAuthChallenge,
  issueHumanChallenge,
  issueTurnstileProofToken,
  registerUser,
  updateProfileName,
  verifyAuthHumanCheck,
  verifyCloudflareTurnstile,
  verifyHumanChallenge,
  verifyMfaLogin,
  verifyPassword,
  verifyPasswordResetToken,
  verifySessionToken,
  verifyTurnstileProofToken,
} from './service';
import { generateTotpCode } from './totp';
import { initializeSchema } from '../db/database';
import {
  evaluatePasswordPolicy,
  generateSuggestedPassword,
} from '../../shared/passwordPolicy';

test('scrypt password hashing verifies matching password and rejects wrong password', () => {
  const hash = hashPassword('QuantDesk!2026');
  assert.ok(hash.startsWith('scrypt:'));
  assert.equal(verifyPassword('QuantDesk!2026', hash), true);
  assert.equal(verifyPassword('WrongPass!2026', hash), false);
});

test('password policy rejects single-class or weak passwords and accepts generated combinations', () => {
  assert.equal(evaluatePasswordPolicy('alllowercase12').valid, false);
  assert.equal(evaluatePasswordPolicy('123456789012').valid, false);
  assert.equal(evaluatePasswordPolicy('Short1!').valid, false);
  assert.equal(evaluatePasswordPolicy('Password123!').valid, false);
  assert.equal(evaluatePasswordPolicy('TraderName99!', 'tradername@hydquant.local').valid, false);

  for (let i = 0; i < 10; i++) {
    const suggested = generateSuggestedPassword(14);
    const evalResult = evaluatePasswordPolicy(suggested, 'trader@hydquant.local');
    assert.equal(evalResult.valid, true, `Generated password failed policy: ${suggested}`);
  }
});

test('Cloudflare Turnstile config, proof tokens, and human verification enforce strict validation', async () => {
  const challenge = issueHumanChallenge();
  assert.equal(challenge.mode, 'local_shield');
  assert.equal(verifyHumanChallenge(challenge.challenge_token, challenge.nonce), true);
  assert.equal(verifyHumanChallenge(challenge.challenge_token, 'wrong-nonce'), false);
  assert.equal(verifyHumanChallenge(`${challenge.challenge_token}x`, challenge.nonce), false);

  const authChallenge = issueAuthChallenge();
  assert.equal(authChallenge.mode, 'cloudflare_turnstile');
  assert.ok(authChallenge.site_key && authChallenge.site_key.length > 0);

  // Empty Turnstile token fails closed
  assert.equal(await verifyCloudflareTurnstile(''), false);

  // Server-issued Turnstile verification proof token verifies cleanly and rejects tampering
  const proof = issueTurnstileProofToken();
  assert.equal(verifyTurnstileProofToken(proof), true);
  assert.equal(verifyTurnstileProofToken(`${proof}tampered`), false);

  // Unified auth human check accepts valid proof token and rejects empty/tampered input
  assert.equal(await verifyAuthHumanCheck({ turnstileVerificationToken: proof }), true);
  assert.equal(await verifyAuthHumanCheck({ turnstileVerificationToken: `${proof}x` }), false);
  assert.equal(await verifyAuthHumanCheck({}), false);
});

test('registerUser enforces strong password criteria and authenticates valid sessions', () => {
  const db = new DatabaseSync(':memory:');
  initializeSchema(db);

  // Weak password must be rejected
  assert.throws(() =>
    registerUser(
      {
        email: 'weak@hydquant.local',
        displayName: 'Weak User',
        password: 'simplepassword',
      },
      db
    )
  );

  const reg = registerUser(
    {
      email: 'trader@quantdesk.local',
      displayName: 'Alex Quant',
      password: 'Alpha!92Secure#',
    },
    db
  );

  assert.equal(reg.user.email, 'trader@quantdesk.local');
  assert.equal(reg.user.totp_enabled, false);
  assert.ok(reg.token.includes('.'));

  const verified = verifySessionToken(reg.token, db);
  assert.equal(verified?.id, reg.user.id);

  // Tampered token must fail
  assert.equal(verifySessionToken(`${reg.token}tamper`, db), null);

  // Duplicate registration must fail
  assert.throws(() =>
    registerUser(
      {
        email: 'TRADER@quantdesk.local',
        displayName: 'Duplicate',
        password: 'Beta!83Secure#',
      },
      db
    )
  );

  // Valid login succeeds; bad password rejects
  const login = authenticateUser(
    { email: 'trader@quantdesk.local', password: 'Alpha!92Secure#' },
    db
  );
  assert.equal(login.user?.id, reg.user.id);
  assert.ok(login.token);

  assert.throws(() =>
    authenticateUser({ email: 'trader@quantdesk.local', password: 'BadPassword!99' }, db)
  );

  // Profile name update & password change work and enforce policy
  const updated = updateProfileName(reg.user.id, 'Alex Senior Quant', db);
  assert.equal(updated.display_name, 'Alex Senior Quant');

  assert.throws(() =>
    changeUserPassword(
      {
        userId: reg.user.id,
        currentPassword: 'Alpha!92Secure#',
        newPassword: 'onlylowercase',
      },
      db
    )
  );

  changeUserPassword(
    {
      userId: reg.user.id,
      currentPassword: 'Alpha!92Secure#',
      newPassword: 'Gamma$44Quant!9',
    },
    db
  );

  const postChangeLogin = authenticateUser(
    { email: 'trader@quantdesk.local', password: 'Gamma$44Quant!9' },
    db
  );
  assert.equal(postChangeLogin.user?.id, reg.user.id);
});

test('RFC 6238 TOTP authenticator 2FA setup, login challenge, backup code, and disable flow', async () => {
  const db = new DatabaseSync(':memory:');
  initializeSchema(db);

  const reg = registerUser(
    {
      email: 'mfa@hydquant.local',
      displayName: 'MFA Trader',
      password: 'Delta#77Secure!',
    },
    db
  );

  const setup = await beginTotpSetup(reg.user.id, db);
  assert.ok(setup.secret.length >= 24);
  assert.ok(setup.otpauth_uri.startsWith('otpauth://totp/HydQuant'));
  assert.ok(setup.qr_data_url.startsWith('data:image/png;base64,'));

  // Reject invalid 6-digit code
  assert.throws(() => confirmAndEnableTotp(reg.user.id, '000000', db));

  // Accept valid RFC 6238 TOTP code
  const liveCode = generateTotpCode(setup.secret);
  const enabled = confirmAndEnableTotp(reg.user.id, liveCode, db);
  assert.equal(enabled.user.totp_enabled, true);
  assert.equal(enabled.backup_codes.length, 6);

  // Login now requires 2FA step
  const step1 = authenticateUser(
    { email: 'mfa@hydquant.local', password: 'Delta#77Secure!' },
    db
  );
  assert.equal(step1.requires_2fa, true);
  assert.ok(step1.mfa_challenge_token);
  assert.equal(step1.token, undefined);

  // Completing 2FA with live TOTP code succeeds
  const step2 = verifyMfaLogin(
    {
      mfaChallengeToken: step1.mfa_challenge_token!,
      code: generateTotpCode(setup.secret),
    },
    db
  );
  assert.equal(step2.user.id, reg.user.id);
  assert.ok(step2.token);

  // Completing 2FA with a one-time backup code succeeds once, then cannot be reused
  const backupCode = enabled.backup_codes[0];
  const backupSession = verifyMfaLogin(
    {
      mfaChallengeToken: step1.mfa_challenge_token!,
      code: backupCode,
    },
    db
  );
  assert.equal(backupSession.user.id, reg.user.id);

  assert.throws(() =>
    verifyMfaLogin(
      {
        mfaChallengeToken: step1.mfa_challenge_token!,
        code: backupCode,
      },
      db
    )
  );

  // Disabling 2FA requires current password
  assert.throws(() => disableTotpForUser(reg.user.id, 'WrongPass!99', db));
  const disabledUser = disableTotpForUser(reg.user.id, 'Delta#77Secure!', db);
  assert.equal(disabledUser.totp_enabled, false);
});

test('password reset token verifies email link, enforces strong password, and is strictly single-use', () => {
  const db = new DatabaseSync(':memory:');
  initializeSchema(db);

  registerUser(
    {
      email: 'resetter@hydquant.local',
      displayName: 'Reset Trader',
      password: 'Alpha!92Secure#',
    },
    db
  );

  // Unknown email returns userFound=false without leaking error
  const unknownReq = createPasswordResetRequest('nobody@hydquant.local', db);
  assert.equal(unknownReq.userFound, false);
  assert.equal(unknownReq.rawToken, undefined);

  // Known email issues a 64-hex raw token and stores ONLY its SHA-256 hash
  const firstReq = createPasswordResetRequest('resetter@hydquant.local', db);
  assert.equal(firstReq.userFound, true);
  assert.ok(firstReq.rawToken && firstReq.rawToken.length === 64);

  const storedRow = db
    .prepare('SELECT token_hash FROM password_reset_tokens WHERE token_hash = ?')
    .get(hashResetToken(firstReq.rawToken!));
  assert.ok(storedRow);

  // Issuing a second reset request invalidates the first token
  const secondReq = createPasswordResetRequest('resetter@hydquant.local', db);
  assert.ok(secondReq.rawToken && secondReq.rawToken !== firstReq.rawToken);
  assert.equal(verifyPasswordResetToken(firstReq.rawToken!, db).valid, false);

  // Latest token verifies cleanly and returns masked email
  const verified = verifyPasswordResetToken(secondReq.rawToken!, db);
  assert.equal(verified.valid, true);
  if (verified.valid) {
    assert.equal(verified.email_masked, 're***@hydquant.local');
  }

  // Malformed or unknown tokens fail
  assert.equal(verifyPasswordResetToken('not-a-valid-token', db).valid, false);
  assert.equal(verifyPasswordResetToken('f'.repeat(64), db).valid, false);

  // Weak password is rejected without consuming the token
  assert.throws(() =>
    confirmPasswordReset({ rawToken: secondReq.rawToken!, newPassword: 'weakpassword' }, db)
  );
  assert.equal(verifyPasswordResetToken(secondReq.rawToken!, db).valid, true);

  // Strong combination password succeeds and updates the scrypt password hash
  const confirmed = confirmPasswordReset(
    { rawToken: secondReq.rawToken!, newPassword: 'Omega#88Fresh!2' },
    db
  );
  assert.equal(confirmed.email, 'resetter@hydquant.local');

  // Reusing the same reset token must fail
  assert.equal(verifyPasswordResetToken(secondReq.rawToken!, db).valid, false);
  assert.throws(() =>
    confirmPasswordReset({ rawToken: secondReq.rawToken!, newPassword: 'Zeta#99Second!4' }, db)
  );

  // Old password no longer authenticates; new password authenticates cleanly
  assert.throws(() =>
    authenticateUser({ email: 'resetter@hydquant.local', password: 'Alpha!92Secure#' }, db)
  );
  const newLogin = authenticateUser(
    { email: 'resetter@hydquant.local', password: 'Omega#88Fresh!2' },
    db
  );
  assert.equal(newLogin.user?.email, 'resetter@hydquant.local');
});

