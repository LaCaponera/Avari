import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { config } from './config.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { adminRouter, authRouter } from './routes/admin.js';
import { publicRouter } from './routes/public.js';
import { UPLOADS_DIR } from './services/photos.js';

const here = path.dirname(fileURLToPath(import.meta.url));
// WEB_DIST can point to another build (e.g. to compare two versions locally).
const WEB_DIST = process.env.WEB_DIST ? path.resolve(process.env.WEB_DIST) : path.resolve(here, '../../web/dist');

export function createApp() {
  const app = express();
  app.set('trust proxy', 1); // behind Render/other proxies: real client IP + https
  app.disable('x-powered-by');

  // The phone app is not a browser, so CORS only matters for a web app served
  // from another domain. Same-origin (web served below) needs nothing.
  app.use(cors(config.corsOrigins.length ? { origin: config.corsOrigins } : { origin: false }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api', publicRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', notFound);

  app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

  // Serve the built customer website (web/dist) from the same server: one URL,
  // one deploy, no CORS. In development the web runs on Vite instead.
  if (existsSync(WEB_DIST)) {
    app.use(express.static(WEB_DIST, { maxAge: '1h', index: false }));
    // Known client routes answer 200; anything else still gets the app (which
    // shows its 404 page) but with a real 404 status for crawlers.
    const CLIENT_ROUTES = /^\/(?:catalogo(?:\/[\w-]+)?|c\/[\w-]+|p\/[\w-]+(?:\/apartar)?|pedido\/[\w-]+)?\/?$/i;
    app.get(/^\/(?!api\/|uploads\/).*/, (req, res) => {
      res.status(CLIENT_ROUTES.test(req.path) ? 200 : 404);
      res.sendFile(path.join(WEB_DIST, 'index.html'), { dotfiles: 'allow' });
    });
  }

  app.use(errorHandler);
  return app;
}
