import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  applyCors,
  getClientIp,
  getFirebaseAdmin,
  isRateLimited,
  safeEqualSecret,
} from '../../_lib/firebaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res, 'OPTIONS,POST')) return;

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const rawHouseId = req.body?.houseId;
  const rawAccessCode = req.body?.accessCode;

  if (typeof rawHouseId !== 'string' || !rawHouseId.trim() || rawHouseId.trim().length > 64) {
    return res.status(400).json({ error: 'Nomor rumah tidak valid.' });
  }
  if (typeof rawAccessCode !== 'string' || rawAccessCode.trim().length < 4 || rawAccessCode.trim().length > 32) {
    return res.status(400).json({ error: 'Format PIN akses tidak valid.' });
  }

  const houseId = rawHouseId.trim();
  const accessCode = rawAccessCode.trim();
  const ip = getClientIp(req);

  if (
    isRateLimited(`resident-login-ip:${ip}`, 12, 5 * 60_000) ||
    isRateLimited(`resident-login-house:${houseId.toUpperCase()}`, 8, 5 * 60_000)
  ) {
    return res.status(429).json({
      error: 'Terlalu banyak percobaan PIN. Silakan tunggu 5 menit lalu coba lagi.',
    });
  }

  try {
    const fbAdmin = getFirebaseAdmin();
    const firestore = fbAdmin.firestore();

    let houseSnap = await firestore.collection('houses').doc(houseId).get();
    if (!houseSnap.exists) {
      const normalized = houseId.toUpperCase().replace(/\s+/g, '');
      houseSnap = await firestore.collection('houses').doc(normalized).get();
    }

    if (!houseSnap.exists) {
      return res.status(401).json({ error: 'Nomor rumah atau PIN akses tidak valid.' });
    }

    const houseData = houseSnap.data() || {};
    const storedPin = String(houseData.accessCode || '').trim();
    if (!storedPin || !safeEqualSecret(accessCode, storedPin)) {
      return res.status(401).json({ error: 'Nomor rumah atau PIN akses tidak valid.' });
    }

    const docId = houseSnap.id;
    const tenantId = String(houseData.tenantId || 'rt002');
    const customToken = await fbAdmin.auth().createCustomToken(`resident_${docId}`, {
      resident: true,
      houseId: docId,
      tenantId,
    });

    return res.status(200).json({
      success: true,
      customToken,
      houseId: docId,
      tenantId,
    });
  } catch (error: any) {
    console.error('❌ [API resident/login] Error:', error?.message || error);
    return res.status(500).json({ error: 'Gagal memverifikasi sesi warga di server.' });
  }
}
