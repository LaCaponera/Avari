// Reference data loaded once at startup: the public store and the categories.
import { config } from '../config.js';
import { db } from '../db/index.js';

let store = null;
let categories = [];

export async function loadReferenceData() {
  const { rows } = await db().query('SELECT id, slug, name FROM stores WHERE slug = $1', [config.storeSlug]);
  if (!rows[0]) throw new Error(`Store "${config.storeSlug}" not found. Did the migrations run?`);
  store = rows[0];
  categories = (await db().query('SELECT key, label FROM categories ORDER BY position, key')).rows;
}

// The store the public website sells for.
export function publicStoreId() {
  if (!store) throw new Error('Reference data not loaded');
  return store.id;
}

export function listCategories() {
  return categories;
}

export function categoryKeys() {
  return categories.map((c) => c.key);
}

export function categoryLabel(key) {
  return categories.find((c) => c.key === key)?.label || key;
}
