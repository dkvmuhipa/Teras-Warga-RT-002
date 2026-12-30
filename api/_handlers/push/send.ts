import type { VercelRequest, VercelResponse } from '@vercel/node';
import { applyCors, getFirebaseAdmin, verifyAdminRequest } from '../../_lib/firebaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res, 'OPTIONS,POST')) return;

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const fbAdmin = getFirebaseAdmin();
  const authCheck = await verifyAdminRequest(req, fbAdmin);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const { tokens, notification, data } = req.body || {};

  if (!tokens || !Array.isArray(tokens) || tokens.length === 0 || tokens.length > 500) {
    return res.status(400).json({ error: 'Daftar token harus berupa array (1–500 item).' });
  }

  const validTokens = tokens.filter((t): t is string => typeof t === 'string' && t.length > 10);
  if (!validTokens.length) {
    return res.status(400).json({ error: 'Tidak ada token FCM valid.' });
  }

  try {
    const response = await fbAdmin.messaging().sendEachForMulticast({
      tokens: validTokens,
      notification: notification && typeof notification === 'object' ? notification : {},
      data: data && typeof data === 'object' ? data : {},
    });

    return res.status(200).json({ success: true, response });
  } catch (error: any) {
    console.error('Push notification error:', error?.message);
    return res.status(500).json({
      success: false,
      error: 'Gagal mengirim push notification di server.',
    });
  }
}
