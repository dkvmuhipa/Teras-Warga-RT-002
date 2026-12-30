import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatUsgsLocation,
  formatWitaDate,
  isAllowedOrigin,
  isRateLimited,
  parseSafeUploadDataUrl,
  safeEqualSecret,
  sanitizeUploadFolder,
} from '../api/_lib/firebaseAdmin.ts';
import {
  convertToDirectLink,
  getDriveId,
  getDriveThumbnail,
  naturalSortBlockAndNumber,
} from '../src/utils/driveAndSortUtils.ts';
import { getRouteSubscriptionFlags } from '../src/utils/routeSubscriptions.ts';
import {
  answerWithLocalRag,
  isOffTopicForRit,
  isPersonaBrokenResponse,
  matchLocalRagIntent,
} from '../services/localAiService.ts';
import { API_ROUTES, resolveApiRoutePath } from '../api/index.ts';
import { escapeRegExp, isAdminTabAllowed } from '../src/utils/adminAccess.ts';
import {
  buildFollowUpQueue,
  buildMonthlyWaSummary,
  normalizeWhatsappNumber,
} from '../src/utils/followUpQueue.ts';
import { PaymentStatus, Role } from '../types.ts';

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

test('naturalSortBlockAndNumber sorts RT blocks and house numbers naturally', () => {
  const units = [
    { block: 'C12', number: '1' },
    { block: 'C5', number: '10' },
    { block: 'C5', number: '2' },
    { block: 'C5', number: '20' },
    { block: 'C10', number: '8' },
  ];
  const sorted = units
    .sort((a, b) => naturalSortBlockAndNumber(a.block, a.number, b.block, b.number))
    .map((u) => `${u.block}-${u.number}`);
  assert.deepEqual(sorted, ['C5-2', 'C5-10', 'C5-20', 'C10-8', 'C12-1']);
});

test('Google Drive URL helpers extract ID, convert direct link, and build thumbnail', () => {
  const url = 'https://drive.google.com/file/d/abc123_XYZ-9/view?usp=sharing';
  assert.equal(getDriveId(url), 'abc123_XYZ-9');
  assert.equal(convertToDirectLink(url), 'https://drive.google.com/uc?export=view&id=abc123_XYZ-9');
  assert.equal(getDriveThumbnail(url, 400), 'https://drive.google.com/thumbnail?id=abc123_XYZ-9&sz=w400');
  assert.equal(getDriveId('https://example.com/photo.jpg'), null);
  assert.equal(convertToDirectLink('https://example.com/photo.jpg'), 'https://example.com/photo.jpg');
});

test('getRouteSubscriptionFlags limits Firestore listeners to active route', () => {
  const none = {
    adminOnly: false,
    financial: false,
    umkm: false,
    documents: false,
    faq: false,
    donations: false,
    infoExtras: false,
  };
  assert.deepEqual(getRouteSubscriptionFlags('/', false), none);
  assert.deepEqual(getRouteSubscriptionFlags('/services?tab=surat', false), none);
  assert.deepEqual(getRouteSubscriptionFlags('/faq', false), { ...none, faq: true });
  assert.deepEqual(getRouteSubscriptionFlags('/umkm', false), { ...none, umkm: true });
  assert.deepEqual(getRouteSubscriptionFlags('/peta', false), { ...none, financial: true });
  assert.deepEqual(getRouteSubscriptionFlags('/info', false), {
    adminOnly: false,
    financial: true,
    umkm: true,
    documents: true,
    faq: true,
    donations: true,
    infoExtras: true,
  });
  assert.deepEqual(getRouteSubscriptionFlags('/admin', true), {
    adminOnly: true,
    financial: true,
    umkm: true,
    documents: true,
    faq: true,
    donations: true,
    infoExtras: true,
  });
});

