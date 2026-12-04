// Endpoints used by the customer web catalog. No login required.
import { Router } from 'express';
import { config } from '../config.js';
import { HttpError } from '../middleware/errors.js';
import { Item } from '../models/Item.js';
import { Order } from '../models/Order.js';
import { reserveItem } from '../services/inventory.js';
import { customerOrder, originOf, publicItem } from '../services/presenters.js';
import { whatsappLink } from '../services/text.js';
import { parseOrderFields } from './validate.js';

export const publicRouter = Router();

publicRouter.get('/config', (req, res) => {
  res.json({
    storeName: config.store.name,
    instagramHandle: config.store.instagramHandle,
    whatsappUrl: whatsappLink('Hola, Avari. Tengo una consulta.'),
    categories: config.categories,
  });
});

// Catalog: available and reserved garments. Sold ones disappear from the list
// but their page still works (old Instagram posts may link to them).
publicRouter.get('/items', async (req, res) => {
  const filter = { archivedAt: null, status: { $in: ['available', 'reserved'] } };
  if (req.query.category) filter.category = String(req.query.category);
  const items = await Item.find(filter).sort({ status: 1, createdAt: -1 }).limit(200);
  const origin = originOf(req);
  res.json({ items: items.map((i) => publicItem(i, origin)) });
});

// Recently sold pieces, newest first: the home page shows them greyed out as
// proof that pieces go fast. Only what a public item page already shows.
publicRouter.get('/items/sold', async (req, res) => {
  const limit = Math.min(24, Math.max(1, Number.parseInt(req.query.limit, 10) || 8));
  const items = await Item.find({ archivedAt: null, status: 'sold' }).sort({ soldAt: -1, updatedAt: -1 }).limit(limit);
  const origin = originOf(req);
  res.json({ items: items.map((i) => publicItem(i, origin)) });
});

publicRouter.get('/items/:ref', async (req, res) => {
  const item = await Item.findOne({ ref: req.params.ref.toUpperCase(), archivedAt: null });
  if (!item) throw new HttpError(404, 'No encontramos esta prenda.');
  res.json({ item: publicItem(item, originOf(req)) });
});

// "Apartar". The order is saved here, before the customer opens WhatsApp, so
// the reservation exists even if they never send the message.
publicRouter.post('/orders', async (req, res) => {
  const { itemRef, customer } = parseOrderFields(req.body || {});
  const { order, item } = await reserveItem(itemRef, customer);
  res.status(201).json({ order: customerOrder(order, item, originOf(req)) });
});

publicRouter.get('/orders/:code', async (req, res) => {
  const order = await Order.findOne({ code: req.params.code.toUpperCase() }).populate('item');
  if (!order) throw new HttpError(404, 'No encontramos ese pedido.');
  res.json({ order: customerOrder(order, order.item, originOf(req)) });
});
