import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatUsgsLocation,
  formatWitaDate,
  isAllowedOrigin,
  isRateLimited,
  parseSafeUploadDataUrl,
  sanitizeUploadFolder,
} from '../api/_lib/firebaseAdmin.ts';

test('formatWitaDate keeps UTC late-evening timestamp on the next WITA calendar day', () => {
  // 2026-12-27 16:30 UTC === 2026-12-28 00:30 WITA
  const utcEvening = new Date('2026-12-27T16:30:00Z');
  const formatted = formatWitaDate(utcEvening);
  assert.match(formatted, /^28\s+/);
});

test('formatUsgsLocation translates English compass bearings accurately', () => {
  assert.equal(formatUsgsLocation('12 km NE of Palu, Indonesia'), '12 km Timur Laut dari Palu, Sulawesi Tengah');
  assert.equal(formatUsgsLocation('45 km SW of Donggala, Indonesia'), '45 km Barat Daya dari Donggala, Sulawesi Tengah');
  assert.equal(formatUsgsLocation('8 km W of Sigi, Indonesia'), '8 km Barat dari Sigi, Sulawesi Tengah');
});

test('parseSafeUploadDataUrl accepts only image/pdf base64 data URLs and rejects SSRF/SVG/HTML', () => {
  assert.deepEqual(parseSafeUploadDataUrl('data:image/png;base64,iVBORw0KGgo='), {
    ok: true,
    resourceType: 'image',
  });
  assert.deepEqual(parseSafeUploadDataUrl('data:application/pdf;base64,JVBERi0='), {
    ok: true,
    resourceType: 'raw',
  });
  assert.equal(parseSafeUploadDataUrl('http://169.254.169.254/latest/meta-data/').ok, false);
  assert.equal(parseSafeUploadDataUrl('data:image/svg+xml;base64,PHN2Zz4=').ok, false);
  assert.equal(parseSafeUploadDataUrl('data:text/html;base64,PHNjcmlwdD4=').ok, false);
});

test('sanitizeUploadFolder blocks traversal and restricts prefix', () => {
  assert.equal(sanitizeUploadFolder('teras-warga'), 'teras-warga');
  assert.equal(sanitizeUploadFolder('teras-warga/ktp'), 'teras-warga/ktp');
  assert.equal(sanitizeUploadFolder('../other-tenant'), 'teras-warga');
  assert.equal(sanitizeUploadFolder('evil/folder'), 'teras-warga');
});

test('isAllowedOrigin permits production and localhost only', () => {
  assert.equal(isAllowedOrigin('https://terasrt02.vercel.app'), true);
  assert.equal(isAllowedOrigin('http://localhost:3000'), true);
  assert.equal(isAllowedOrigin('https://evil.example.com'), false);
});

test('isRateLimited blocks after maxRequests within window', () => {
  const key = `test-limit-${Date.now()}`;
  assert.equal(isRateLimited(key, 2, 10_000), false);
  assert.equal(isRateLimited(key, 2, 10_000), false);
  assert.equal(isRateLimited(key, 2, 10_000), true);
});
