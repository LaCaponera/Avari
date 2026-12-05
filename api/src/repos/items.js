// Garments. Every owner-side function takes the store id of the logged-in user
// and filters by it in SQL (row-level access control, see middleware/auth.js).
// SQL is constant text; every value is a $n parameter.
import { db } from '../db/index.js';

// An offer counts only while it has not ended. Computed on every read, so an
// offer expires by itself at its end time with no job to run.
export const OFFER_ACTIVE = `(i.offer_price_cordobas IS NOT NULL AND (i.offer_ends_at IS NULL OR i.offer_ends_at > now()))`;
// The price a customer pays right now.
export const EFFECTIVE_PRICE = `(CASE WHEN ${OFFER_ACTIVE} THEN i.offer_price_cordobas ELSE i.price_cordobas END)`;

const SELECT = `
  SELECT i.id, i.store_id, i.ref, i.garment, i.brand, i.size, i.color, i.category_key,
         i.price_cordobas, i.notes, i.status, i.sale_channel, i.sold_at, i.archived_at,
         i.client_request_id, i.created_at, i.updated_at,
         i.cost_cordobas, i.purchase_id, pu.name AS purchase_name, i.sold_price_cordobas,
         i.offer_price_cordobas, i.offer_ends_at, ${OFFER_ACTIVE} AS offer_active,
         p.provider AS photo_provider, p.key AS photo_key, p.url AS photo_url,
         p.width AS photo_width, p.height AS photo_height,
         ig.status AS ig_status, ig.container_id AS ig_container_id, ig.media_id AS ig_media_id,
         ig.permalink AS ig_permalink, ig.last_error AS ig_last_error, ig.attempts AS ig_attempts,
         ig.updated_at AS ig_updated_at,
         (SELECT o.id FROM orders o WHERE o.item_id = i.id AND o.status = 'pending') AS active_order_id
    FROM items i
    JOIN photos p ON p.id = i.photo_id
    LEFT JOIN instagram_posts ig ON ig.item_id = i.id
    LEFT JOIN purchases pu ON pu.id = i.purchase_id AND pu.store_id = i.store_id`;

export function mapItem(r) {
  if (!r) return null;
  return {
    id: r.id,
    storeId: r.store_id,
    ref: r.ref,
    garment: r.garment,
    brand: r.brand,
    size: r.size,
    color: r.color,
    category: r.category_key,
    priceCordobas: r.price_cordobas, // listing price
    offer: r.offer_price_cordobas ? { priceCordobas: r.offer_price_cordobas, endsAt: r.offer_ends_at, active: Boolean(r.offer_active) } : null,
    costCordobas: r.cost_cordobas ?? null,
    purchase: r.purchase_id ? { id: r.purchase_id, name: r.purchase_name } : null,
    soldPriceCordobas: r.sold_price_cordobas ?? null,
    notes: r.notes,
    status: r.status,
    saleChannel: r.sale_channel,
    soldAt: r.sold_at,
    archivedAt: r.archived_at,
    clientRequestId: r.client_request_id,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    activeOrderId: r.active_order_id ?? null,
    photo: { provider: r.photo_provider, key: r.photo_key, url: r.photo_url, width: r.photo_width, height: r.photo_height },
    instagram: {
      status: r.ig_status || 'none',
      containerId: r.ig_container_id || null,
      mediaId: r.ig_media_id || null,
      permalink: r.ig_permalink || null,
      lastError: r.ig_last_error || null,
      attempts: r.ig_attempts || 0,
      updatedAt: r.ig_updated_at || null,
    },
  };
}

const many = async (sql, params) => (await db().query(sql, params)).rows.map(mapItem);
const one = async (sql, params) => mapItem((await db().query(sql, params)).rows[0]);

// --- Public catalog ------------------------------------------------------

export function listForCatalog(storeId, category, { offersOnly = false } = {}) {
  return many(
    `${SELECT}
      WHERE i.store_id = $1 AND i.archived_at IS NULL AND i.status IN ('available', 'reserved')
        AND ($2::text IS NULL OR i.category_key = $2)
        AND (NOT $3::boolean OR ${OFFER_ACTIVE})
      ORDER BY i.status, i.created_at DESC
      LIMIT 200`,
    [storeId, category || null, offersOnly],
  );
}

export function listRecentlySold(storeId, limit) {
  return many(
    `${SELECT}
      WHERE i.store_id = $1 AND i.archived_at IS NULL AND i.status = 'sold'
      ORDER BY i.sold_at DESC
      LIMIT $2`,
    [storeId, limit],
  );
}

export function findByRef(storeId, ref) {
  return one(`${SELECT} WHERE i.store_id = $1 AND i.ref = $2 AND i.archived_at IS NULL`, [storeId, ref]);
}

// --- Owner ---------------------------------------------------------------

export function listForOwner(storeId, status) {
  return many(
    `${SELECT}
      WHERE i.store_id = $1 AND i.archived_at IS NULL AND ($2::text IS NULL OR i.status = $2)
      ORDER BY i.created_at DESC
      LIMIT 500`,
    [storeId, status || null],
  );
}

