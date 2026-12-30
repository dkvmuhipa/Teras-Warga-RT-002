import type { VercelRequest, VercelResponse } from '@vercel/node';
import admin from 'firebase-admin';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const SUPER_ADMIN_EMAILS = new Set([
  'admin@teras.id',
  'dkvsmkmuhipa@gmail.com',
]);

const DEFAULT_ALLOWED_ORIGINS = [
  'https://terasrt02.vercel.app',
  'https://teras-warga-rt-002.vercel.app',
];

export function getFirebaseAdmin(): typeof admin {
  if (admin.apps.length > 0) {
    return admin;
  }

  const serviceAccountVar = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (serviceAccountVar) {
    try {
      let raw = serviceAccountVar.trim();
      if (!raw.startsWith('{') && !raw.startsWith('[')) {
        raw = Buffer.from(raw, 'base64').toString('utf8');
      }
      const serviceAccount = JSON.parse(raw);
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId: serviceAccount.project_id || 'teras-warga',
      });
      return admin;
    } catch (e: any) {
      console.warn('⚠️ [API] Failed parsing FIREBASE_SERVICE_ACCOUNT:', e.message);
    }
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKeyRaw = process.env.FIREBASE_PRIVATE_KEY;
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || 'teras-warga';

  if (clientEmail && privateKeyRaw) {
    try {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId,
          clientEmail,
          privateKey: privateKeyRaw.replace(/\\n/g, '\n'),
        }),
        projectId,
      });
      return admin;
    } catch (e: any) {
      console.warn('⚠️ [API] Failed initializing with individual credentials:', e.message);
    }
  }

  const localServiceAccountPath = path.join(process.cwd(), 'firebase-service-account.json');
  if (fs.existsSync(localServiceAccountPath)) {
    try {
      const serviceAccount = JSON.parse(fs.readFileSync(localServiceAccountPath, 'utf8'));
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId: serviceAccount.project_id || projectId,
      });
      return admin;
    } catch (e: any) {
      console.warn('⚠️ [API] Failed reading local firebase-service-account.json:', e.message);
    }
  }

  admin.initializeApp({ projectId });
  return admin;
}

export function isAllowedOrigin(origin?: string): boolean {
  if (!origin) return false;
  if (DEFAULT_ALLOWED_ORIGINS.includes(origin)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  const extra = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (extra.includes(origin)) return true;
  return false;
}

export function applyCors(
  req: VercelRequest,
  res: VercelResponse,
  methods: string = 'GET,OPTIONS,POST'
): boolean {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  if (isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, Content-Type, X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return true;
  }
  return false;
}

export interface AuthCheckResult {
  ok: boolean;
  status: number;
  error?: string;
  email: string;
  uid: string;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  tenantId: string;
}

export async function verifyAdminRequest(
  req: VercelRequest,
  fbAdmin: typeof admin,
  options: { requireSuperAdmin?: boolean } = {}
): Promise<AuthCheckResult> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: Header otorisasi tidak ditemukan.',
      email: '',
      uid: '',
      isSuperAdmin: false,
      isAdmin: false,
      tenantId: '',
    };
  }

  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  let decoded: admin.auth.DecodedIdToken;
  try {
    decoded = await fbAdmin.auth().verifyIdToken(token);
  } catch {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: Sesi login tidak valid atau telah kedaluwarsa.',
      email: '',
      uid: '',
      isSuperAdmin: false,
      isAdmin: false,
      tenantId: '',
    };
  }

  const email = (decoded.email || '').toLowerCase().trim();
  const uid = decoded.uid || '';
  const firestore = fbAdmin.firestore();

  const [platformDoc, platformAltDoc, adminByEmail, adminByUid] = await Promise.all([
    email ? firestore.collection('platform_admins').doc(email).get().catch(() => null) : Promise.resolve(null),
    email ? firestore.collection('platformAdmins').doc(email).get().catch(() => null) : Promise.resolve(null),
    email ? firestore.collection('admins').doc(email).get().catch(() => null) : Promise.resolve(null),
    uid ? firestore.collection('admins').doc(uid).get().catch(() => null) : Promise.resolve(null),
  ]);

  const isSuperAdmin =
    SUPER_ADMIN_EMAILS.has(email) ||
    decoded.superAdmin === true ||
    Boolean(platformDoc?.exists) ||
    Boolean(platformAltDoc?.exists);

  const adminData = adminByEmail?.data() || adminByUid?.data();
  const isAdmin =
    isSuperAdmin ||
    decoded.admin === true ||
    Boolean(adminByEmail?.exists) ||
    Boolean(adminByUid?.exists);

  const tenantId = String(decoded.tenantId || adminData?.tenantId || (isSuperAdmin ? 'all' : '')).trim();

  if (options.requireSuperAdmin && !isSuperAdmin) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: Hanya Super Admin yang diizinkan melakukan aksi ini.',
      email,
      uid,
      isSuperAdmin,
      isAdmin,
      tenantId,
    };
  }

  if (!isAdmin) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: Anda tidak memiliki wewenang admin.',
      email,
      uid,
      isSuperAdmin,
      isAdmin,
      tenantId,
    };
  }

  return { ok: true, status: 200, email, uid, isSuperAdmin, isAdmin, tenantId };
}

