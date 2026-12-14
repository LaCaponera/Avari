import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { config } from './config.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { limits, securityHeaders } from './middleware/security.js';
import { adminRouter, authRouter } from './routes/admin.js';
import { publicRouter } from './routes/public.js';
import { UPLOADS_DIR } from './services/photos.js';
import { mountOwnerApp } from './ownerApp.js';
import { mountWeb } from './web.js';

const here = path.dirname(fileURLToPath(import.meta.url));
// WEB_DIST can point to another build (e.g. to compare two versions locally).
const WEB_DIST = process.env.WEB_DIST ? path.resolve(process.env.WEB_DIST) : path.resolve(here, '../../web/dist');
// The owner app built for the browser (mobile/dist), served at /app.
const OWNER_APP_DIST = process.env.OWNER_APP_DIST ? path.resolve(process.env.OWNER_APP_DIST) : path.resolve(here, '../../mobile/dist');

export function createApp() {
  const app = express();
  app.set('trust proxy', 1); // behind Render/other proxies: real client IP + https
  app.disable('x-powered-by');

  app.use(securityHeaders);
  // CORS: the website is served by this same server (same origin), and the
  // phone app is not a browser. Only origins listed in CORS_ORIGINS may call
  // the API from another domain; never "*". Credentials (the session cookie)
  // are allowed only for those exact origins.
  app.use(
    '/api',
    cors({
      origin: (origin, cb) => cb(null, Boolean(origin) && config.corsOrigins.includes(origin)),
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      maxAge: 600,
    }),
  );
  app.use('/api', limits.global);
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api', publicRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', notFound);

  app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

  // The owner app for the browser (see ownerApp.js), then the customer website.
  mountOwnerApp(app, OWNER_APP_DIST);
  // The built customer website, with link previews (see web.js).
  mountWeb(app, WEB_DIST);

  app.use(errorHandler);
  return app;
}