export function listByPurchase(storeId, purchaseId) {
  return many(`${SELECT} WHERE i.store_id = $1 AND i.purchase_id = $2 AND i.archived_at IS NULL ORDER BY i.created_at DESC`, [storeId, purchaseId]);
}

export function findById(storeId, id) {
  return one(`${SELECT} WHERE i.store_id = $1 AND i.id = $2 AND i.archived_at IS NULL`, [storeId, id]);
}

export function findByClientRequestId(storeId, clientRequestId) {
  return one(`${SELECT} WHERE i.store_id = $1 AND i.client_request_id = $2`, [storeId, clientRequestId]);
}

export async function countByStatus(storeId) {
  const { rows } = await db().query(
    `SELECT status, count(*)::int AS n FROM items WHERE store_id = $1 AND archived_at IS NULL GROUP BY status`,
    [storeId],
  );
  return rows;
}

// Creates the photo row and the garment in one transaction; the reference
// (AV-001...) comes from a sequence.
export async function create(storeId, fields, photo, clientRequestId, refPrefix, costing = {}) {
  const id = await db().tx(async (q) => {
    const { rows: ph } = await q(`INSERT INTO photos (provider, key, url, width, height) VALUES ($1, $2, $3, $4, $5) RETURNING id`, [
      photo.provider,
      photo.key,
      photo.url,
      photo.width ?? null,
      photo.height ?? null,
    ]);
    const { rows: seq } = await q(`SELECT nextval('item_ref_seq')::int AS n`);
    const ref = `${refPrefix}-${String(seq[0].n).padStart(3, '0')}`;
    const { rows } = await q(
      `INSERT INTO items (store_id, ref, garment, brand, size, color, category_key, price_cordobas, notes, photo_id, client_request_id,
                          cost_cordobas, purchase_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING id`,
      [
        storeId,
        ref,
        fields.garment,
        fields.brand || '',
        fields.size,
        fields.color || '',
        fields.category,
        fields.priceCordobas,
        fields.notes || '',
        ph[0].id,
        clientRequestId || null,
        costing.costCordobas ?? null,
        costing.purchaseId ?? null,
      ],
    );
    return rows[0].id;
  });
  return findById(storeId, id);
}

// Partial update: a field left undefined keeps its value (COALESCE). The SQL
// text is constant; there is no dynamic SQL anywhere in the API.
export async function update(storeId, id, f) {
  const v = (x) => (x === undefined ? null : x);
  await db().query(
    `UPDATE items
        SET garment = COALESCE($3, garment),
            brand = COALESCE($4, brand),
            size = COALESCE($5, size),
            color = COALESCE($6, color),
            category_key = COALESCE($7, category_key),
            price_cordobas = COALESCE($8, price_cordobas),
            notes = COALESCE($9, notes),
            updated_at = now()
      WHERE store_id = $1 AND id = $2 AND archived_at IS NULL`,
    [storeId, id, v(f.garment), v(f.brand), v(f.size), v(f.color), v(f.category), v(f.priceCordobas), v(f.notes)],
  );
  return findById(storeId, id);
}

// Cost and bale. Each field changes only when its "set" flag is true, so a
// value can also be cleared (null). Constant SQL, values as parameters.
export async function setCosting(storeId, id, { costCordobas, purchaseId }) {
  await db().query(
    `UPDATE items
        SET cost_cordobas = CASE WHEN $3 THEN $4::integer ELSE cost_cordobas END,
            purchase_id   = CASE WHEN $5 THEN $6::integer ELSE purchase_id END,
            updated_at = now()
      WHERE store_id = $1 AND id = $2 AND archived_at IS NULL`,
    [storeId, id, costCordobas !== undefined, costCordobas ?? null, purchaseId !== undefined, purchaseId ?? null],
  );
  return findById(storeId, id);
}

export async function setSoldPrice(storeId, id, priceCordobas) {
  await db().query(
    `UPDATE items SET sold_price_cordobas = $3, updated_at = now() WHERE store_id = $1 AND id = $2 AND status = 'sold'`,
    [storeId, id, priceCordobas],
  );
  return findById(storeId, id);
}

export async function setOffer(storeId, id, priceCordobas, endsAt) {
  await db().query(
    `UPDATE items SET offer_price_cordobas = $3, offer_ends_at = $4, updated_at = now()
      WHERE store_id = $1 AND id = $2 AND archived_at IS NULL`,
    [storeId, id, priceCordobas, endsAt],
  );
  return findById(storeId, id);
}

export async function clearOffer(storeId, id) {
  await db().query(
    `UPDATE items SET offer_price_cordobas = NULL, offer_ends_at = NULL, updated_at = now()
      WHERE store_id = $1 AND id = $2`,
    [storeId, id],
  );
  return findById(storeId, id);
}

export async function archive(storeId, id) {
  const { rows } = await db().query(
    `UPDATE items SET archived_at = now(), updated_at = now()
      WHERE store_id = $1 AND id = $2 AND archived_at IS NULL AND status <> 'reserved'
      RETURNING id`,
    [storeId, id],
  );
  return rows.length === 1;
}
