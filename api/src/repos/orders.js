// Reservations ("apartados"). Owner-side reads filter by store_id.
import { db } from '../db/index.js';

const SELECT = `
  SELECT o.id, o.store_id, o.code, o.status, o.payment_method, o.customer_note, o.price_cordobas,
         o.cancel_reason, o.created_at, o.expires_at, o.confirmed_at, o.cancelled_at,
         o.item_id, i.ref AS item_ref, i.garment AS item_garment, i.brand AS item_brand,
         p.provider AS photo_provider, p.key AS photo_key, p.url AS photo_url,
         c.name AS customer_name, c.phone AS customer_phone
    FROM orders o
    JOIN items i ON i.id = o.item_id
    JOIN photos p ON p.id = i.photo_id
    JOIN customers c ON c.id = o.customer_id`;

export function mapOrder(r) {
  if (!r) return null;
  return {
    id: r.id,
    storeId: r.store_id,
    code: r.code,
    status: r.status,
    paymentMethod: r.payment_method,
    customerNote: r.customer_note,
    priceCordobas: r.price_cordobas,
    cancelReason: r.cancel_reason,
    createdAt: r.created_at,
    expiresAt: r.expires_at,
    confirmedAt: r.confirmed_at,
    cancelledAt: r.cancelled_at,
    itemId: r.item_id,
    itemRef: r.item_ref,
    itemTitle: [r.item_garment, r.item_brand].filter(Boolean).join(' '),
    photo: { provider: r.photo_provider, key: r.photo_key, url: r.photo_url },
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
  };
}

export async function findByCode(code) {
  const { rows } = await db().query(`${SELECT} WHERE o.code = $1`, [code]);
  return mapOrder(rows[0]);
}

export async function findById(storeId, id) {
  const { rows } = await db().query(`${SELECT} WHERE o.store_id = $1 AND o.id = $2`, [storeId, id]);
  return mapOrder(rows[0]);
}

export async function listForOwner(storeId, status) {
  const { rows } = await db().query(
    `${SELECT} WHERE o.store_id = $1 AND ($2::text IS NULL OR o.status = $2) ORDER BY o.created_at DESC LIMIT 200`,
    [storeId, status || null],
  );
  return rows.map(mapOrder);
}

export async function countPending(storeId) {
  const { rows } = await db().query(`SELECT count(*)::int AS n FROM orders WHERE store_id = $1 AND status = 'pending'`, [storeId]);
  return rows[0].n;
}
