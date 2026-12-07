// Extra costs: transport, washing, shipping… Linked to a bale or general.
import { db } from '../db/index.js';
import { localDay } from '../services/finance.js';

export const EXPENSE_KINDS = ['transporte', 'lavado', 'envio', 'empaque', 'publicidad', 'otro'];

export function mapExpense(r) {
  if (!r) return null;
  return {
    id: r.id,
    kind: r.kind,
    amountCordobas: r.amount_cordobas,
    spentOn: r.spent_on, // 'YYYY-MM-DD'
    note: r.note,
    purchase: r.purchase_id ? { id: r.purchase_id, name: r.purchase_name } : null,
    createdAt: r.created_at,
  };
}

const SELECT = `
  SELECT e.id, e.kind, e.amount_cordobas, to_char(e.spent_on, 'YYYY-MM-DD') AS spent_on, e.note, e.purchase_id, p.name AS purchase_name, e.created_at
    FROM expenses e
    LEFT JOIN purchases p ON p.id = e.purchase_id AND p.store_id = e.store_id`;

export async function list(storeId, { from = null, to = null } = {}) {
  const { rows } = await db().query(
    `${SELECT}
      WHERE e.store_id = $1 AND ($2::date IS NULL OR e.spent_on >= $2) AND ($3::date IS NULL OR e.spent_on <= $3)
      ORDER BY e.spent_on DESC, e.id DESC
      LIMIT 1000`,
    [storeId, from, to],
  );
  return rows.map(mapExpense);
}

export async function findById(storeId, id) {
  const { rows } = await db().query(`${SELECT} WHERE e.store_id = $1 AND e.id = $2`, [storeId, id]);
  return mapExpense(rows[0]);
}

export async function findByClientRequestId(storeId, clientRequestId) {
  const { rows } = await db().query(`${SELECT} WHERE e.store_id = $1 AND e.client_request_id = $2`, [storeId, clientRequestId]);
  return mapExpense(rows[0]);
}

export async function create(storeId, f, clientRequestId) {
  const { rows } = await db().query(
    `INSERT INTO expenses (store_id, purchase_id, kind, amount_cordobas, spent_on, note, client_request_id)
     VALUES ($1, $2, $3, $4, $5::date, $6, $7)
     RETURNING id`,
    // No date given = today in the store's time zone, not the server's (UTC):
    // an expense noted at 8 p.m. in Nicaragua belongs to that day's report.
    [storeId, f.purchaseId ?? null, f.kind, f.amountCordobas, f.spentOn || localDay(Date.now()), f.note || '', clientRequestId || null],
  );
  return findById(storeId, rows[0].id);
}

export async function remove(storeId, id) {
  const { rows } = await db().query('DELETE FROM expenses WHERE store_id = $1 AND id = $2 RETURNING id', [storeId, id]);
  return rows.length === 1;
}
