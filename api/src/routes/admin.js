// Owner endpoints (phone app and web admin). Every route below requires login
// and works only on rows of the user's own store: each query receives
// req.user.storeId and filters by it in SQL. Contract: docs/openapi.json.
import { Router } from 'express';
import multer from 'multer';
import { config, instagramConfigured } from '../config.js';
import { HttpError } from '../middleware/errors.js';
import { cookieOptions, issueToken, requireOwner, requireSameOrigin, SESSION_COOKIE, verifyCredentials } from '../middleware/auth.js';
import * as Users from '../repos/users.js';
import { ownsExpense, ownsItem, ownsOrder, ownsPurchase } from '../middleware/ownership.js';
import { limits } from '../middleware/security.js';
import * as Expenses from '../repos/expenses.js';
import * as Items from '../repos/items.js';
import * as Lists from '../repos/lists.js';
import * as Money from '../repos/money.js';
import { loadCapital } from '../services/capital.js';
import * as Orders from '../repos/orders.js';
import * as Purchases from '../repos/purchases.js';
import { listCategories } from '../repos/reference.js';
import { defaultPeriod, loadFinance } from '../services/finance.js';
import { loadTraffic } from '../services/traffic.js';
import { cancelOrder, confirmOrder, markAvailableAgain, releaseExpired, sellDirectly } from '../services/inventory.js';
import { markSharedManually, publishToInstagram } from '../services/instagram.js';
import { activeDriver, discardPhoto, readVariant, savePhoto } from '../services/photos.js';
import { adminExpense, adminItem, adminOrder, adminPurchase, CONDITION_LABELS, originOf } from '../services/presenters.js';
import {
  ITEM_STATUS,
  ORDER_STATUS,
  parseClientRequestId,
  parseDay,
  parseCapitalMove,
  parseExpenseFields,
  parseOutsideSaleFields,
  parseFinalPrice,
  parseItemFields,
  parseItemFinance,
  parseId,
  parseOffer,
  parsePhotoLabels,
  parsePeriod,
  parsePurchaseFields,
  parseSaleChannel,
} from './validate.js';

export const authRouter = Router();
export const adminRouter = Router();

// --- Session ----------------------------------------------------------------

// Web: the token goes only into an HttpOnly cookie. Phone app (client=mobile):
// the token is returned in the body so the app can keep it in the Keychain.
authRouter.post('/login', limits.loginByIp, limits.loginByEmail, async (req, res) => {
  const { email, password, client } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') throw new HttpError(400, 'Escribí tu correo y tu contraseña.');
  const user = await verifyCredentials(email, password);
  if (!user) throw new HttpError(401, 'Correo o contraseña incorrectos.');
  const token = issueToken(user);
  const body = { user: { email: user.email, role: user.role } };
  if (client === 'mobile') return res.json({ ...body, token });
  res.cookie(SESSION_COOKIE, token, cookieOptions(req));
  res.json(body);
});

authRouter.post('/logout', (req, res) => {
  res.clearCookie(SESSION_COOKIE, { ...cookieOptions(req), maxAge: undefined });
  res.status(204).end();
});

// A fresh session for the same owner: the app calls it when it opens, so an
// owner who keeps using it is never sent back to the login screen.
function sendSession(req, res, user) {
  const token = issueToken(user);
  const body = { user: { email: user.email, role: user.role } };
  if (req.authVia === 'bearer') return res.json({ ...body, token });
  res.cookie(SESSION_COOKIE, token, cookieOptions(req));
  res.json(body);
}

authRouter.post('/refresh', requireOwner, requireSameOrigin, async (req, res) => {
  sendSession(req, res, await Users.findById(req.user.id));
});

