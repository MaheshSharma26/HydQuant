import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSiteVerifyError, formatTurnstileClientError } from './turnstileErrors.ts';

test('formatTurnstileClientError flags Error 110200 with exact hostname instructions', () => {
  const host = 'ais-dev-example-123.asia-southeast1.run.app';
  const info = formatTurnstileClientError('110200', host);
  assert.equal(info.code, '110200');
  assert.equal(info.isDomainError, true);
  assert.equal(info.hostname, host);
  assert.match(info.title, /110200/);
  assert.ok(info.message.includes(host));
  assert.match(info.message, /Hostname Management/i);
});

test('formatTurnstileClientError handles numeric error codes and sitekey errors', () => {
  const info = formatTurnstileClientError(400020, 'localhost');
  assert.equal(info.code, '400020');
  assert.equal(info.isDomainError, false);
  assert.match(info.message, /TURNSTILE_SITE_KEY/);
});

test('formatSiteVerifyError maps Cloudflare siteverify error codes cleanly', () => {
  assert.match(formatSiteVerifyError(['invalid-input-secret']), /TURNSTILE_SECRET_KEY/);
  assert.match(formatSiteVerifyError(['timeout-or-duplicate']), /expired|already used/i);
  assert.match(formatSiteVerifyError([]), /verification failed/i);
});
