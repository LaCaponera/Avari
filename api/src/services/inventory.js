// All availability changes live here. Each transition runs in one database
// transaction and every UPDATE is conditional ("only if it is still in the
// expected state"). PostgreSQL locks the row, so when two customers tap
// "Apartar" at the same instant, the second UPDATE finds the garment already
// reserved and gets 409. A partial unique index (one pending order per item)
// backs this up at the schema level.
//
//   available --reserve--> reserved --confirm payment--> sold
//       |                     |
//       |                     +--release / 24 h expiry--> available
//       +--sell directly (DM, in person)--> sold --undo--> available

import { randomInt } from 'node:crypto';
import { db, PG } from '../db/index.js';
import { HttpError } from '../middleware/errors.js';
import * as Items from '../repos/items.js';
import { EFFECTIVE_PRICE } from '../repos/items.js';
import * as Orders from '../repos/orders.js';

export const HOLD_HOURS = 24;
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O/1/I/L
export const CODE_LENGTH = 10; // 31^10 ≈ 8·10^14 codes: not guessable

function randomCode(length = CODE_LENGTH) {
  let code = '';
  for (let i = 0; i < length; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}

// Reservations not paid within 24 hours go back to the catalog. Runs before
// every reservation, on the owner's order list and on a timer.
export async function releaseExpired() {
  return db().tx(async (q) => {
    const { rows } = await q(
      `UPDATE orders SET status = 'cancelled', cancelled_at = now(), cancel_reason = 'expired'
        WHERE status = 'pending' AND expires_at < now()
        RETURNING item_id`,
    );
    for (const { item_id: itemId } of rows) {
      await q(`UPDATE items SET status = 'available', updated_at = now() WHERE id = $1 AND status = 'reserved'`, [itemId]);
    }
    return rows.length;
  });
}

export async function reserveItem(storeId, ref, customer) {
  await releaseExpired();
  const code = randomCode();
  let orderId;
  try {
    orderId = await db().tx(async (q) => {
      // Step 1: claim the garment. Only one transaction can match "available".
      const { rows: claimed } = await q(
        // The order keeps the price at this moment: the offer price if an
        // offer is active, so a later change never alters what was agreed.
        `UPDATE items i SET status = 'reserved', updated_at = now()
          WHERE i.store_id = $1 AND i.ref = $2 AND i.status = 'available' AND i.archived_at IS NULL
          RETURNING i.id, ${EFFECTIVE_PRICE} AS price_cordobas`,
        [storeId, ref],
      );
      if (!claimed[0]) {
        const { rows } = await q('SELECT status FROM items WHERE store_id = $1 AND ref = $2 AND archived_at IS NULL', [storeId, ref]);
        if (!rows[0]) throw new HttpError(404, 'Esta prenda no existe.');
        throw new HttpError(409, rows[0].status === 'sold' ? 'Esta prenda ya fue vendida.' : 'Alguien acaba de apartar esta prenda.', {
          status: rows[0].status,
        });
      }
      // Step 2: the customer (one row per phone number in this store).
      const { rows: cust } = await q(
        `INSERT INTO customers (store_id, phone, name) VALUES ($1, $2, $3)
         ON CONFLICT (store_id, phone) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [storeId, customer.customerPhone, customer.customerName],
      );
      // Step 3: the order. If anything fails, the whole transaction rolls back
      // and the garment is available again.
      const { rows: order } = await q(
        `INSERT INTO orders (store_id, code, item_id, customer_id, payment_method, customer_note, price_cordobas, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, now() + make_interval(hours => $8))
         RETURNING id`,
        [
          storeId,
          code,
          claimed[0].id,
          cust[0].id,
          customer.paymentMethod,
          customer.customerNote || '',
          claimed[0].price_cordobas,
          HOLD_HOURS,
        ],
      );
      return order[0].id;
    });
  } catch (error) {
    // Belt and braces: the partial unique index refused a second pending order.
    if (error.code === PG.UNIQUE) throw new HttpError(409, 'Alguien acaba de apartar esta prenda.');
    throw error;
  }
  const order = await Orders.findById(storeId, orderId);
  const item = await Items.findById(storeId, order.itemId);
  return { order, item };
}

async function transitionOrder(storeId, orderId, sql, itemSql, verb, itemParams = (row) => [row.item_id]) {
  const result = await db().tx(async (q) => {
    const { rows } = await q(sql, [orderId, storeId]);
    if (!rows[0]) {
      const { rows: found } = await q('SELECT status FROM orders WHERE id = $1 AND store_id = $2', [orderId, storeId]);
      if (!found[0]) throw new HttpError(404, 'Pedido no encontrado.');
      throw new HttpError(409, `Este pedido ya está ${found[0].status === 'confirmed' ? 'confirmado' : 'cancelado'}.`);
    }
    await q(itemSql, itemParams(rows[0]));
    return rows[0].id;
  });
  if (!result) throw new HttpError(409, `Este pedido cambió mientras lo ${verb}. Actualizá la lista.`);
  return Orders.findById(storeId, result);
}

// The owner verified the transfer or received the cash. finalPrice is what
// the customer actually paid (haggling); by default the price agreed in the order.
export function confirmOrder(storeId, orderId, finalPrice = null) {
  return transitionOrder(
    storeId,
    orderId,
    `UPDATE orders SET status = 'confirmed', confirmed_at = now()
      WHERE id = $1 AND store_id = $2 AND status = 'pending' RETURNING id, item_id, price_cordobas`,
    `UPDATE items SET status = 'sold', sold_at = now(), sale_channel = 'web', sold_price_cordobas = $2, updated_at = now()
      WHERE id = $1 AND status = 'reserved'`,
    'confirmabas',
    (row) => [row.item_id, finalPrice ?? row.price_cordobas],
  );
}

// Customer cancelled or never paid: the garment goes back to the catalog.
export function cancelOrder(storeId, orderId) {
  return transitionOrder(
    storeId,
    orderId,
    `UPDATE orders SET status = 'cancelled', cancelled_at = now(), cancel_reason = 'owner'
      WHERE id = $1 AND store_id = $2 AND status = 'pending' RETURNING id, item_id`,
    `UPDATE items SET status = 'available', updated_at = now() WHERE id = $1 AND status = 'reserved'`,
    'liberabas',
  );
}

// Sale closed by Instagram DM, WhatsApp or in person.
// finalPrice: what the customer paid; by default the current price (with offer).
export async function sellDirectly(storeId, itemId, channel, finalPrice = null) {
  const { rows } = await db().query(
    `UPDATE items i SET status = 'sold', sold_at = now(), sale_channel = $3,
            sold_price_cordobas = COALESCE($4::integer, ${EFFECTIVE_PRICE}), updated_at = now()
      WHERE i.store_id = $1 AND i.id = $2 AND i.status = 'available' AND i.archived_at IS NULL
      RETURNING i.id`,
    [storeId, itemId, channel, finalPrice],
  );
  if (rows[0]) return Items.findById(storeId, itemId);
  const existing = await Items.findById(storeId, itemId);
  if (!existing) throw new HttpError(404, 'Prenda no encontrada.');
  if (existing.status === 'reserved') {
    throw new HttpError(409, 'Esta prenda tiene un apartado pendiente. Confirmá o liberá el pedido primero.');
  }
  throw new HttpError(409, 'Esta prenda ya está vendida.');
}

// Undo a direct sale marked by mistake. Web sales are undone only through
// their order, so the order history stays consistent.
export async function markAvailableAgain(storeId, itemId) {
  const { rows } = await db().query(
    `UPDATE items SET status = 'available', sold_at = NULL, sale_channel = NULL, sold_price_cordobas = NULL, updated_at = now()
      WHERE store_id = $1 AND id = $2 AND status = 'sold' AND sale_channel <> 'web' AND archived_at IS NULL
      RETURNING id`,
    [storeId, itemId],
  );
  if (!rows[0]) throw new HttpError(409, 'Solo se puede reactivar una prenda vendida fuera de la web.');
  return Items.findById(storeId, itemId);
}