// Change password: the current one is required (a phone left unlocked is not
// enough). Every other session ends; this one gets a new token.
export const PASSWORD_MIN = 8;
authRouter.post('/password', limits.loginByIp, requireOwner, requireSameOrigin, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') throw new HttpError(400, 'Escribí tu contraseña actual y la nueva.');
  if (newPassword.length < PASSWORD_MIN) throw new HttpError(400, `La contraseña nueva necesita al menos ${PASSWORD_MIN} caracteres.`, { fields: ['newPassword'] });
  // bcrypt uses only the first 72 bytes: longer would silently be cut.
  if (Buffer.byteLength(newPassword) > 72) throw new HttpError(400, 'La contraseña nueva es demasiado larga (máximo 72 caracteres).', { fields: ['newPassword'] });
  if (newPassword === currentPassword) throw new HttpError(400, 'La contraseña nueva tiene que ser distinta de la actual.', { fields: ['newPassword'] });
  const user = await verifyCredentials(req.user.email, currentPassword);
  // 400, not 401: a typo here must not end the session in the app.
  if (!user) throw new HttpError(400, 'La contraseña actual no es correcta.', { fields: ['currentPassword'] });
  const updated = await Users.setPassword(user.id, newPassword);
  sendSession(req, res, updated);
});

authRouter.get('/me', requireOwner, (req, res) => {
  res.json({ user: { email: req.user.email, role: req.user.role } });
});

// Every owner route: a valid session, from our own site (CSRF), and then
// row-level ownership for anything addressed by id.
adminRouter.use(requireOwner, requireSameOrigin);
adminRouter.use('/items/:id', ownsItem);
adminRouter.use('/orders/:id', ownsOrder);
adminRouter.use('/purchases/:id', ownsPurchase);
adminRouter.use('/expenses/:id', ownsExpense);

// A garment may only point to a bale of the same store. The composite foreign
// key enforces it in the database; this gives a clear message first.
async function assertOwnPurchase(storeId, purchaseId) {
  if (purchaseId === null || purchaseId === undefined) return;
  if (!(await Purchases.findById(storeId, purchaseId))) throw new HttpError(400, 'Esa paca no existe.', { fields: ['purchaseId'] });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 + Items.MAX_EXTRA_PHOTOS, fields: 30 },
  fileFilter: (req, file, cb) => cb(null, /^image\/(jpeg|png|heic|heif|webp)$/.test(file.mimetype)),
});

// --- Overview -------------------------------------------------------------

adminRouter.get('/summary', async (req, res) => {
  const storeId = req.user.storeId;
  await releaseExpired();
  const [counts, pendingOrders, lists] = await Promise.all([Items.countByStatus(storeId), Orders.countPending(storeId), Lists.all(storeId)]);
  const byStatus = Object.fromEntries(ITEM_STATUS.map((s) => [s, 0]));
  counts.forEach((c) => (byStatus[c.status] = c.n));
  res.json({
    items: byStatus,
    pendingOrders,
    instagramConfigured: instagramConfigured(),
    photoStorage: activeDriver(),
    categories: listCategories(),
    conditions: Object.entries(CONDITION_LABELS).map(([key, label]) => ({ key, label })),
    maxPhotos: Items.MAX_EXTRA_PHOTOS + 1,
    // The owner's lists for the garment form, without the hidden options
    // (the app caches this, so the form works offline too).
    lists,
  });
});

// --- The owner's lists (categories, garments, brands, colors) ---------------

function parseList(req) {
  const list = req.params.list;
  if (!Lists.LISTS.includes(list)) throw new HttpError(404, 'Esa lista no existe.');
  return list;
}

function parseLabel(list, value, { required = true } = {}) {
  if (value === undefined && !required) return undefined;
  const label = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  if (!label) throw new HttpError(400, 'Escribí el nombre.', { fields: ['label'] });
  if (label.length > Lists.maxLength(list)) throw new HttpError(400, `Máximo ${Lists.maxLength(list)} letras.`, { fields: ['label'] });
  return label;
}

function listError(error) {
  if (error.code === 'LIST_CONFLICT') return new HttpError(409, error.message);
  if (error.code === '23505') return new HttpError(409, 'Ya hay otra opción con ese nombre.');
  return error;
}

