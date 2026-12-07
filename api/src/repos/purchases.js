// Bales / lots ("pacas") and other bulk purchases. Every function takes the
// store id of the logged-in user and filters by it (row-level access).
import { db } from '../db/index.js';
import { localDay } from '../services/finance.js';

export function mapPurchase(r) {
  if (!r) return null;
  return {
    id: r.id,
    name: r.name,
    supplier: r.supplier,
    purchasedOn: r.purchased_on, // 'YYYY-MM-DD' (to_char: no timezone shifts)
    costCordobas: r.cost_cordobas,
    pieceCount: r.piece_count ?? null,
    notes: r.notes,
    createdAt: r.created_at,
  };
}

const COLS = "id, name, supplier, to_char(purchased_on, 'YYYY-MM-DD') AS purchased_on, cost_cordobas, piece_count, notes, created_at";

export async function list(storeId) {
  const { rows } = await db().query(`SELECT ${COLS} FROM purchases WHERE store_id = $1 ORDER BY purchased_on DESC, id DESC`, [storeId]);
  return rows.map(mapPurchase);
}

export async function findById(storeId, id) {
  const { rows } = await db().query(`SELECT ${COLS} FROM purchases WHERE store_id = $1 AND id = $2`, [storeId, id]);
  return mapPurchase(rows[0]);
}

export async function findByClientRequestId(storeId, clientRequestId) {
  const { rows } = await db().query(`SELECT ${COLS} FROM purchases WHERE store_id = $1 AND client_request_id = $2`, [storeId, clientRequestId]);
  return mapPurchase(rows[0]);
}

export async function create(storeId, f, clientRequestId) {
  const { rows } = await db().query(
    `INSERT INTO purchases (store_id, name, supplier, purchased_on, cost_cordobas, piece_count, notes, client_request_id)
     VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8)
     RETURNING ${COLS}`,
    // No date given = today in the store's time zone (see expenses.js).
    [storeId, f.name, f.supplier || '', f.purchasedOn || localDay(Date.now()), f.costCordobas, f.pieceCount ?? null, f.notes || '', clientRequestId || null],
  );
  return mapPurchase(rows[0]);
}

export async function update(storeId, id, f) {
  const v = (x) => (x === undefined ? null : x);
  const { rows } = await db().query(
    `UPDATE purchases
        SET name = COALESCE($3, name),
            supplier = COALESCE($4, supplier),
            purchased_on = COALESCE($5::date, purchased_on),
            cost_cordobas = COALESCE($6, cost_cordobas),
            notes = COALESCE($7, notes),
            piece_count = CASE WHEN $8 THEN $9::integer ELSE piece_count END
      WHERE store_id = $1 AND id = $2
      RETURNING ${COLS}`,
    [storeId, id, v(f.name), v(f.supplier), v(f.purchasedOn), v(f.costCordobas), v(f.notes), f.pieceCount !== undefined, f.pieceCount ?? null],
  );
  return mapPurchase(rows[0]);
}

// Only an empty bale can be deleted: garments and expenses keep their
// history (the foreign keys are ON DELETE RESTRICT as well).
export async function remove(storeId, id) {
  const { rows } = await db().query(
    `DELETE FROM purchases p
      WHERE p.store_id = $1 AND p.id = $2
        AND NOT EXISTS (SELECT 1 FROM items i WHERE i.purchase_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM expenses e WHERE e.purchase_id = p.id)
      RETURNING p.id`,
    [storeId, id],
  );
  return rows.length === 1;
}
