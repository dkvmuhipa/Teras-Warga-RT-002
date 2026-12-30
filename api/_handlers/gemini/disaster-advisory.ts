import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenAI } from '@google/genai';
import { applyCors, getClientIp, isRateLimited } from '../../_lib/firebaseAdmin.js';

let aiAdmin: GoogleGenAI | null = null;
const getAiAdmin = () => {
  if (!aiAdmin) {
    aiAdmin = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });
  }
  return aiAdmin;
};

const safeNum = (val: unknown, fallback: number | null = null): number | null => {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res, 'OPTIONS,POST')) return;

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const ip = getClientIp(req);
  if (isRateLimited(`disaster-advisory:${ip}`, 10, 60_000)) {
    return res.status(429).json({ success: false, fallback: true, error: 'Terlalu banyak permintaan.' });
  }

  const { context } = req.body || {};

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim() === '' || apiKey.includes('your_api_key')) {
      return res.status(200).json({ success: false, fallback: true });
    }

    const eqDist = safeNum(context?.nearestEarthquakeDistanceKm);
    const eqMag = safeNum(context?.nearestEarthquakeMagnitude);
    const temp = safeNum(context?.weatherTemp, 31);
    const aqi = safeNum(context?.weatherAqi, 45);
    const weatherCond = String(context?.weatherCondition || 'Cerah Berawan').slice(0, 60);
    const elderly = safeNum(context?.vulnerableCounts?.elderly, 0);
    const infants = safeNum(context?.vulnerableCounts?.infantsAndToddlers, 0);
    const pregnant = safeNum(context?.vulnerableCounts?.pregnant, 0);
    const total = safeNum(context?.vulnerableCounts?.total, 0);

    const ai = getAiAdmin();
    const prompt = `Anda adalah sistem cerdas "SADAR RT 002 Huntap Tondo 2, Kota Palu" (Smart Analysis for Disaster, Climate Adaptation & Resilience).
Lokasi kita: Kawasan Huntap Tondo 2, Palu Timur, Sulawesi Tengah (zona pasca-bencana 2018 dekat perbukitan & koridor Sesar Palu-Koro).

Berikut data sensor & parameter lingkungan terkini:
- Jarak gempa BMKG terdekat: ${eqDist != null ? `${eqDist.toFixed(1)} km` : 'Tidak ada data'}
- Magnitudo gempa terdekat: ${eqMag ?? '-'}
- Suhu udara Teluk Palu: ${temp}°C
- Kualitas Udara (AQI US): ${aqi}
- Kondisi Cuaca: ${weatherCond}
- Demografi Warga Rentan di RT 002: ${elderly} lansia, ${infants} balita/bayi, ${pregnant} ibu hamil. Total: ${total} jiwa kelompok prioritas.

TUGAS ANDA:
Analisis risiko bencana dan adaptasi iklim dalam format JSON valid (tanpa markdown blok pembuka, hanya raw JSON).
Skema JSON:
{
  "threatLevel": "Aman" | "Waspada" | "Siaga",
  "headline": "Judul singkat situasi risiko (maks 10 kata)",
  "seismicAssessment": "Ringkasan penilaian gempa & sesar Palu-Koro (1-2 kalimat)",
  "climateAssessment": "Ringkasan penilaian cuaca, suhu, potensi limpasan lereng atau panas ekstrem (1-2 kalimat)",
  "actionTips": [
    "Tip mitigasi taktis 1 untuk warga & lansia/balita",
    "Tip mitigasi taktis 2 untuk pos ronda/siskamling",
    "Tip mitigasi taktis 3 untuk kesiapan jalur evakuasi lapangan"
  ]
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });

    const parsed = JSON.parse(response.text || '{}');
    return res.status(200).json({ success: true, data: parsed });
  } catch (error: any) {
    console.error('Vercel Serverless Disaster Advisory Error:', error?.message);
    return res.status(200).json({ success: false, fallback: true });
  }
}
