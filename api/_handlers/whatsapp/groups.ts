import type { VercelRequest, VercelResponse } from '@vercel/node';
import { applyCors, getFirebaseAdmin, verifyAdminRequest } from '../../_lib/firebaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res, 'GET,OPTIONS')) return;

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const fbAdmin = getFirebaseAdmin();
  const authCheck = await verifyAdminRequest(req, fbAdmin);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const apiKey = process.env.WHATSAPP_GATEWAY_TOKEN;
  if (!apiKey) {
    return res.status(503).json({ success: false, error: 'WHATSAPP_GATEWAY_TOKEN belum dikonfigurasi di server.' });
  }

  try {
    const response = await fetch('https://api.sidobe.com/v1/groups', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const result = await response.json();
      return res.status(response.ok ? 200 : 502).json(result);
    }
    return res.status(502).json({ success: false, error: `Gateway mengembalikan status HTTP ${response.status}` });
  } catch (error: any) {
    console.error('WhatsApp Groups error:', error?.message);
    return res.status(500).json({ success: false, error: 'Gagal mengambil daftar grup WhatsApp.' });
  }
}
