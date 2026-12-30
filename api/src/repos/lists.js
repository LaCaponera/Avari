// The owner's lists for the garment form (migration 008):
//   category  the categories table (the website filters by its key)
//   garment, brand, color  store_options
// Every list works the same way: add, rename, reorder, hide, restore, and
// pick one default that comes already chosen in a new garment.
import { db } from '../db/index.js';
import { loadReferenceData } from './reference.js';

export const LISTS = ['category', 'garment', 'brand', 'color'];
export const TEXT_LISTS = ['garment', 'brand', 'color'];
const MAX = { category: 40, garment: 40, brand: 40, color: 30 }; // the items columns

export const maxLength = (list) => MAX[list];

function conflict(message) {
  return Object.assign(new Error(message), { code: 'LIST_CONFLICT' });
}

const mapOption = (r) => ({ id: String(r.id), label: r.label, isDefault: r.is_default, archived: Boolean(r.archived_at) });

// All four lists, ordered; archived ones only when asked (the "Mis listas" screen).
export async function all(storeId, { includeArchived = false } = {}) {
  const [cats, opts] = await Promise.all([
    db().query(`SELECT key AS id, label, is_default, archived_at FROM categories ${includeArchived ? '' : 'WHERE archived_at IS NULL'} ORDER BY position, key`),
    db().query(
      `SELECT id, list, label, is_default, archived_at FROM store_options
        WHERE store_id = $1 ${includeArchived ? '' : 'AND archived_at IS NULL'}
        ORDER BY position, lower(label)`,
      [storeId],
    ),
  ]);
  const out = { category: cats.rows.map(mapOption) };
  for (const list of TEXT_LISTS) out[list] = opts.rows.filter((r) => r.list === list).map(mapOption);
  return out;
}

function slugify(label) {
  return label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 30);
}

// Adds an option (or brings back a hidden one with the same name).
export async function add(storeId, list, label) {
  if (list === 'category') {
    const same = (await db().query('SELECT key, archived_at FROM categories WHERE lower(label) = lower($1)', [label])).rows[0];
    if (same && !same.archived_at) throw conflict('Esa categoría ya existe.');
    let key = same?.key;
    if (same) await db().query('UPDATE categories SET archived_at = NULL WHERE key = $1', [key]);
    else {
      const base = slugify(label) || 'categoria';
      const taken = new Set((await db().query('SELECT key FROM categories')).rows.map((r) => r.key));
      key = base;
      for (let n = 2; taken.has(key); n++) key = `${base.slice(0, 26)}-${n}`;
      await db().query('INSERT INTO categories (key, label, position) VALUES ($1, $2, (SELECT COALESCE(max(position), 0) + 1 FROM categories))', [key, label]);
    }
    await loadReferenceData();
    return key;
  }
  const { rows } = await db().query(
    `INSERT INTO store_options (store_id, list, label, position)
     VALUES ($1, $2::varchar, $3::varchar, (SELECT COALESCE(max(position), 0) + 1 FROM store_options WHERE store_id = $1 AND list = $2::varchar))
     ON CONFLICT (store_id, list, lower(label)) DO UPDATE SET archived_at = NULL
     RETURNING id`,
    [storeId, list, label],
  );
  return String(rows[0].id);
}

// The words a new garment used and the lists did not have yet join the lists,
// so the owner never types them twice (hidden ones stay hidden).
export async function remember(storeId, fields) {
  for (const list of TEXT_LISTS) {
    const label = String(fields[list] || '').trim();
    if (!label) continue;
    await db().query(
      `INSERT INTO store_options (store_id, list, label, position)
       VALUES ($1, $2::varchar, $3::varchar, (SELECT COALESCE(max(position), 0) + 1 FROM store_options WHERE store_id = $1 AND list = $2::varchar))
       ON CONFLICT DO NOTHING`,
      [storeId, list, label],
    );
  }
}

async function findText(storeId, list, id) {
  const { rows } = await db().query('SELECT id, label, is_default, archived_at FROM store_options WHERE store_id = $1 AND list = $2 AND id = $3', [storeId, list, id]);
  return rows[0] || null;
}

