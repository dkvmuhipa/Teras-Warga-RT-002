import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  applyCors,
  getClientIp,
  getFirebaseAdmin,
  isRateLimited,
  verifyAdminRequest,
} from '../../_lib/firebaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res, 'OPTIONS,POST')) return;

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const ip = getClientIp(req);
  if (isRateLimited(`push-broadcast:${ip}`, 10, 60_000)) {
    return res.status(429).json({ error: 'Terlalu banyak permintaan. Coba lagi sebentar.' });
  }

  const fbAdmin = getFirebaseAdmin();
  const { notification, data, panicAlertId } = req.body || {};

  let payloadNotification: { title: string; body: string };
  let payloadData: Record<string, string>;

  if (req.headers.authorization) {
    const authCheck = await verifyAdminRequest(req, fbAdmin);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    payloadNotification = {
      title: String(notification?.title || '').slice(0, 150),
      body: String(notification?.body || '').slice(0, 500),
    };
    payloadData =
      data && typeof data === 'object'
        ? Object.fromEntries(
            Object.entries(data).map(([k, v]) => [String(k), String(v ?? '').slice(0, 300)])
          )
        : {};
  } else if (typeof panicAlertId === 'string' && /^[a-zA-Z0-9_-]{8,128}$/.test(panicAlertId)) {
    // Allow unauthenticated residents to fan out a verified, just-created Panic Button alert once.
    const alertRef = fbAdmin.firestore().collection('panicAlerts').doc(panicAlertId);
    const alertSnap = await alertRef.get();
    if (!alertSnap.exists) {
      return res.status(404).json({ error: 'Data peringatan darurat tidak ditemukan.' });
    }
    const alert = alertSnap.data() || {};
    const createdMs = Date.parse(String(alert.timestamp || ''));
    if (
      alert.status !== 'Active' ||
      alert.pushBroadcasted === true ||
      !Number.isFinite(createdMs) ||
      Date.now() - createdMs > 2 * 60_000
    ) {
      return res.status(403).json({ error: 'Peringatan darurat tidak valid atau sudah disiarkan.' });
    }
    await alertRef.update({ pushBroadcasted: true });

    const residentName = String(alert.residentName || 'Warga').slice(0, 80);
    const location = String(alert.location || '-').slice(0, 80);
    payloadNotification = {
      title: '🚨 DARURAT (PANIC BUTTON)',
      body: `Warga ${residentName} (Blok ${location}) menekan tombol darurat! Segera cek lokasi!`,
    };
    payloadData = {
      type: 'PanicAlert',
      houseId: String(alert.houseId || '').slice(0, 80),
      location,
    };
  } else {
    return res.status(401).json({ error: 'Unauthorized: Token admin atau panicAlertId valid diperlukan.' });
  }

  try {
    const tokensSnapshot = await fbAdmin.firestore().collection('fcmTokens').get();
    const tokens: string[] = [];

    tokensSnapshot.forEach((doc) => {
      const d = doc.data();
      if (d.token && typeof d.token === 'string') {
        tokens.push(d.token);
      }
    });

    if (!tokens.length) {
      return res.status(200).json({ success: true, message: 'No registered FCM tokens found' });
    }

    const response = await fbAdmin.messaging().sendEachForMulticast({
      tokens,
      notification: payloadNotification,
      data: payloadData,
    });

    return res.status(200).json({ success: true, response });
  } catch (error: any) {
    console.error('Push broadcast error:', error?.message);
    return res.status(500).json({
      success: false,
      error: 'Gagal menyiarkan push notification di server.',
    });
  }
}
