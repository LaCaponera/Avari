// Row-level authorization (BOLA / IDOR prevention) as middleware.
//
// Mounted on a path prefix, so it runs for EVERY route under it, including
// routes added later:
//
//   adminRouter.use('/items/:id', ownsItem);    // GET, PATCH, DELETE, /sell, /available, /instagram…
//   adminRouter.use('/orders/:id', ownsOrder);  // /confirm, /cancel
//   adminRouter.use('/purchases/:id', ownsPurchase);
//   adminRouter.use('/expenses/:id', ownsExpense);
//
// It loads the row with   WHERE store_id = req.user.storeId AND id = $id
// and answers 404 when the row belongs to another store, exactly as if it did
// not exist (a 403 would confirm to an attacker that the id is real).
// Handlers then use req.item / req.order instead of trusting req.params.
//
// The repositories ALSO filter by store_id (defense in depth): if someone
// forgets this middleware on a new route, the query still cannot cross stores.
import * as Expenses from '../repos/expenses.js';
import * as Items from '../repos/items.js';
import * as Orders from '../repos/orders.js';
import * as Purchases from '../repos/purchases.js';
import { parseId } from '../routes/validate.js';
import { HttpError } from './errors.js';

export async function ownsItem(req, res, next) {
  const item = await Items.findById(req.user.storeId, parseId(req.params.id));
  if (!item) throw new HttpError(404, 'Prenda no encontrada.');
  req.item = item;
  next();
}

export async function ownsOrder(req, res, next) {
  const order = await Orders.findById(req.user.storeId, parseId(req.params.id));
  if (!order) throw new HttpError(404, 'Pedido no encontrado.');
  req.order = order;
  next();
}

export async function ownsPurchase(req, res, next) {
  const purchase = await Purchases.findById(req.user.storeId, parseId(req.params.id));
  if (!purchase) throw new HttpError(404, 'Paca no encontrada.');
  req.purchase = purchase;
  next();
}

export async function ownsExpense(req, res, next) {
  const expense = await Expenses.findById(req.user.storeId, parseId(req.params.id));
  if (!expense) throw new HttpError(404, 'Gasto no encontrado.');
  req.expense = expense;
  next();
}
