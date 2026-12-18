// Empties a store before it goes live: garments (with their photos and
// Instagram records), reservations, customers, bales and expenses. The store,
// its owner accounts and the categories stay. Used by scripts/reset-store.mjs.
//
// Everything is deleted in ONE transaction: either all of it goes, or nothing.
// Photo files in the bucket are removed afterwards (a file left behind only
// takes space; a database row left behind would be a broken garment).
import { db } from '../db/index.js';
import { discardPhoto } from './photos.js';

const COUNTS = {
  items: 'SELECT count(*)::int AS n FROM items WHERE store_id = $1',
  orders: 'SELECT count(*)::int AS n FROM orders WHERE store_id = $1',
  customers: 'SELECT count(*)::int AS n FROM customers WHERE store_id = $1',
  purchases: 'SELECT count(*)::int AS n FROM purchases WHERE store_id = $1',
  expenses: 'SELECT count(*)::int AS n FROM expenses WHERE store_id = $1',
};

export async function countStore(storeId) {
  const out = {};
  for (const [name, sql] of Object.entries(COUNTS)) out[name] = (await db().query(sql, [storeId])).rows[0].n;
  return out;
}

export async function resetStore(storeId) {
  const before = await countStore(storeId);
  const photos = await db().tx(async (q) => {
    const { rows } = await q(
      `SELECT p.id, p.provider, p.key FROM photos p
        WHERE p.id IN (SELECT photo_id FROM items WHERE store_id = $1
                       UNION SELECT ip.photo_id FROM item_photos ip JOIN items i ON i.id = ip.item_id WHERE i.store_id = $1)`,
      [storeId],
    );
    await q('DELETE FROM orders WHERE store_id = $1', [storeId]);
    await q('DELETE FROM customers WHERE store_id = $1', [storeId]);
    await q('DELETE FROM items WHERE store_id = $1', [storeId]); // item_photos, instagram_posts cascade
    await q('DELETE FROM expenses WHERE store_id = $1', [storeId]);
    await q('DELETE FROM purchases WHERE store_id = $1', [storeId]);
    if (rows.length) await q('DELETE FROM photos WHERE id = ANY($1::int[])', [rows.map((r) => r.id)]);
    // With no garments left anywhere, the next one is AV-001 again.
    const { rows: left } = await q('SELECT count(*)::int AS n FROM items');
    if (left[0].n === 0) await q('ALTER SEQUENCE item_ref_seq RESTART WITH 1');
    return rows;
  });
  let filesFailed = 0;
  for (const photo of photos) {
    try {
      await discardPhoto(photo);
    } catch {
      filesFailed += 1;
    }
  }
  return { deleted: before, photos: photos.length, filesFailed };
}
