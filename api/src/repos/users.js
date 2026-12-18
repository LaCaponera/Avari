// Owner accounts. Passwords are stored only as bcrypt hashes.
import bcrypt from 'bcryptjs';
import { db } from '../db/index.js';

export const BCRYPT_COST = 12;

const map = (r) =>
  r && { id: r.id, storeId: r.store_id, email: r.email, role: r.role, passwordHash: r.password_hash, passwordChangedAt: r.password_changed_at || null };

export async function findByEmail(email) {
  const { rows } = await db().query('SELECT * FROM users WHERE email = $1', [String(email).trim().toLowerCase()]);
  return map(rows[0]);
}

export async function findById(id) {
  const { rows } = await db().query('SELECT * FROM users WHERE id = $1', [id]);
  return map(rows[0]);
}

export async function create({ storeId, email, password, role = 'owner' }) {
  const hash = await bcrypt.hash(password, BCRYPT_COST);
  const { rows } = await db().query('INSERT INTO users (store_id, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING *', [
    storeId,
    String(email).trim().toLowerCase(),
    hash,
    role,
  ]);
  return map(rows[0]);
}

// Creates the first owner from ADMIN_EMAIL / ADMIN_PASSWORD if it does not
// exist yet. It never overwrites an existing password.
export async function ensureOwner({ storeId, email, password }) {
  if (!email || !password) return null;
  const existing = await findByEmail(email);
  if (existing) return existing;
  return create({ storeId, email, password, role: 'owner' });
}

// New password: a new hash and the moment of the change (sessions opened
// before it stop working, see requireOwner).
export async function setPassword(id, password) {
  const hash = await bcrypt.hash(password, BCRYPT_COST);
  // The API's clock, not the database's: the new session token is signed with
  // the same clock, so it never looks older than the change.
  const { rows } = await db().query('UPDATE users SET password_hash = $2, password_changed_at = $3 WHERE id = $1 RETURNING *', [id, hash, new Date()]);
  return map(rows[0]);
}
