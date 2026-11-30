import type { VercelRequest, VercelResponse } from '@vercel/node';
import admin from 'firebase-admin';
import {
  fetchDigiflazzPbbSkus,
  getPublicPpobStatus,
  runDigiflazzPbbInquiry
} from '../_lib/pbbPpob';

function getFirebaseAdmin(): typeof admin {
  if (admin.apps.length > 0) return admin;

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
        projectId: serviceAccount.project_id || 'teras-warga'
      });
      return admin;
    } catch (e: any) {
      console.warn('⚠️ [Vercel PBB API] Failed parsing FIREBASE_SERVICE_ACCOUNT:', e.message);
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
          privateKey: privateKeyRaw.replace(/\\n/g, '\n')
        }),
        projectId
      });
      return admin;
    } catch (e: any) {
      console.warn('⚠️ [Vercel PBB API] Failed init with individual creds:', e.message);
    }
  }

  try {
    admin.initializeApp({ projectId });
  } catch (_) {}

  return admin;
}

async function verifyAdminRequest(authHeader?: string): Promise<{ ok: boolean; status: number; error?: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Unauthorized: Token admin diperlukan untuk cek tagihan PPOB.' };
  }

  const fbAdmin = getFirebaseAdmin();
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  try {
    const decoded = await fbAdmin.auth().verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase().trim();
    const isSuper =
      email === 'admin@teras.id' ||
      email === 'dkvsmkmuhipa@gmail.com' ||
      email === 'irfanarianto.id@gmail.com' ||
      decoded.superAdmin === true ||
      decoded.admin === true;

    if (isSuper) return { ok: true, status: 200 };

    const firestore = fbAdmin.firestore();
    const [platformDoc, adminDoc] = await Promise.all([
      firestore.collection('platform_admins').doc(email).get().catch(() => null),
      firestore.collection('admins').doc(email).get().catch(() => null)
    ]);
    if (!platformDoc?.exists && !adminDoc?.exists) {
      return { ok: false, status: 403, error: 'Forbidden: Hanya pengurus/admin RT yang dapat menjalankan inquiry PPOB.' };
    }
    return { ok: true, status: 200 };
  } catch (err: any) {
    return { ok: false, status: 401, error: 'Unauthorized: Sesi login tidak valid atau telah kedaluwarsa.' };
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCheck = await verifyAdminRequest(req.headers.authorization);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const { action = 'inquiry', nop, year, skuCode, forceRefresh } = req.body || {};

  try {
    if (action === 'status') {
      return res.status(200).json(getPublicPpobStatus());
    }

    if (action === 'pricelist') {
      const result = await fetchDigiflazzPbbSkus(Boolean(forceRefresh));
      return res.status(200).json(result);
    }

    if (action === 'inquiry') {
      const result = await runDigiflazzPbbInquiry({ nop, year, skuCode });
      return res.status(200).json(result);
    }

    return res.status(400).json({ error: `Action tidak dikenal: ${action}` });
  } catch (error: any) {
    console.error('❌ [PBB PPOB Inquiry] Error:', error?.message || error);
    return res.status(500).json({
      ok: false,
      billStatus: 'error',
      message: error?.message || 'Terjadi kesalahan saat menghubungi server PPOB.'
    });
  }
}
