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

  const apiKey = process.env.WHATSAPP_GATEWAY_TOKEN;
  if (!apiKey) {
    return res.status(503).json({ success: false, error: 'WHATSAPP_GATEWAY_TOKEN belum dikonfigurasi di server.' });
  }

  const { target, message } = req.body || {};
  if (typeof target !== 'string' || !target.trim() || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ success: false, error: 'Target dan pesan wajib diisi.' });
  }

  const targets = target
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 50);

  if (!targets.length) {
    return res.status(400).json({ success: false, error: 'Tidak ada target valid.' });
  }

  const results: Array<{ target: string; result: any }> = [];
  try {
    for (const phone of targets) {
      const response = await fetch('https://api.sidobe.com/v1/send-message', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ phone, message: message.slice(0, 4000) }),
      });
      const result = await response.json().catch(() => ({ ok: response.ok, status: response.status }));
      results.push({ target: phone, result });
    }
    return res.status(200).json({ success: true, results });
  } catch (error: any) {
    console.error('WhatsApp Gateway error:', error?.message);
    return res.status(500).json({ success: false, error: 'Gagal mengirim pesan WhatsApp.' });
  }
}
