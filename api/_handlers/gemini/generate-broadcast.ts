import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenAI } from '@google/genai';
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

  const { topic, type, tone, dataContext } = req.body || {};
  const cleanTopic = String(topic || '').trim().slice(0, 300);
  const cleanTone = String(tone || 'Formal').trim().slice(0, 40);

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim() === '' || apiKey.includes('your_api_key')) {
      return res.status(503).json({ success: false, error: 'GEMINI_API_KEY belum dikonfigurasi di server.' });
    }

    const ai = new GoogleGenAI({ apiKey });
    const prompt =
      type === 'billing'
        ? `Buatkan draf pengingat tagihan iuran Rukun Tetangga (RT 02) terpersonalisasi untuk warga dengan data berikut:
        Nama Warga: ${String(dataContext?.headOfFamily || '').slice(0, 100)}
        Blok/No: ${String(dataContext?.block || '').slice(0, 20)}/${String(dataContext?.number || '').slice(0, 20)}
        Tunggakan Periode: ${String(dataContext?.unpaidMonths || '').slice(0, 120)}
        Total Tunggakan: Rp ${Number(dataContext?.totalAmount || 0).toLocaleString('id-ID')}
        Rincian tunggakan: ${String(dataContext?.itemsDetail || 'Iuran rutin').slice(0, 300)}
        Metode Pembayaran: Tunai langsung ke Bendahara RT 002 (Kwitansi Resmi PDF terbit)

        Gaya bahasa/Suasana: ${cleanTone}
        Format: Teks siap kirim di WhatsApp. DILARANG menggunakan double asterik (**) atau Markdown berat.`
        : `Buatkan draf pengumuman/siaran WhatsApp untuk warga RT dengan topik: "${cleanTopic}".
        Gaya bahasa/Suasana: ${cleanTone}
        Struktur: Judul menarik dengan emoji, salam pembuka, isi singkat jelas, detail waktu/tempat jika relevan, salam penutup.
        Format: Teks siap kirim di WhatsApp. DILARANG menggunakan double asterik (**) atau Markdown berat.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    return res.status(200).json({ success: true, text: response.text || 'Gagal menghasilkan draf.' });
  } catch (error: any) {
    console.error('generate-broadcast error:', error?.message);
    return res.status(500).json({ success: false, error: 'Gagal menghubungi layanan AI.' });
  }
}
