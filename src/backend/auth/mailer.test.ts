import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSafePasswordResetUrl, escapeHtml, getEmailTransportConfig } from './mailer.ts';

test('buildSafePasswordResetUrl prefers valid APP_URL and safely encodes token', () => {
  const token = 'a'.repeat(64);
  const url = buildSafePasswordResetUrl(token, {
    appUrl: 'https://hydquant.onrender.com/some/path',
    requestHost: 'evil.example.com',
  });
  assert.equal(url, `https://hydquant.onrender.com/?reset_token=${token}`);
});

test('buildSafePasswordResetUrl rejects poisoned host headers and falls back safely', () => {
  const token = 'b'.repeat(64);
  const url = buildSafePasswordResetUrl(token, {
    appUrl: '',
    requestHost: 'evil.com/path@victim.com',
  });
  assert.equal(url, `http://localhost:3000/?reset_token=${token}`);
});

test('buildSafePasswordResetUrl uses validated https request host when APP_URL is unset', () => {
  const token = 'c'.repeat(64);
  const url = buildSafePasswordResetUrl(token, {
    appUrl: '',
    requestProtocol: 'https',
    requestHost: 'hydquant.onrender.com',
  });
  assert.equal(url, `https://hydquant.onrender.com/?reset_token=${token}`);
});

test('escapeHtml escapes HTML special characters to prevent email injection', () => {
  assert.equal(
    escapeHtml(`<script>alert("x")</script> & 'name'`),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;name&#39;'
  );
});

test('getEmailTransportConfig detects resend, smtp, and unconfigured modes', () => {
  const orig = {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
  };
  try {
    delete process.env.RESEND_API_KEY;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    assert.equal(getEmailTransportConfig().mode, 'unconfigured');

    process.env.SMTP_HOST = 'smtp.gmail.com';
    process.env.SMTP_USER = 'demo@gmail.com';
    process.env.SMTP_PASS = 'app-password-demo';
    const smtpCfg = getEmailTransportConfig();
    assert.equal(smtpCfg.mode, 'smtp');
    assert.equal(smtpCfg.configured, true);

    process.env.RESEND_API_KEY = 're_test_123';
    assert.equal(getEmailTransportConfig().mode, 'resend');
  } finally {
    for (const [k, v] of Object.entries(orig)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