adminRouter.get('/lists', async (req, res) => {
  res.json({ lists: await Lists.all(req.user.storeId, { includeArchived: true }) });
});

adminRouter.post('/lists/:list', async (req, res) => {
  const list = parseList(req);
  const label = parseLabel(list, req.body?.label);
  let id;
  try {
    id = await Lists.add(req.user.storeId, list, label);
  } catch (error) {
    throw listError(error);
  }
  res.status(201).json({ id, lists: await Lists.all(req.user.storeId, { includeArchived: true }) });
});

adminRouter.patch('/lists/:list/:optionId', async (req, res) => {
  const list = parseList(req);
  const body = req.body || {};
  const change = {};
  if (body.label !== undefined) change.label = parseLabel(list, body.label);
  for (const flag of ['isDefault', 'archived']) {
    if (body[flag] === undefined) continue;
    if (typeof body[flag] !== 'boolean') throw new HttpError(400, `${flag} tiene que ser true o false.`, { fields: [flag] });
    change[flag] = body[flag];
  }
  if (body.move !== undefined) {
    if (!['up', 'down'].includes(body.move)) throw new HttpError(400, 'move: up o down.', { fields: ['move'] });
    change.move = body.move;
  }
  const id = String(req.params.optionId).slice(0, 40);
  if (list !== 'category' && !/^[1-9][0-9]{0,9}$/.test(id)) throw new HttpError(404, 'Esa opción no existe.');
  let found;
  try {
    found = await Lists.update(req.user.storeId, list, id, change);
  } catch (error) {
    throw listError(error);
  }
  if (!found) throw new HttpError(404, 'Esa opción no existe.');
  res.json({ lists: await Lists.all(req.user.storeId, { includeArchived: true }) });
});

// --- Items ----------------------------------------------------------------

adminRouter.get('/items', async (req, res) => {
  const status = ITEM_STATUS.includes(req.query.status) ? req.query.status : null;
  const items = await Items.listForOwner(req.user.storeId, status);
  const origin = originOf(req);
  res.json({ items: items.map((i) => adminItem(i, origin)) });
});

adminRouter.get('/items/:id', async (req, res) => {
  res.json({ item: adminItem(req.item, originOf(req)) });
});

// "Publicar": one photo + the data typed once. Creates the product page and,
// if requested and configured, the Instagram post.
const itemUpload = upload.fields([
  { name: 'photo', maxCount: 1 },
  { name: 'photos', maxCount: Items.MAX_EXTRA_PHOTOS },
]);

// Processes several photos, two at a time (fast, and still light on the
// server's memory); if one fails, the ones already stored are removed.
async function saveAll(files) {
  const saved = new Array(files.length);
  let next = 0;
  let failure = null;
  async function worker() {
    while (!failure && next < files.length) {
      const i = next++;
      try {
        saved[i] = await savePhoto(files[i].buffer);
      } catch (error) {
        failure ||= error;
      }
    }
  }
  await Promise.all([worker(), worker()]);
  if (failure) {
    await Promise.all(saved.filter(Boolean).map(discardPhoto));
    throw failure;
  }
  return saved;
}

