// Garments. Every owner-side function takes the store id of the logged-in user
// and filters by it in SQL (row-level access control, see middleware/auth.js).
// SQL is constant text; every value is a $n parameter.
import { db } from '../db/index.js';

const SELECT = `
  SELECT i.id, i.store_id, i.ref, i.garment, i.brand, i.size, i.color, i.category_key,
         i.price_cordobas, i.notes, i.status, i.sale_channel, i.sold_at, i.archived_at,
         i.client_request_id, i.created_at, i.updated_at,
         p.provider AS photo_provider, p.key AS photo_key, p.url AS photo_url,
         p.width AS photo_width, p.height AS photo_height,
         ig.status AS ig_status, ig.container_id AS ig_container_id, ig.media_id AS ig_media_id,
         ig.permalink AS ig_permalink, ig.last_error AS ig_last_error, ig.attempts AS ig_attempts,
         ig.updated_at AS ig_updated_at,
         (SELECT o.id FROM orders o WHERE o.item_id = i.id AND o.status = 'pending') AS active_order_id
    FROM items i
    JOIN photos p ON p.id = i.photo_id
    LEFT JOIN instagram_posts ig ON ig.item_id = i.id`;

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
    priceCordobas: r.price_cordobas,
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

export function listForCatalog(storeId, category) {
  return many(
    `${SELECT}
      WHERE i.store_id = $1 AND i.archived_at IS NULL AND i.status IN ('available', 'reserved')
        AND ($2::text IS NULL OR i.category_key = $2)
      ORDER BY i.status, i.created_at DESC
      LIMIT 200`,
    [storeId, category || null],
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
export async function create(storeId, fields, photo, clientRequestId, refPrefix) {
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
      `INSERT INTO items (store_id, ref, garment, brand, size, color, category_key, price_cordobas, notes, photo_id, client_request_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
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

export async function archive(storeId, id) {
  const { rows } = await db().query(
    `UPDATE items SET archived_at = now(), updated_at = now()
      WHERE store_id = $1 AND id = $2 AND archived_at IS NULL AND status <> 'reserved'
      RETURNING id`,
    [storeId, id],
  );
  return rows.length === 1;
}
