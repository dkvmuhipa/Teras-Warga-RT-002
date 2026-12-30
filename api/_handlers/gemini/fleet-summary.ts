import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenAI } from '@google/genai';
import { applyCors, getFirebaseAdmin, verifyAdminRequest } from '../../_lib/firebaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res, 'OPTIONS,POST')) return;

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const fbAdmin = getFirebaseAdmin();
  const authCheck = await verifyAdminRequest(req, fbAdmin, { requireSuperAdmin: true });
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim() === '' || apiKey.includes('your_api_key')) {
      return res.status(503).json({ success: false, error: 'GEMINI_API_KEY belum dikonfigurasi.' });
    }

    const bodyStr = JSON.stringify(req.body || {}).slice(0, 4000);
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Susun ringkasan eksekutif singkat (plain text, bahasa Indonesia, maksimal 200 kata) untuk pimpinan armada RT/RW berdasarkan data agregat berikut:\n${bodyStr}`,
    });

    return res.status(200).json({ success: true, text: response.text || '' });
  } catch (error: any) {
    console.error('fleet-summary error:', error?.message);
    return res.status(500).json({ success: false, error: 'Gagal menyusun ringkasan armada.' });
  }
}
