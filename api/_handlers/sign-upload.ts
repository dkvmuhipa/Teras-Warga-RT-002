import type { VercelRequest, VercelResponse } from '@vercel/node';
import { v2 as cloudinary } from 'cloudinary';
import {
  applyCors,
  getClientIp,
  isRateLimited,
  sanitizeUploadFolder,
} from '../_lib/firebaseAdmin.js';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'dwybhobnw',
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res, 'GET,OPTIONS,POST')) return;

  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const ip = getClientIp(req);
  if (isRateLimited(`sign-upload:${ip}`, 30, 60_000)) {
    return res.status(429).json({ error: 'Terlalu banyak permintaan unggah. Coba lagi sebentar.' });
  }

  try {
    const apiSecret = process.env.CLOUDINARY_API_SECRET || '';
    if (!apiSecret || !process.env.CLOUDINARY_API_KEY) {
      return res.status(503).json({ error: 'Layanan unggah belum dikonfigurasi di server.' });
    }

    const timestamp = Math.round(Date.now() / 1000);
    const folder = sanitizeUploadFolder(req.query?.folder || req.body?.folder);

    const signature = cloudinary.utils.api_sign_request({ timestamp, folder }, apiSecret);

    return res.status(200).json({
      signature,
      timestamp,
      folder,
      apiKey: process.env.CLOUDINARY_API_KEY,
      cloudName: process.env.CLOUDINARY_CLOUD_NAME || 'dwybhobnw',
      uploadPreset: process.env.CLOUDINARY_UPLOAD_PRESET || '',
    });
  } catch (error: any) {
    console.error('Cloudinary Sign Error:', error?.message);
    return res.status(500).json({ error: 'Gagal membuat tanda tangan unggah.' });
  }
}
