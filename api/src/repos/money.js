// Outside sales and the owner's capital moves (migration 009).
import { db } from '../db/index.js';
import { localDay } from '../services/finance.js';

const mapSale = (r) =>
  r && {
    id: String(r.id),
    description: r.description,
    amountCordobas: r.amount_cordobas,
    costCordobas: r.cost_cordobas ?? null,
    grossProfitCordobas: r.amount_cordobas - (r.cost_cordobas ?? 0),
    soldOn: r.sold_on,
    createdAt: r.created_at,
  };

const SALE = `SELECT id, description, amount_cordobas, cost_cordobas, to_char(sold_on, 'YYYY-MM-DD') AS sold_on, created_at FROM outside_sales`;

export async function listSales(storeId, { from = null, to = null } = {}) {
  const { rows } = await db().query(
    `${SALE} WHERE store_id = $1 AND ($2::date IS NULL OR sold_on >= $2) AND ($3::date IS NULL OR sold_on <= $3)
      ORDER BY sold_on DESC, id DESC LIMIT 1000`,
    [storeId, from, to],
  );
  return rows.map(mapSale);
}

export async function findSale(storeId, id) {
  return mapSale((await db().query(`${SALE} WHERE store_id = $1 AND id = $2`, [storeId, id])).rows[0]);
}

export async function findSaleByClientRequestId(storeId, clientRequestId) {
  return mapSale((await db().query(`${SALE} WHERE store_id = $1 AND client_request_id = $2`, [storeId, clientRequestId])).rows[0]);
}

export async function createSale(storeId, f, clientRequestId) {
  const { rows } = await db().query(
    `INSERT INTO outside_sales (store_id, description, amount_cordobas, cost_cordobas, sold_on, client_request_id)
     VALUES ($1, $2, $3, $4, $5::date, $6) RETURNING id`,
    [storeId, f.description, f.amountCordobas, f.costCordobas ?? null, f.soldOn || localDay(Date.now()), clientRequestId || null],
  );
  return findSale(storeId, rows[0].id);
}

export async function removeSale(storeId, id) {
  return (await db().query('DELETE FROM outside_sales WHERE store_id = $1 AND id = $2 RETURNING id', [storeId, id])).rows.length === 1;
}

// --- capital ------------------------------------------------------------------

const mapMove = (r) =>
  r && {
    id: String(r.id),
    kind: r.kind,
    amountCordobas: r.amount_cordobas,
    savedCordobas: r.saved_cordobas ?? null,
    movedOn: r.moved_on,
    note: r.note,
    createdAt: r.created_at,
  };

const MOVE = `SELECT id, kind, amount_cordobas, saved_cordobas, to_char(moved_on, 'YYYY-MM-DD') AS moved_on, note, created_at FROM capital_moves`;

export async function listMoves(storeId) {
  return (await db().query(`${MOVE} WHERE store_id = $1 ORDER BY moved_on, created_at, id`, [storeId])).rows.map(mapMove);
}

export async function findMove(storeId, id) {
  return mapMove((await db().query(`${MOVE} WHERE store_id = $1 AND id = $2`, [storeId, id])).rows[0]);
}

export async function findMoveByClientRequestId(storeId, clientRequestId) {
  return mapMove((await db().query(`${MOVE} WHERE store_id = $1 AND client_request_id = $2`, [storeId, clientRequestId])).rows[0]);
}

export async function createMove(storeId, f, clientRequestId) {
  const { rows } = await db().query(
    `INSERT INTO capital_moves (store_id, kind, amount_cordobas, saved_cordobas, moved_on, note, client_request_id)
     VALUES ($1, $2, $3, $4, $5::date, $6, $7) RETURNING id`,
    [storeId, f.kind, f.amountCordobas, f.kind === 'start' ? (f.savedCordobas ?? 0) : null, f.movedOn || localDay(Date.now()), f.note || '', clientRequestId || null],
  );
  return findMove(storeId, rows[0].id);
}

export async function removeMove(storeId, id) {
  return (await db().query('DELETE FROM capital_moves WHERE store_id = $1 AND id = $2 RETURNING id', [storeId, id])).rows.length === 1;
}