adminRouter.post('/items', itemUpload, async (req, res) => {
  const storeId = req.user.storeId;
  const body = req.body || {};
  const clientRequestId = typeof body.clientRequestId === 'string' && body.clientRequestId ? body.clientRequestId.slice(0, 64) : null;

  if (clientRequestId) {
    const existing = await Items.findByClientRequestId(storeId, clientRequestId);
    if (existing) return res.status(200).json({ item: adminItem(existing, originOf(req)), duplicate: true });
  }

  const fields = parseItemFields(body);
  const costing = parseItemFinance({ costCordobas: body.costCordobas || undefined, purchaseId: body.purchaseId || undefined });
  await assertOwnPurchase(storeId, costing.purchaseId);
  const cover = req.files?.photo?.[0];
  if (!cover) throw new HttpError(400, 'Falta la foto de la prenda.', { fields: ['photo'] });
  const extraFiles = req.files?.photos || [];
  const labels = parsePhotoLabels(body.photoLabels);

  const [photo, ...extraPhotos] = await saveAll([cover, ...extraFiles]);
  const extras = extraPhotos.map((p, i) => ({ photo: p, label: labels[i] ?? null }));
  let item;
  try {
    item = await Items.create(storeId, fields, photo, clientRequestId, config.store.refPrefix, costing, extras);
  } catch (error) {
    await Promise.all([photo, ...extraPhotos].map(discardPhoto)); // no garment, no files left behind
    // Two identical retries raced each other: return the winner.
    if (error.code === '23505' && clientRequestId) {
      const existing = await Items.findByClientRequestId(storeId, clientRequestId);
      if (existing) return res.status(200).json({ item: adminItem(existing, originOf(req)), duplicate: true });
    }
    throw error;
  }

  // A new brand typed once is in the list from now on (best effort: the
  // garment is already saved).
  await Lists.remember(storeId, fields).catch(() => {});

  if (String(body.publishInstagram) === 'true' && instagramConfigured()) {
    item = await publishToInstagram(storeId, item.id, originOf(req));
  }
  res.status(201).json({ item: adminItem(item, originOf(req)) });
});

adminRouter.patch('/items/:id', async (req, res) => {
  const fields = parseItemFields(req.body || {}, { partial: true });
  const offer = req.item.offer;
  if (fields.priceCordobas !== undefined && offer && fields.priceCordobas <= offer.priceCordobas) {
    throw new HttpError(400, `El precio tiene que ser mayor que la oferta (C$${offer.priceCordobas}). Quitá o cambiá la oferta primero.`, {
      fields: ['priceCordobas'],
    });
  }
  const item = await Items.update(req.user.storeId, req.item.id, fields);
  await Lists.remember(req.user.storeId, fields).catch(() => {});
  res.json({ item: adminItem(item, originOf(req)) });
});

// --- Gallery: add, remove, make cover -------------------------------------------

adminRouter.post('/items/:id/photos', upload.single('photo'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Falta la foto.', { fields: ['photo'] });
  if (req.item.extraPhotos.length >= Items.MAX_EXTRA_PHOTOS) {
    throw new HttpError(409, `Cada prenda puede tener hasta ${Items.MAX_EXTRA_PHOTOS + 1} fotos.`);
  }
  const [label] = parsePhotoLabels(req.body?.label);
  const photo = await savePhoto(req.file.buffer);
  try {
    const item = await Items.addPhoto(req.user.storeId, req.item, photo, label);
    res.status(201).json({ item: adminItem(item, originOf(req)) });
  } catch (error) {
    await discardPhoto(photo);
    if (error.code === 'GALLERY_FULL') throw new HttpError(409, `Cada prenda puede tener hasta ${Items.MAX_EXTRA_PHOTOS + 1} fotos.`);
    throw error;
  }
});

function galleryError(error) {
  if (error.code === 'LAST_PHOTO') return new HttpError(409, 'Es la única foto de la prenda: subí otra antes de quitarla.');
  if (error.code === 'NO_SUCH_PHOTO') return new HttpError(404, 'Foto no encontrada.');
  return error;
}

adminRouter.delete('/items/:id/photos/:photoId', async (req, res) => {
  try {
    const { item, removed } = await Items.removePhoto(req.user.storeId, req.item, parseId(req.params.photoId));
    await discardPhoto(removed);
    res.json({ item: adminItem(item, originOf(req)) });
  } catch (error) {
    throw galleryError(error);
  }
});

