// Security headers and rate limiting, written by hand instead of adding
// helmet / express-rate-limit (see docs/rfcs/0004-custom-security-middleware.md):
// a few dozen lines we can read, test and explain line by line.

import { config } from '../config.js';
import { HttpError } from './errors.js';

// --- Security headers -------------------------------------------------------

// Photos live in the storage bucket: allow exactly that origin for images.
export const photoOrigin = (() => {
  try {
    return config.storage.publicBaseUrl ? new URL(config.storage.publicBaseUrl).origin : '';
  } catch {
    return '';
  }
})();

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  // style="" attributes (CSS variables set by React) need inline styles.
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data:${photoOrigin ? ` ${photoOrigin}` : ''}`,
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export function securityHeaders(req, res, next) {
  res.set({
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
  });
  if (config.isProduction || req.secure) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  // API answers are personal or change often: never cache them in shared caches.
  if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
  next();
}

// --- Rate limiting -------------------------------------------------------------
// Fixed window per client and bucket, in memory. One server instance (Render
// free plan) makes this correct; with several instances it would move to a
// shared store (Redis/Postgres). The key is the client IP as seen by Express
// with `trust proxy` = 1: X-Forwarded-For values beyond the first proxy are
// ignored, so spoofing that header does not create new buckets.

export function rateLimit({ name, windowMs, max, key = (req) => req.ip, message = 'Demasiadas solicitudes. Esperá un momento.' }) {
  // Functional tests fire hundreds of requests from one IP; they turn limits
  // off. The security tests (test/security.test.js) keep them on.
  if (process.env.RATE_LIMITS === 'off') return (req, res, next) => next();
  const hits = new Map();
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (now - v.start > windowMs) hits.delete(k);
  }, windowMs);
  sweep.unref();

  return function limiter(req, res, next) {
    const k = `${name}:${key(req)}`;
    const now = Date.now();
    let entry = hits.get(k);
    if (!entry || now - entry.start > windowMs) {
      entry = { start: now, count: 0 };
      hits.set(k, entry);
    }
    entry.count += 1;
    const remaining = Math.max(0, max - entry.count);
    res.set('RateLimit-Limit', String(max));
    res.set('RateLimit-Remaining', String(remaining));
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.start + windowMs - now) / 1000)));
      return next(new HttpError(429, message));
    }
    next();
  };
}

const MIN = 60 * 1000;
export const limits = {
  // Everything under /api.
  global: rateLimit({ name: 'global', windowMs: MIN, max: 300 }),
  // Password guessing: per IP and per account.
  loginByIp: rateLimit({ name: 'login-ip', windowMs: 10 * MIN, max: 10, message: 'Demasiados intentos. Esperá unos minutos.' }),
  loginByEmail: rateLimit({
    name: 'login-email',
    windowMs: 10 * MIN,
    max: 8,
    key: (req) => String(req.body?.email || '').toLowerCase(),
    message: 'Demasiados intentos. Esperá unos minutos.',
  }),
  // Reservations: a person apartando many garments to block the store.
  reserve: rateLimit({ name: 'reserve', windowMs: 10 * MIN, max: 10, message: 'Demasiados apartados seguidos. Esperá unos minutos.' }),
  // Order lookups by code: stops enumeration (code guessing).
  orderLookup: rateLimit({ name: 'order-lookup', windowMs: MIN, max: 30 }),
  // Website counters: a person browsing sends a few per minute.
  events: rateLimit({ name: 'events', windowMs: MIN, max: 60 }),
};
