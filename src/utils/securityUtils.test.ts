import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAllowedGoogleMediaUrl,
  isValidHttpHostHeader,
  resolveSafeBaseUrlFromHeaders,
} from './securityUtils';

test('isValidHttpHostHeader accepts valid domains and localhost ports', () => {
  assert.equal(isValidHttpHostHeader('samlengstudio.com'), true);
  assert.equal(isValidHttpHostHeader('ais-pre-abc123.asia-northeast1.run.app'), true);
  assert.equal(isValidHttpHostHeader('localhost:3000'), true);
});

test('isValidHttpHostHeader rejects host injection, credentials, paths, and bad ports', () => {
  assert.equal(isValidHttpHostHeader('evil.com/phish'), false);
  assert.equal(isValidHttpHostHeader('good.com@evil.com'), false);
  assert.equal(isValidHttpHostHeader('evil.com\r\nX-Injected: 1'), false);
  assert.equal(isValidHttpHostHeader('localhost:99999'), false);
  assert.equal(isValidHttpHostHeader(''), false);
});

test('resolveSafeBaseUrlFromHeaders prefers valid APP_URL and blocks crafted Host headers', () => {
  assert.equal(
    resolveSafeBaseUrlFromHeaders({
      configuredAppUrl: 'https://samlengstudio.com/',
      hostHeader: 'evil.com',
    }),
    'https://samlengstudio.com',
  );
  assert.equal(
    resolveSafeBaseUrlFromHeaders({
      forwardedProto: 'https',
      hostHeader: 'ais-pre-abc.run.app',
    }),
    'https://ais-pre-abc.run.app',
  );
  assert.equal(
    resolveSafeBaseUrlFromHeaders({
      forwardedProto: 'https',
      hostHeader: 'evil.com/steal?x=1',
      fallbackPort: 3000,
    }),
    'http://localhost:3000',
  );
});

test('isAllowedGoogleMediaUrl only permits HTTPS Google API media hosts', () => {
  assert.equal(
    isAllowedGoogleMediaUrl('https://generativelanguage.googleapis.com/v1beta/files/abc:download'),
    true,
  );
  assert.equal(isAllowedGoogleMediaUrl('http://generativelanguage.googleapis.com/files/abc'), false);
  assert.equal(isAllowedGoogleMediaUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isAllowedGoogleMediaUrl('https://evil.com/googleapis.com'), false);
  assert.equal(isAllowedGoogleMediaUrl('https://user:pass@generativelanguage.googleapis.com/a'), false);
});