// One photo as a 1080×1350 JPEG, from our own origin: the owner app (web)
// hands all of them to the iPhone share sheet to post the whole carousel.
adminRouter.get('/items/:id/photos/:photoId/file', async (req, res) => {
  const photoId = parseId(req.params.photoId);
  const photo = [req.item.photo, ...(req.item.extraPhotos || [])].find((p) => p && String(p.id) === String(photoId));
  const bytes = photo ? await readVariant(photo, 'instagram') : null;
  if (!bytes) throw new HttpError(404, 'Foto no encontrada.');
  res.set('Content-Type', 'image/jpeg');
  res.set('Cache-Control', 'private, max-age=3600');
  res.set('Content-Disposition', `inline; filename="${req.item.ref}-${photoId}.jpg"`);
  res.send(bytes);
});

adminRouter.post('/items/:id/photos/:photoId/cover', async (req, res) => {
  try {
    const item = await Items.setCover(req.user.storeId, req.item, parseId(req.params.photoId));
    res.json({ item: adminItem(item, originOf(req)) });
  } catch (error) {
    throw galleryError(error);
  }
});

// Cost, bale and final price: owner-only numbers for the finance panel.
adminRouter.patch('/items/:id/finance', async (req, res) => {
  const f = parseItemFinance(req.body || {});
  await assertOwnPurchase(req.user.storeId, f.purchaseId);
  if (f.soldPriceCordobas !== undefined && req.item.status !== 'sold') {
    throw new HttpError(409, 'El precio final se registra cuando la prenda está vendida.', { fields: ['soldPriceCordobas'] });
  }
  let item = await Items.setCosting(req.user.storeId, req.item.id, f);
  if (f.soldPriceCordobas !== undefined) item = await Items.setSoldPrice(req.user.storeId, req.item.id, f.soldPriceCordobas);
  res.json({ item: adminItem(item, originOf(req)) });
});

// Offers: a lower price, optionally until a day. Ends by itself.
adminRouter.put('/items/:id/offer', async (req, res) => {
  if (req.item.status === 'sold') throw new HttpError(409, 'Esta prenda ya se vendió.');
  const { priceCordobas, endsAt } = parseOffer(req.body || {}, req.item.priceCordobas);
  const item = await Items.setOffer(req.user.storeId, req.item.id, priceCordobas, endsAt);
  res.json({ item: adminItem(item, originOf(req)) });
});

adminRouter.delete('/items/:id/offer', async (req, res) => {
  const item = await Items.clearOffer(req.user.storeId, req.item.id);
  res.json({ item: adminItem(item, originOf(req)) });
});

// Soft delete: hides the garment everywhere but keeps history.
adminRouter.delete('/items/:id', async (req, res) => {
  const { item } = req;
  if (item.status === 'reserved') {
    throw new HttpError(409, 'Esta prenda tiene un apartado pendiente. Liberalo antes de eliminarla.');
  }
  if (!(await Items.archive(req.user.storeId, item.id))) throw new HttpError(409, 'La prenda cambió. Actualizá la lista.');
  res.status(204).end();
});

adminRouter.post('/items/:id/sell', async (req, res) => {
  const { item } = req;
  const sold = await sellDirectly(req.user.storeId, item.id, parseSaleChannel(req.body?.channel), parseFinalPrice(req.body));
  res.json({ item: adminItem(sold, originOf(req)) });
});

adminRouter.post('/items/:id/available', async (req, res) => {
  const { item } = req;
  const again = await markAvailableAgain(req.user.storeId, item.id);
  res.json({ item: adminItem(again, originOf(req)) });
});

// Publish or retry. Safe to call repeatedly (see services/instagram.js).
adminRouter.post('/items/:id/instagram', async (req, res) => {
  const { item } = req;
  const published = await publishToInstagram(req.user.storeId, item.id, originOf(req));
  res.json({ item: adminItem(published, originOf(req)) });
});

adminRouter.post('/items/:id/instagram/manual', async (req, res) => {
  const { item } = req;
  const shared = await markSharedManually(req.user.storeId, item.id);
  res.json({ item: adminItem(shared, originOf(req)) });
});

// --- Orders ---------------------------------------------------------------

