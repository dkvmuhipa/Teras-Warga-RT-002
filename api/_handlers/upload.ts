import type { VercelRequest, VercelResponse } from '@vercel/node';
import { v2 as cloudinary } from 'cloudinary';
import {
  applyCors,
  getClientIp,
  isRateLimited,
  parseSafeUploadDataUrl,
  sanitizeUploadFolder,
} from '../_lib/firebaseAdmin.js';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'dwybhobnw',
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res, 'OPTIONS,POST')) return;

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const ip = getClientIp(req);
  if (isRateLimited(`upload:${ip}`, 20, 60_000)) {
    return res.status(429).json({ error: 'Terlalu banyak unggahan. Coba lagi sebentar.' });
  }

  const validation = parseSafeUploadDataUrl(req.body?.file);
  if (!validation.ok) {
    return res.status(400).json({ error: validation.error });
  }

  try {
    const folder = sanitizeUploadFolder(req.body?.folder);
    const uploadPreset = process.env.CLOUDINARY_UPLOAD_PRESET || undefined;

    const result = await cloudinary.uploader.upload(req.body.file, {
      folder,
      resource_type: validation.resourceType,
      upload_preset: uploadPreset,
    });

    return res.status(200).json({
      url: result.secure_url,
      public_id: result.public_id,
      format: result.format,
      resource_type: result.resource_type,
    });
  } catch (error: any) {
    console.error('Cloudinary Vercel Upload Error:', error?.message);
    return res.status(500).json({ error: 'Gagal mengunggah berkas ke Cloudinary.' });
  }
}
