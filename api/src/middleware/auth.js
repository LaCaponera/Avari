// Single-owner authentication: Daniel logs in with ADMIN_PASSWORD and receives
// a signed token (JWT) that the mobile app keeps in the iPhone keychain.
import { createHash, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { HttpError } from './errors.js';

const TOKEN_TTL = '30d';

function sameSecret(a, b) {
  // Hash first so both buffers have equal length; compare in constant time.
  const ha = createHash('sha256').update(String(a)).digest();
  const hb = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(ha, hb);
}

export function checkPassword(password) {
  if (!config.adminPassword || !config.jwtSecret) {
    throw new HttpError(503, 'El servidor no tiene configurado el acceso de administrador.');
  }
  return sameSecret(password || '', config.adminPassword);
}

export function issueToken() {
  return jwt.sign({ role: 'owner' }, config.jwtSecret, { expiresIn: TOKEN_TTL });
}

export function requireOwner(req, res, next) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new HttpError(401, 'Iniciá sesión para continuar.'));
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    if (payload.role !== 'owner') throw new Error('wrong role');
    next();
  } catch {
    next(new HttpError(401, 'Tu sesión venció. Iniciá sesión de nuevo.'));
  }
}

// Minimal in-memory brute-force protection for the login endpoint.
const attempts = new Map();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;

export function loginRateLimit(req, res, next) {
  const key = req.ip;
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || now - entry.start > WINDOW_MS) {
    attempts.set(key, { start: now, count: 1 });
    return next();
  }
  entry.count += 1;
  if (entry.count > MAX_ATTEMPTS) {
    return next(new HttpError(429, 'Demasiados intentos. Esperá unos minutos.'));
  }
  next();
}