adminRouter.get('/orders', async (req, res) => {
  await releaseExpired();
  const status = ORDER_STATUS.includes(req.query.status) ? req.query.status : null;
  const orders = await Orders.listForOwner(req.user.storeId, status);
  const origin = originOf(req);
  res.json({ orders: orders.map((o) => adminOrder(o, origin)) });
});

adminRouter.post('/orders/:id/confirm', async (req, res) => {
  const order = await confirmOrder(req.user.storeId, req.order.id, parseFinalPrice(req.body));
  res.json({ order: adminOrder(order, originOf(req)) });
});

adminRouter.post('/orders/:id/cancel', async (req, res) => {
  const order = await cancelOrder(req.user.storeId, req.order.id);
  res.json({ order: adminOrder(order, originOf(req)) });
});

// --- Bales (pacas) ---------------------------------------------------------

adminRouter.get('/purchases', async (req, res) => {
  const report = await loadFinance(req.user.storeId, defaultPeriod());
  const stats = new Map(report.bales.map((b) => [b.id, b]));
  const purchases = await Purchases.list(req.user.storeId);
  res.json({ purchases: purchases.map((p) => ({ ...adminPurchase(p), stats: baleStats(stats.get(p.id)) })) });
});

adminRouter.post('/purchases', async (req, res) => {
  const storeId = req.user.storeId;
  const clientRequestId = parseClientRequestId(req.body);
  if (clientRequestId) {
    const existing = await Purchases.findByClientRequestId(storeId, clientRequestId);
    if (existing) return res.status(200).json({ purchase: adminPurchase(existing), duplicate: true });
  }
  const purchase = await Purchases.create(storeId, parsePurchaseFields(req.body || {}), clientRequestId);
  res.status(201).json({ purchase: adminPurchase(purchase) });
});

adminRouter.get('/purchases/:id', async (req, res) => {
  const storeId = req.user.storeId;
  const report = await loadFinance(storeId, defaultPeriod());
  const items = await Items.listByPurchase(storeId, req.purchase.id);
  const expenses = (await Expenses.list(storeId)).filter((e) => e.purchase?.id === req.purchase.id);
  res.json({
    purchase: { ...adminPurchase(req.purchase), stats: baleStats(report.bales.find((b) => b.id === req.purchase.id)) },
    items: items.map((i) => adminItem(i, originOf(req))),
    expenses: expenses.map(adminExpense),
  });
});

adminRouter.patch('/purchases/:id', async (req, res) => {
  const purchase = await Purchases.update(req.user.storeId, req.purchase.id, parsePurchaseFields(req.body || {}, { partial: true }));
  res.json({ purchase: adminPurchase(purchase) });
});

adminRouter.delete('/purchases/:id', async (req, res) => {
  if (!(await Purchases.remove(req.user.storeId, req.purchase.id))) {
    throw new HttpError(409, 'Esta paca tiene prendas o gastos. Quitalos primero para borrarla.');
  }
  res.status(204).end();
});

// The bale's results without repeating the purchase fields already in the answer.
const BALE_STAT_KEYS = ['pieceCount', 'expensesCordobas', 'totalCostCordobas', 'itemCount', 'soldCount', 'leftCount', 'unregisteredCount', 'revenueCordobas', 'profitCordobas', 'recoveredPct', 'leftValueCordobas', 'projectedProfitCordobas'];
function baleStats(b) {
  return b ? Object.fromEntries(BALE_STAT_KEYS.map((k) => [k, b[k]])) : null;
}

// --- Expenses --------------------------------------------------------------

adminRouter.get('/expenses', async (req, res) => {
  // Optional filter; without it, every expense (newest first, max 1000).
  const range = { from: parseDay(req.query.from, { field: 'from' }), to: parseDay(req.query.to, { field: 'to' }) };
  const expenses = await Expenses.list(req.user.storeId, range);
  res.json({ expenses: expenses.map(adminExpense) });
});