test('safeEqualSecret performs constant-time comparison across equal, mismatched, and empty inputs', () => {
  assert.equal(safeEqualSecret('123456', '123456'), true);
  assert.equal(safeEqualSecret('123456', '123457'), false);
  assert.equal(safeEqualSecret('1234', '123456'), false);
  assert.equal(safeEqualSecret('', ''), false);
  assert.equal(safeEqualSecret('', '123456'), false);
});

test('Rit guardrails keep persona on RT 002 and block coding/model-leak replies', () => {
  assert.equal(matchLocalRagIntent('halo'), true);
  assert.equal(matchLocalRagIntent('kamu siapa?'), true);
  assert.equal(matchLocalRagIntent('kamu bisa apa saja?'), true);
  assert.equal(matchLocalRagIntent('jadwal ronda malam ini'), true);

  const identityReply = answerWithLocalRag('kamu siapa?', { announcements: [], ronda: [], officials: [] });
  assert.match(identityReply, /\bRit\b/);
  assert.doesNotMatch(identityReply, /gemma|deepmind/i);

  assert.equal(isOffTopicForRit('jadi buatkan kode disini?'), true);
  assert.equal(isOffTopicForRit('buatkan script python faktorial'), true);
  assert.equal(isOffTopicForRit('berapa iuran sampah warga RT 02?'), false);

  assert.equal(
    isPersonaBrokenResponse('Saya adalah Gemma, model bahasa besar yang dikembangkan oleh Google DeepMind.'),
    true
  );
  assert.equal(isPersonaBrokenResponse('Contoh:\n```python\nprint(1)\n```'), true);
  assert.equal(isPersonaBrokenResponse('Jadwal ronda malam ini adalah pukul 22.00 WITA di pos.'), false);
});

test('api/index resolves Vercel rewritten and direct Express API paths across all 16 routes', () => {
  assert.equal(
    resolveApiRoutePath({ query: { __path: '/admin/create-or-update-account' } }),
    '/api/admin/create-or-update-account'
  );
  assert.equal(
    resolveApiRoutePath({ url: '/api/resident/login?x=1' }),
    '/api/resident/login'
  );
  assert.equal(
    resolveApiRoutePath({ url: '/api/earthquakes/' }),
    '/api/earthquakes'
  );
  assert.equal(Object.keys(API_ROUTES).length, 16);
  for (const route of [
    '/api/admin/create-or-update-account',
    '/api/admin/delete-account',
    '/api/aqi',
    '/api/earthquakes',
    '/api/gemini/ask-rit',
    '/api/gemini/disaster-advisory',
    '/api/gemini/fleet-summary',
    '/api/gemini/generate-broadcast',
    '/api/push/broadcast',
    '/api/push/send',
    '/api/resident/login',
    '/api/sign-upload',
    '/api/upload',
    '/api/weather',
    '/api/whatsapp/groups',
    '/api/whatsapp/send',
  ]) {
    assert.equal(typeof API_ROUTES[route], 'function', `Missing handler for ${route}`);
  }
});

test('adminAccess enforces RBAC on direct URL tabs, module flags, and escapes regex search terms', () => {
  assert.equal(isAdminTabAllowed('finance', Role.TREASURER), true);
  assert.equal(isAdminTabAllowed('waste-bank', Role.TREASURER), true);
  assert.equal(isAdminTabAllowed('laporan-kegiatan', Role.TREASURER), true);
  assert.equal(isAdminTabAllowed('lpj-tahunan', Role.TREASURER), true);
  assert.equal(isAdminTabAllowed('residents', Role.TREASURER), false);
  assert.equal(isAdminTabAllowed('services', Role.TREASURER), false);
  assert.equal(isAdminTabAllowed('residents', Role.SECRETARY), true);
  assert.equal(isAdminTabAllowed('incoming_mails', Role.SECRETARY), true);
  assert.equal(isAdminTabAllowed('laporan-kegiatan', Role.SECRETARY), true);
  assert.equal(isAdminTabAllowed('lpj-tahunan', Role.SECRETARY), true);
  assert.equal(isAdminTabAllowed('finance', Role.SECRETARY), false);
  assert.equal(isAdminTabAllowed('residents', Role.SUPER_ADMIN), true);
  assert.equal(isAdminTabAllowed('water-meter', Role.ADMIN, { waterMeter: false }), false);
  assert.equal(isAdminTabAllowed('official-letters', Role.ADMIN, { letters: false }), false);

  const re = new RegExp(`(${escapeRegExp('Kas (RT) [2026]')})`, 'gi');
  assert.equal(re.test('Laporan Kas (RT) [2026]'), true);
});

