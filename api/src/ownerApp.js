// Serves the owner app's web build (mobile/dist, made by `npm run build:web
// --prefix mobile`) at /app. It is the same Expo app the owner runs on the
// phone, compiled for the browser, so it can be added to the iPhone's home
// screen from Safari without the App Store.
//
//  - hashed bundles under /app/_expo/ and /app/assets/ are cached for a year;
//  - the page shell and the service worker are always revalidated, so a new
//    deploy reaches the phone on the next open with signal;
//  - any other /app/... path answers with the shell (client-side routes such
//    as /app/item/12), never with the customer website.
//
// Headers differ from the website in two ways, both needed by the app:
// the camera is allowed for this origin (guided camera), and images, fetches
// may use blob:/data: URLs (photos picked in the browser before upload).
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import { photoOrigin } from './middleware/security.js';

export const OWNER_APP_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${photoOrigin ? ` ${photoOrigin}` : ''}`,
  "font-src 'self' data:",
  `connect-src 'self' data: blob:${photoOrigin ? ` ${photoOrigin}` : ''}`,
  "media-src 'self' blob:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

function ownerHeaders(req, res, next) {
  res.set({
    'Content-Security-Policy': OWNER_APP_CSP,
    'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(), payment=()',
    'X-Robots-Tag': 'noindex',
  });
  next();
}

const longCache = (p) => p.startsWith('/_expo/') || p.startsWith('/assets/');

export function mountOwnerApp(app, dist) {
  const indexFile = path.join(dist, 'index.html');
  if (!existsSync(indexFile)) return false;
  let shell = readFileSync(indexFile, 'utf8');
  let builtAt = statSync(indexFile).mtimeMs;
  const currentShell = () => {
    try {
      const m = statSync(indexFile).mtimeMs;
      if (m !== builtAt) {
        shell = readFileSync(indexFile, 'utf8');
        builtAt = m;
      }
    } catch {
      // build in progress: keep the last good shell
    }
    return shell;
  };

  const router = express.Router();
  router.use(ownerHeaders);
  router.get('/sw.js', (req, res) => {
    res.set({ 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/app/' }).sendFile(path.join(dist, 'sw.js'));
  });
  router.use(
    express.static(dist, {
      index: false,
      setHeaders: (res, file) => {
        const rel = '/' + path.relative(dist, file).split(path.sep).join('/');
        res.set('Cache-Control', longCache(rel) ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    }),
  );
  // Client routes (and /app itself): the shell. Missing bundle files are a 404.
  router.get(/.*/, (req, res) => {
    if (/\.[a-z0-9]{2,5}$/i.test(req.path)) return res.status(404).type('text').send('Not found');
    res.set('Cache-Control', 'no-cache').type('html').send(currentShell());
  });
  app.get(/^\/app$/, (req, res) => res.redirect(301, '/app/')); // exact path only
  app.use('/app/', router);
  return true;
}
