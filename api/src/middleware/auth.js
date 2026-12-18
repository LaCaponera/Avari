// Authentication and row-level access control.
//
// Login: email + password, checked against a bcrypt hash. The session is a
// signed JWT that travels:
//   * on the web, in an HttpOnly; Secure; SameSite=Strict cookie (JavaScript
//     cannot read it, other sites cannot send it);
//   * in the phone app, in the iOS Keychain / Android KeyStore, sent as
//     "Authorization: Bearer" (a native app is not a browser: no cookies).
//
// Row-level access control (BOLA/IDOR prevention): requireOwner puts the
// user's store_id on req.user, and every owner query filters by it in SQL
// (WHERE store_id = $1). An id from another store simply does not exist.

import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import * as Users from '../repos/users.js';
import { HttpError } from './errors.js';

export const SESSION_COOKIE = 'avari_session';
// 30 days, renewed every time the app opens (POST /api/auth/refresh): an
// owner who uses the app at least once a month never has to log in again.
// Logging out, or changing the password, ends it before that.
export const TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
// Compared when the email does not exist, so both paths take the same time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-account', 12);

export async function verifyCredentials(email, password) {
  if (!config.jwtSecret) throw new HttpError(503, 'El servidor no tiene configurado el acceso de administrador.');
  const user = typeof email === 'string' ? await Users.findByEmail(email) : null;
  const ok = await bcrypt.compare(String(password || ''), user?.passwordHash || DUMMY_HASH);
  return ok && user ? user : null;
}

export function issueToken(user) {
  return jwt.sign({ sub: String(user.id), store: user.storeId, role: user.role }, config.jwtSecret, {
    expiresIn: TOKEN_TTL_SECONDS,
    algorithm: 'HS256',
  });
}

export function cookieOptions(req) {
  return {
    httpOnly: true,
    secure: config.isProduction || req.secure,
    sameSite: 'strict',
    path: '/api',
    maxAge: TOKEN_TTL_SECONDS * 1000,
  };
}

// Tiny cookie reader for the one cookie we use (no dependency needed).
function readCookie(req, name) {
  const header = req.get('cookie') || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

function tokenFrom(req) {
  const header = req.get('authorization') || '';
  if (header.startsWith('Bearer ')) return { token: header.slice(7), via: 'bearer' };
  const cookie = readCookie(req, SESSION_COOKIE);
  return cookie ? { token: cookie, via: 'cookie' } : { token: null, via: null };
}

export async function requireOwner(req, res, next) {
  try {
    const { token, via } = tokenFrom(req);
    if (!token) throw new HttpError(401, 'Iniciá sesión para continuar.');
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    } catch {
      throw new HttpError(401, 'Tu sesión venció. Iniciá sesión de nuevo.');
    }
    // The account must still exist and still belong to the same store.
    const user = await Users.findById(Number(payload.sub));
    if (!user || user.storeId !== payload.store) throw new HttpError(401, 'Tu sesión ya no es válida.');
    // A session opened before the last password change is over.
    if (user.passwordChangedAt && payload.iat < Math.floor(new Date(user.passwordChangedAt).getTime() / 1000)) {
      throw new HttpError(401, 'La contraseña cambió. Iniciá sesión de nuevo.');
    }
    req.user = { id: user.id, storeId: user.storeId, role: user.role, email: user.email };
    req.authVia = via;
    next();
  } catch (error) {
    next(error);
  }
}

// Cookie sessions: a state-changing request must come from our own origin
// (defense in depth on top of SameSite=Strict). Bearer requests (the phone
// app) carry no ambient credentials and are not affected.
export function requireSameOrigin(req, res, next) {
  if (req.authVia !== 'cookie' || ['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (!origin) return next();
  const host = `${req.protocol}://${req.get('host')}`;
  if (origin === host || config.corsOrigins.includes(origin)) return next();
  next(new HttpError(403, 'Origen no permitido.'));
}