// change: { label?, isDefault?, archived?, move?: 'up' | 'down' }
// Renaming also renames the garments that use the old words (a typo fixed
// once is fixed everywhere). Returns false when the option does not exist.
export async function update(storeId, list, id, change) {
  if (list === 'category') return updateCategory(storeId, id, change);
  const current = await findText(storeId, list, id);
  if (!current) return false;
  await db().tx(async (q) => {
    if (change.label !== undefined && change.label !== current.label) {
      const clash = (await q('SELECT id FROM store_options WHERE store_id = $1 AND list = $2 AND lower(label) = lower($3) AND id <> $4', [storeId, list, change.label, id])).rows[0];
      if (clash) throw conflict('Ya hay otra opción con ese nombre.');
      await q('UPDATE store_options SET label = $1 WHERE id = $2', [change.label, id]);
      await q(`UPDATE items SET ${list} = $1, updated_at = now() WHERE store_id = $2 AND ${list} = $3`, [change.label, storeId, current.label]);
    }
    if (change.archived === true) await q('UPDATE store_options SET archived_at = now(), is_default = false WHERE id = $1', [id]);
    if (change.archived === false) await q('UPDATE store_options SET archived_at = NULL WHERE id = $1', [id]);
    if (change.isDefault === true) {
      await q('UPDATE store_options SET is_default = false WHERE store_id = $1 AND list = $2 AND is_default', [storeId, list]);
      await q('UPDATE store_options SET is_default = true, archived_at = NULL WHERE id = $1', [id]);
    }
    if (change.isDefault === false) await q('UPDATE store_options SET is_default = false WHERE id = $1', [id]);
    if (change.move) await move(q, 'store_options', 'id', id, change.move, 'store_id = $1 AND list = $2', [storeId, list]);
  });
  return true;
}

async function updateCategory(storeId, key, change) {
  const current = (await db().query('SELECT key, label, archived_at FROM categories WHERE key = $1', [key])).rows[0];
  if (!current) return false;
  await db().tx(async (q) => {
    if (change.label !== undefined && change.label !== current.label) {
      const clash = (await q('SELECT key FROM categories WHERE lower(label) = lower($1) AND key <> $2', [change.label, key])).rows[0];
      if (clash) throw conflict('Ya hay otra categoría con ese nombre.');
      // Only the name changes: the key stays, so links to /catalogo/<key> keep working.
      await q('UPDATE categories SET label = $1 WHERE key = $2', [change.label, key]);
    }
    if (change.archived === true) {
      const left = (await q('SELECT count(*)::int AS n FROM categories WHERE archived_at IS NULL AND key <> $1', [key])).rows[0].n;
      if (!left) throw conflict('Tiene que quedar al menos una categoría.');
      await q('UPDATE categories SET archived_at = now(), is_default = false WHERE key = $1', [key]);
    }
    if (change.archived === false) await q('UPDATE categories SET archived_at = NULL WHERE key = $1', [key]);
    if (change.isDefault === true) {
      await q('UPDATE categories SET is_default = false WHERE is_default');
      await q('UPDATE categories SET is_default = true, archived_at = NULL WHERE key = $1', [key]);
    }
    if (change.isDefault === false) await q('UPDATE categories SET is_default = false WHERE key = $1', [key]);
    if (change.move) await move(q, 'categories', 'key', key, change.move, 'true', []);
  });
  await loadReferenceData();
  return true;
}

// Swaps an option with its neighbour, after renumbering the list 1..n so
// equal positions (the starting lists) still move one step at a time.
async function move(q, table, idCol, id, direction, where, params) {
  const order = table === 'categories' ? 'position, key' : 'position, lower(label)';
  const rows = (await q(`SELECT ${idCol} AS id FROM ${table} WHERE ${where} ORDER BY ${order}`, params)).rows.map((r) => String(r.id));
  const i = rows.indexOf(String(id));
  const j = direction === 'up' ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= rows.length) return;
  [rows[i], rows[j]] = [rows[j], rows[i]];
  for (const [n, rowId] of rows.entries()) await q(`UPDATE ${table} SET position = $1 WHERE ${idCol} = $2`, [n + 1, rowId]);
}