export async function isTargetSuperAdmin(
  fbAdmin: typeof admin,
  email: string
): Promise<boolean> {
  const cleanEmail = email.toLowerCase().trim();
  if (SUPER_ADMIN_EMAILS.has(cleanEmail)) return true;
  try {
    const firestore = fbAdmin.firestore();
    const [p1, p2] = await Promise.all([
      firestore.collection('platform_admins').doc(cleanEmail).get().catch(() => null),
      firestore.collection('platformAdmins').doc(cleanEmail).get().catch(() => null),
    ]);
    if (p1?.exists || p2?.exists) return true;
    const user = await fbAdmin.auth().getUserByEmail(cleanEmail).catch(() => null);
    if (user?.customClaims?.superAdmin === true) return true;
  } catch {
    return false;
  }
  return false;
}

export function getClientIp(req: VercelRequest): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

// shortcut: in-memory limiter resets per serverless cold start; upgrade to Upstash Redis if abused across instances
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

export function isRateLimited(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  if (rateLimitStore.size > 5000) {
    for (const [k, v] of rateLimitStore.entries()) {
      if (now >= v.resetAt) rateLimitStore.delete(k);
    }
  }
  const entry = rateLimitStore.get(key);
  if (!entry || now >= entry.resetAt) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  if (entry.count >= maxRequests) return true;
  entry.count += 1;
  return false;
}

export function parseSafeUploadDataUrl(
  file: unknown
): { ok: true; resourceType: 'image' | 'raw' } | { ok: false; error: string } {
  if (typeof file !== 'string' || !file.trim()) {
    return { ok: false, error: 'File wajib berupa data URL base64 yang valid.' };
  }
  if (/^data:image\/(jpeg|jpg|png|webp|heic|heif|gif);base64,/i.test(file)) {
    return { ok: true, resourceType: 'image' };
  }
  if (/^data:application\/pdf;base64,/i.test(file)) {
    return { ok: true, resourceType: 'raw' };
  }
  return {
    ok: false,
    error: 'Tipe berkas tidak diizinkan. Hanya gambar (JPG, PNG, WEBP, HEIC, GIF) atau PDF base64 yang diterima.',
  };
}

export function sanitizeUploadFolder(folder: unknown): string {
  const raw = typeof folder === 'string' ? folder.trim() : '';
  if (!raw || raw === 'teras-warga') return 'teras-warga';
  if (/^teras-warga\/[a-z0-9_-]+$/i.test(raw)) return raw;
  return 'teras-warga';
}

export function formatWitaDate(dateObj: Date): string {
  return dateObj
    .toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Makassar',
    })
    .replace(/\./g, '');
}

export function formatUsgsLocation(place?: string): string {
  const dirMap: Record<string, string> = {
    N: 'Utara',
    S: 'Selatan',
    E: 'Timur',
    W: 'Barat',
    NE: 'Timur Laut',
    NW: 'Barat Laut',
    SE: 'Tenggara',
    SW: 'Barat Daya',
  };
  return (place || 'Sulawesi Tengah, Indonesia')
    .replace(/km\s+(NE|NW|SE|SW|N|S|E|W)\s+of\s+/i, (_, dir: string) => `km ${dirMap[dir.toUpperCase()] || dir} dari `)
    .replace(/Indonesia/gi, 'Sulawesi Tengah')
    .trim();
}

export function safeEqualSecret(a: string, b: string): boolean {
  if (!a || !b) return false;
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}