adminRouter.post('/expenses', async (req, res) => {
  const storeId = req.user.storeId;
  const clientRequestId = parseClientRequestId(req.body);
  if (clientRequestId) {
    const existing = await Expenses.findByClientRequestId(storeId, clientRequestId);
    if (existing) return res.status(200).json({ expense: adminExpense(existing), duplicate: true });
  }
  const fields = parseExpenseFields(req.body || {}, Expenses.EXPENSE_KINDS);
  await assertOwnPurchase(storeId, fields.purchaseId);
  const expense = await Expenses.create(storeId, fields, clientRequestId);
  res.status(201).json({ expense: adminExpense(expense) });
});

adminRouter.delete('/expenses/:id', async (req, res) => {
  await Expenses.remove(req.user.storeId, req.expense.id);
  res.status(204).end();
});

// --- Sales outside the website and the app ----------------------------------

adminRouter.get('/outside-sales', async (req, res) => {
  const range = { from: parseDay(req.query.from, { field: 'from' }), to: parseDay(req.query.to, { field: 'to' }) };
  res.json({ sales: await Money.listSales(req.user.storeId, range) });
});

adminRouter.post('/outside-sales', async (req, res) => {
  const storeId = req.user.storeId;
  const clientRequestId = parseClientRequestId(req.body);
  if (clientRequestId) {
    const existing = await Money.findSaleByClientRequestId(storeId, clientRequestId);
    if (existing) return res.status(200).json({ sale: existing, duplicate: true });
  }
  const sale = await Money.createSale(storeId, parseOutsideSaleFields(req.body || {}), clientRequestId);
  res.status(201).json({ sale });
});

adminRouter.delete('/outside-sales/:id', async (req, res) => {
  if (!(await Money.removeSale(req.user.storeId, parseId(req.params.id)))) throw new HttpError(404, 'Esa venta no existe.');
  res.status(204).end();
});

// --- Capital: the store's money, and how it moves ---------------------------

adminRouter.get('/capital', async (req, res) => {
  res.json(await loadCapital(req.user.storeId));
});

adminRouter.post('/capital/moves', async (req, res) => {
  const storeId = req.user.storeId;
  const clientRequestId = parseClientRequestId(req.body);
  if (clientRequestId && (await Money.findMoveByClientRequestId(storeId, clientRequestId))) {
    return res.status(200).json({ ...(await loadCapital(storeId)), duplicate: true });
  }
  const f = parseCapitalMove(req.body || {});
  const now = await loadCapital(storeId);
  if (f.kind !== 'start' && !now.started) throw new HttpError(409, 'Primero decí con cuánto dinero arrancás.');
  if (f.kind === 'unsave' && f.amountCordobas > now.savedCordobas) throw new HttpError(400, `En el ahorro hay C$${now.savedCordobas}.`, { fields: ['amountCordobas'] });
  if (f.kind === 'count') {
    // He counted the cash: record only the difference with what we calculated.
    const diff = f.amountCordobas - now.availableCordobas;
    if (diff === 0) return res.status(200).json({ ...now, unchanged: true });
    f.kind = 'adjust';
    f.amountCordobas = diff;
    f.movedOn = null; // counted now: today
  }
  await Money.createMove(storeId, f, clientRequestId);
  res.status(201).json(await loadCapital(storeId));
});

adminRouter.delete('/capital/moves/:id', async (req, res) => {
  if (!(await Money.removeMove(req.user.storeId, parseId(req.params.id)))) throw new HttpError(404, 'Ese movimiento no existe.');
  res.json(await loadCapital(req.user.storeId));
});

// --- Finance report ----------------------------------------------------------

adminRouter.get('/finance', async (req, res) => {
  const period = parsePeriod(req.query, defaultPeriod());
  res.json(await loadFinance(req.user.storeId, period));
});

// Website traffic for the same period: visits, WhatsApp taps, reservations.
adminRouter.get('/traffic', async (req, res) => {
  const period = parsePeriod(req.query, defaultPeriod());
  res.json(await loadTraffic(req.user.storeId, period));
});
