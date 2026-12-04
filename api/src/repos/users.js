// Owner accounts. Passwords are stored only as bcrypt hashes.
import bcrypt from 'bcryptjs';
import { db } from '../db/index.js';

export const BCRYPT_COST = 12;

const map = (r) => r && { id: r.id, storeId: r.store_id, email: r.email, role: r.role, passwordHash: r.password_hash };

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
