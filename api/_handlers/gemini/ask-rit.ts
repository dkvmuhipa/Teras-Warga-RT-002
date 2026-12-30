import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenAI } from '@google/genai';
import { applyCors, getClientIp, isRateLimited } from '../../_lib/firebaseAdmin.js';

const DEFAULT_SYSTEM_INSTRUCTION =
  'Anda adalah Rit, Asisten Virtual RT 002 / RW 020 Huntap Tondo 2, Kota Palu. Jawab dengan ramah, singkat, jelas dalam Bahasa Indonesia, dan hanya seputar layanan serta informasi lingkungan RT. Jangan pernah menyebut nama model AI seperti Gemma, Gemini, atau Google DeepMind. Tolak dengan sopan permintaan di luar urusan RT seperti membuat kode program, puisi, terjemahan, atau tugas sekolah.';

let aiAdmin: GoogleGenAI | null = null;
const getAiAdmin = () => {
  if (!aiAdmin) {
    aiAdmin = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });
  }
  return aiAdmin;
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res, 'OPTIONS,POST')) return;

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const ip = getClientIp(req);
  if (isRateLimited(`ask-rit:${ip}`, 15, 60_000)) {
    return res.status(429).json({ error: 'Terlalu banyak pertanyaan. Silakan coba lagi dalam 1 menit.' });
  }

  const rawQuestion = req.body?.question;
  if (typeof rawQuestion !== 'string' || !rawQuestion.trim()) {
    return res.status(400).json({ error: 'Pertanyaan tidak boleh kosong.' });
  }
  const question = rawQuestion.trim().slice(0, 500);

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim() === '' || apiKey.includes('your_api_key')) {
      return res.status(200).json({ success: true, text: getFallbackAnswer(question) });
    }

    const ai = getAiAdmin();
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: question,
      config: {
        // Locked server-side to prevent prompt injection / system-prompt hijack
        systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
      },
    });

    return res.status(200).json({
      success: true,
      text: response.text || 'Halo! Ada yang bisa saya bantu terkait RT 02? 😊',
    });
  } catch (error: any) {
    console.error('Vercel Serverless Gemini Error:', error?.message);
    return res.status(200).json({ success: true, text: getFallbackAnswer(question) });
  }
}

function getFallbackAnswer(question?: string): string {
  const q = (question || '').toLowerCase().trim();

  if (q === 'hai' || q === 'halo' || q === 'hi' || q === 'p' || q === 'tes' || q.includes('kamu bisa') || q.includes('bisa apa')) {
    return 'Halo! Bisa banget dong, mau ngobrol santai atau cari info apa nih hari ini? 😊';
  }
  if (q.includes('ronda') || q.includes('siskamling')) {
    return '👮 **Jadwal Ronda Malam RT 02:**\nUntuk jadwal dan anggota regu ronda malam lengkap, Bapak/Ibu dapat mengecek langsung di menu **Informasi Publik** atau hubungi Koordinator Keamanan RT ya!';
  }
  if (q.includes('bersih') || q.includes('juara') || q.includes('blok')) {
    return '🏆 **Papan Kebersihan Blok RT 02:**\nPenilaian kebersihan got, pekarangan, dan tanaman blok dievaluasi rutin setiap bulan oleh pengurus RT. Detail juaranya ada di Beranda Utama!';
  }
  if (q.includes('iuran') || q.includes('bayar') || q.includes('kas')) {
    return '💰 **Iuran Bulanan Warga RT 02:**\nIuran rutin sebesar **Rp 25.000/bulan** (Keamanan + Kebersihan Sampah). Pembayaran dapat diserahkan ke Bendahara RT atau via portal Kas Digital.';
  }
  if (q.includes('sampah') || q.includes('angkut')) {
    return '🗑️ **Jadwal Angkut Sampah RT 02:**\n- **Sampah Organik:** Senin, Rabu & Sabtu Pagi (07.00 WITA)\n- **Anorganik / Plastik:** Selasa & Jumat Sore (15.30 WITA)';
  }
  if (q.includes('surat') || q.includes('syarat')) {
    return '📋 **Syarat Surat Pengantar RT:**\n1. KTP Asli Warga\n2. Kartu Keluarga (KK) Asli\n3. Lunas Iuran Bulanan Berjalan\n\nBapak/Ibu juga bisa mengajukan **Surat Mandiri secara Digital** lewat menu *Layanan Warga*!';
  }

  return 'Halo! Ada yang bisa saya bantu terkait jadwal ronda, kas RT, iuran warga, surat pengantar, atau informasi lingkungan RT 02? Silakan tanyakan langsung ya! 😊';
}
