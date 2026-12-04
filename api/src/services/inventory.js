// All availability changes live here. Every transition is a single conditional
// update on the item document ("only if it is still in the expected state"),
// which MongoDB applies atomically. That is what prevents two customers from
// reserving the same garment, even if they tap "Apartar" at the same instant.
//
//   available --reserve--> reserved --confirm payment--> sold
//       |                     |
//       |                     +--release/cancel--> available
//       +--sell directly (DM, in person)--> sold --undo--> available

import { randomInt } from 'node:crypto';
import mongoose from 'mongoose';
import { Item } from '../models/Item.js';
import { Order } from '../models/Order.js';
import { HttpError } from '../middleware/errors.js';
import { itemTitle } from './text.js';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O/1/I/L

function randomCode(length = 6) {
  let code = '';
  for (let i = 0; i < length; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}

async function uniqueOrderCode() {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode();
    if (!(await Order.exists({ code }))) return code;
  }
  throw new Error('Could not generate a unique order code');
}

const visible = { archivedAt: null };

export async function reserveItem(ref, customer) {
  const orderId = new mongoose.Types.ObjectId();
  const code = await uniqueOrderCode();

  // Step 1: claim the item. Only one request can match status "available".
  const item = await Item.findOneAndUpdate(
    { ref, status: 'available', ...visible },
    { $set: { status: 'reserved', activeOrder: orderId } },
    { new: true },
  );

  if (!item) {
    const existing = await Item.findOne({ ref, ...visible }, { status: 1 });
    if (!existing) throw new HttpError(404, 'Esta prenda no existe.');
    throw new HttpError(
      409,
      existing.status === 'sold' ? 'Esta prenda ya fue vendida.' : 'Alguien acaba de apartar esta prenda.',
      { status: existing.status },
    );
  }

  // Step 2: record the order. If that fails, give the item back.
  try {
    const order = await Order.create({
      _id: orderId,
      code,
      item: item._id,
      itemRef: item.ref,
      itemTitle: itemTitle(item),
      priceCordobas: item.priceCordobas,
      ...customer,
    });
    return { order, item };
  } catch (error) {
    await Item.updateOne(
      { _id: item._id, activeOrder: orderId },
      { $set: { status: 'available', activeOrder: null } },
    );
    throw error;
  }
}

async function findPendingOrder(orderId) {
  if (!mongoose.isValidObjectId(orderId)) throw new HttpError(404, 'Pedido no encontrado.');
  const order = await Order.findById(orderId);
  if (!order) throw new HttpError(404, 'Pedido no encontrado.');
  if (order.status !== 'pending') {
    throw new HttpError(409, `Este pedido ya está ${order.status === 'confirmed' ? 'confirmado' : 'cancelado'}.`);
  }
  return order;
}

// Daniel verified the transfer or received the cash.
export async function confirmOrder(orderId) {
  const pending = await findPendingOrder(orderId);
  const order = await Order.findOneAndUpdate(
    { _id: pending._id, status: 'pending' },
    { $set: { status: 'confirmed', confirmedAt: new Date() } },
    { new: true },
  );
  if (!order) throw new HttpError(409, 'Este pedido cambió mientras lo confirmabas. Actualizá la lista.');

  const item = await Item.findOneAndUpdate(
    { _id: order.item, activeOrder: order._id },
    { $set: { status: 'sold', soldAt: new Date(), saleChannel: 'web', activeOrder: null } },
    { new: true },
  );
  return { order, item };
}

// Customer cancelled or never paid: the garment goes back to the catalog.
export async function cancelOrder(orderId) {
  const pending = await findPendingOrder(orderId);
  const order = await Order.findOneAndUpdate(
    { _id: pending._id, status: 'pending' },
    { $set: { status: 'cancelled', cancelledAt: new Date() } },
    { new: true },
  );
  if (!order) throw new HttpError(409, 'Este pedido cambió mientras lo liberabas. Actualizá la lista.');

  const item = await Item.findOneAndUpdate(
    { _id: order.item, activeOrder: order._id },
    { $set: { status: 'available', activeOrder: null } },
    { new: true },
  );
  return { order, item };
}

// Sale closed by Instagram DM, WhatsApp or in person.
export async function sellDirectly(itemId, channel) {
  const item = await Item.findOneAndUpdate(
    { _id: itemId, status: 'available', ...visible },
    { $set: { status: 'sold', soldAt: new Date(), saleChannel: channel } },
    { new: true },
  );
  if (item) return item;

  const existing = await Item.findOne({ _id: itemId, ...visible }, { status: 1 });
  if (!existing) throw new HttpError(404, 'Prenda no encontrada.');
  if (existing.status === 'reserved') {
    throw new HttpError(409, 'Esta prenda tiene un apartado pendiente. Confirmá o liberá el pedido primero.');
  }
  throw new HttpError(409, 'Esta prenda ya está vendida.');
}

// Undo a direct sale marked by mistake. Web sales are undone by design only
// through their order, so the order history stays consistent.
export async function markAvailableAgain(itemId) {
  const item = await Item.findOneAndUpdate(
    { _id: itemId, status: 'sold', saleChannel: { $ne: 'web' }, ...visible },
    { $set: { status: 'available' }, $unset: { soldAt: 1, saleChannel: 1 } },
    { new: true },
  );
  if (!item) throw new HttpError(409, 'Solo se puede reactivar una prenda vendida fuera de la web.');
  return item;
}
