import type { VercelRequest, VercelResponse } from '@vercel/node';

import createOrUpdateAccountHandler from './_handlers/admin/create-or-update-account.js';
import deleteAccountHandler from './_handlers/admin/delete-account.js';
import aqiHandler from './_handlers/aqi.js';
import earthquakesHandler from './_handlers/earthquakes.js';
import askRitHandler from './_handlers/gemini/ask-rit.js';
import disasterAdvisoryHandler from './_handlers/gemini/disaster-advisory.js';
import fleetSummaryHandler from './_handlers/gemini/fleet-summary.js';
import generateBroadcastHandler from './_handlers/gemini/generate-broadcast.js';
import pushBroadcastHandler from './_handlers/push/broadcast.js';
import pushSendHandler from './_handlers/push/send.js';
import residentLoginHandler from './_handlers/resident/login.js';
import signUploadHandler from './_handlers/sign-upload.js';
import uploadHandler from './_handlers/upload.js';
import weatherHandler from './_handlers/weather.js';
import whatsappGroupsHandler from './_handlers/whatsapp/groups.js';
import whatsappSendHandler from './_handlers/whatsapp/send.js';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

type ApiHandler = (req: VercelRequest, res: VercelResponse) => any;

export const API_ROUTES: Record<string, ApiHandler> = {
  '/api/admin/create-or-update-account': createOrUpdateAccountHandler,
  '/api/admin/delete-account': deleteAccountHandler,
  '/api/aqi': aqiHandler,
  '/api/earthquakes': earthquakesHandler,
  '/api/gemini/ask-rit': askRitHandler,
  '/api/gemini/disaster-advisory': disasterAdvisoryHandler,
  '/api/gemini/fleet-summary': fleetSummaryHandler,
  '/api/gemini/generate-broadcast': generateBroadcastHandler,
  '/api/push/broadcast': pushBroadcastHandler,
  '/api/push/send': pushSendHandler,
  '/api/resident/login': residentLoginHandler,
  '/api/sign-upload': signUploadHandler,
  '/api/upload': uploadHandler,
  '/api/weather': weatherHandler,
  '/api/whatsapp/groups': whatsappGroupsHandler,
  '/api/whatsapp/send': whatsappSendHandler,
};

export function resolveApiRoutePath(req: {
  url?: string;
  query?: Record<string, string | string[] | undefined>;
}): string {
  const rawQueryPath = req.query?.__path;
  let routePath = '';

  if (typeof rawQueryPath === 'string' && rawQueryPath.trim()) {
    const cleaned = rawQueryPath.trim().replace(/^\/+/, '');
    routePath = cleaned.startsWith('api/') ? `/${cleaned}` : `/api/${cleaned}`;
  } else if (Array.isArray(rawQueryPath) && rawQueryPath.length > 0) {
    routePath = `/api/${rawQueryPath.map((s) => String(s).replace(/^\/+|\/+$/g, '')).filter(Boolean).join('/')}`;
  } else {
    routePath = (req.url || '').split('?')[0] || '';
  }

  return routePath.replace(/\/+$/, '') || '/api';
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const routePath = resolveApiRoutePath(req);

  if (routePath === '/api/health') {
    return res.status(200).json({
      status: 'ok',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  }

  const routeHandler = API_ROUTES[routePath];
  if (!routeHandler) {
    return res.status(404).json({ error: `API route not found: ${req.method} ${routePath}` });
  }

  return routeHandler(req, res);
}
