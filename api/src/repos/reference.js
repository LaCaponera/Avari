// Reference data loaded at startup (and again when the owner edits his
// categories): the public store and the categories.
import { config } from '../config.js';
import { db } from '../db/index.js';

let store = null;
let categories = [];

export async function loadReferenceData() {
  const { rows } = await db().query('SELECT id, slug, name FROM stores WHERE slug = $1', [config.storeSlug]);
  if (!rows[0]) throw new Error(`Store "${config.storeSlug}" not found. Did the migrations run?`);
  store = rows[0];
  // Hidden categories (archived_at) leave the website and the form, but their
  // key and name still work for the garments already in them.
  categories = (await db().query('SELECT key, label, is_default, archived_at FROM categories ORDER BY position, key')).rows.map((c) => ({
    key: c.key,
    label: c.label,
    isDefault: Boolean(c.is_default),
    archived: Boolean(c.archived_at),
  }));
}

// The store the public website sells for.
export function publicStoreId() {
  if (!store) throw new Error('Reference data not loaded');
  return store.id;
}

// The categories the website and the garment form offer, in the owner's order.
export function listCategories() {
  return categories.filter((c) => !c.archived).map(({ key, label }) => ({ key, label }));
}

export function defaultCategory() {
  return categories.find((c) => c.isDefault && !c.archived)?.key || null;
}

export function categoryKeys() {
  return categories.map((c) => c.key);
}

export function categoryLabel(key) {
  return categories.find((c) => c.key === key)?.label || key;
}
