// Endpoints used by the customer website. No login required. Contract:
// docs/openapi.json (tests check that every route here is in the contract).
import { Router } from 'express';
import { config } from '../config.js';
import { limits } from '../middleware/security.js';
import * as Items from '../repos/items.js';
import * as Orders from '../repos/orders.js';
import { listCategories, publicStoreId } from '../repos/reference.js';
import { reserveItem } from '../services/inventory.js';
import * as SiteStats from '../repos/siteStats.js';
import { localDay } from '../services/finance.js';
import { isBot } from '../services/traffic.js';
import { customerOrder, originOf, publicItem } from '../services/presenters.js';
import { whatsappLink } from '../services/text.js';
import { HttpError } from '../middleware/errors.js';
import { parseOrderCode, parseOrderFields, parseRef } from './validate.js';

export const publicRouter = Router();

publicRouter.get('/config', (req, res) => {
  res.json({
    storeName: config.store.name,
    instagramHandle: config.store.instagramHandle,
    whatsappUrl: whatsappLink('Hola, Avari. Tengo una consulta.'),
    categories: listCategories(),
  });
});

// Catalog: available and reserved garments. Sold ones leave the list but
// their page still works (old Instagram posts may link to them).
publicRouter.get('/items', async (req, res) => {
  const category = typeof req.query.category === 'string' && req.query.category ? req.query.category : null;
  const offersOnly = req.query.offers === '1' || req.query.offers === 'true';
  const items = await Items.listForCatalog(publicStoreId(), category, { offersOnly });
  const origin = originOf(req);
  res.json({ items: items.map((i) => publicItem(i, origin)) });
});

// Recently sold pieces, newest first (shown greyed out on the home page).
publicRouter.get('/items/sold', async (req, res) => {
  const limit = Math.min(24, Math.max(1, Number.parseInt(req.query.limit, 10) || 8));
  const items = await Items.listRecentlySold(publicStoreId(), limit);
  const origin = originOf(req);
  res.json({ items: items.map((i) => publicItem(i, origin)) });
});

publicRouter.get('/items/:ref', async (req, res) => {
  const item = await Items.findByRef(publicStoreId(), parseRef(req.params.ref));
  if (!item) throw new HttpError(404, 'No encontramos esta prenda.');
  res.json({ item: publicItem(item, originOf(req)) });
});

// Website counters (no cookies, nothing about the visitor is stored): the site
// sends {kind, ref} with navigator.sendBeacon. Always 204, also for bots and
// bad input, so it never shows an error to a customer.
const EVENT_KINDS = new Set(['visit', 'view', 'whatsapp', 'instagram']);
const EVENT_REF = /^[A-Z]{1,5}-\d{1,6}$/;
publicRouter.post('/events', limits.events, async (req, res) => {
  const { kind, ref } = req.body || {};
  if (EVENT_KINDS.has(kind) && !isBot(req.get('user-agent'))) {
    const cleanRef = typeof ref === 'string' && EVENT_REF.test(ref.toUpperCase()) ? ref.toUpperCase() : '';
    await SiteStats.count(publicStoreId(), localDay(Date.now()), kind, cleanRef);
  }
  res.status(204).end();
});

// "Apartar". The order is saved here, before the customer opens WhatsApp, so
// the reservation exists even if they never send the message.
publicRouter.post('/orders', limits.reserve, async (req, res) => {
  const { itemRef, customer } = parseOrderFields(req.body || {});
  const { order } = await reserveItem(publicStoreId(), itemRef, customer);
  res.status(201).json({ order: customerOrder(order, originOf(req)) });
});

// The order code is the customer's proof of the reservation: 10 random
// characters, rate limited. The answer never includes the phone number.
publicRouter.get('/orders/:code', limits.orderLookup, async (req, res) => {
  const order = await Orders.findByCode(parseOrderCode(req.params.code));
  if (!order || order.storeId !== publicStoreId()) throw new HttpError(404, 'No encontramos ese pedido.');
  res.json({ order: customerOrder(order, originOf(req)) });
});