test('followUpQueue normalizes WA numbers, sorts units naturally, and builds monthly summary', () => {
  assert.equal(normalizeWhatsappNumber('0822-9113-0612'), '6282291130612');
  assert.equal(normalizeWhatsappNumber('+62 812 3456 7890'), '6281234567890');
  assert.equal(normalizeWhatsappNumber('81234567890'), '6281234567890');
  assert.equal(normalizeWhatsappNumber('123'), null);
  assert.equal(normalizeWhatsappNumber(''), null);

  const sampleHouses = [
    {
      id: 'h1',
      block: 'C5',
      number: '10',
      headOfFamily: 'Budi',
      occupants: 3,
      status: 'Occupied',
      phone: '081234567890',
      pbbPaymentStatus: 'Belum Lunas',
      pbbSpptAtRt: 'Ada di RT',
      pbbStatus: 'Belum Diambil',
      pbbNop: '727100000000000001',
      paymentStatusAir: PaymentStatus.UNPAID,
      paymentStatusSampah: PaymentStatus.PAID,
    },
    {
      id: 'h2',
      block: 'C5',
      number: '2',
      headOfFamily: 'Ani',
      occupants: 2,
      status: 'Occupied',
      phone: '082200001111',
      pbbPaymentStatus: 'Lunas',
      pbbSpptAtRt: 'Ada di RT',
      pbbStatus: 'Sudah Diambil',
      paymentStatusAir: PaymentStatus.PAID,
      paymentStatusSampah: PaymentStatus.PAID,
    },
  ] as any[];

  const pbbQueue = buildFollowUpQueue(sampleHouses, 'pbb_unpaid', { year: '2026', rtName: 'RT 002' });
  assert.equal(pbbQueue.length, 1);
  assert.equal(pbbQueue[0].unitLabel, 'C5-10');
  assert.ok(pbbQueue[0].waUrl?.startsWith('https://wa.me/6281234567890?text='));
  assert.ok(pbbQueue[0].message.includes('727100000000000001'));

  const pickupQueue = buildFollowUpQueue(sampleHouses, 'pbb_pickup', { year: '2026', rtName: 'RT 002' });
  assert.equal(pickupQueue.length, 1);

  const iuranQueue = buildFollowUpQueue(sampleHouses, 'iuran_unpaid', { rtName: 'RT 002' });
  assert.equal(iuranQueue.length, 1);
  assert.ok(iuranQueue[0].badge.includes('Air'));

  const summary = buildMonthlyWaSummary({
    houses: sampleHouses,
    cashFlow: [
      { id: 'c1', date: '2026-12-05', description: 'Iuran', amount: 100000, type: 'Income', category: 'Iuran' },
      { id: 'c2', date: '2026-12-10', description: 'Lampu', amount: 40000, type: 'Expense', category: 'Operasional' },
    ],
    reports: [
      { id: 'r1', date: '2026-12-12', title: 'Lampu mati', description: '', category: 'Infrastruktur', status: 'Baru' } as any,
    ],
    monthKey: '2026-12',
    rtName: 'RT 002',
    pbbYear: '2026',
  });
  assert.ok(summary.includes('RINGKASAN BULANAN RT 002'));
  assert.ok(summary.includes('100.000'));
  assert.ok(summary.includes('60.000'));
  assert.ok(summary.includes('1/2 unit (50%)'));
});
