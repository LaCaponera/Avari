// Owner endpoints (phone app and web admin). Every route below requires login
// and works only on rows of the user's own store: each query receives
// req.user.storeId and filters by it in SQL. Contract: docs/openapi.json.
import { Router } from 'express';
import multer from 'multer';
import { config, instagramConfigured } from '../config.js';
import { HttpError } from '../middleware/errors.js';
import { cookieOptions, issueToken, requireOwner, requireSameOrigin, SESSION_COOKIE, verifyCredentials } from '../middleware/auth.js';
import { limits } from '../middleware/security.js';
import * as Items from '../repos/items.js';
import * as Orders from '../repos/orders.js';
import { listCategories } from '../repos/reference.js';
import { cancelOrder, confirmOrder, markAvailableAgain, releaseExpired, sellDirectly } from '../services/inventory.js';
import { markSharedManually, publishToInstagram } from '../services/instagram.js';
import { activeDriver, savePhoto } from '../services/photos.js';
import { adminItem, adminOrder, originOf } from '../services/presenters.js';
import { ITEM_STATUS, ORDER_STATUS, parseId, parseItemFields, parseSaleChannel } from './validate.js';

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

authRouter.get('/me', requireOwner, (req, res) => {
  res.json({ user: { email: req.user.email, role: req.user.role } });
});

adminRouter.use(requireOwner, requireSameOrigin);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1, fields: 20 },
  fileFilter: (req, file, cb) => cb(null, /^image\/(jpeg|png|heic|heif|webp)$/.test(file.mimetype)),
});

async function ownItem(req) {
  const item = await Items.findById(req.user.storeId, parseId(req.params.id));
  if (!item) throw new HttpError(404, 'Prenda no encontrada.');
  return item;
}

// --- Overview -------------------------------------------------------------

adminRouter.get('/summary', async (req, res) => {
  const storeId = req.user.storeId;
  await releaseExpired();
  const [counts, pendingOrders] = await Promise.all([Items.countByStatus(storeId), Orders.countPending(storeId)]);
  const byStatus = Object.fromEntries(ITEM_STATUS.map((s) => [s, 0]));
  counts.forEach((c) => (byStatus[c.status] = c.n));
  res.json({
    items: byStatus,
    pendingOrders,
    instagramConfigured: instagramConfigured(),
    photoStorage: activeDriver(),
    categories: listCategories(),
  });
});

// --- Items ----------------------------------------------------------------

adminRouter.get('/items', async (req, res) => {
  const status = ITEM_STATUS.includes(req.query.status) ? req.query.status : null;
  const items = await Items.listForOwner(req.user.storeId, status);
  const origin = originOf(req);
  res.json({ items: items.map((i) => adminItem(i, origin)) });
});

adminRouter.get('/items/:id', async (req, res) => {
  res.json({ item: adminItem(await ownItem(req), originOf(req)) });
});

// "Publicar": one photo + the data typed once. Creates the product page and,
// if requested and configured, the Instagram post.
adminRouter.post('/items', upload.single('photo'), async (req, res) => {
  const storeId = req.user.storeId;
  const body = req.body || {};
  const clientRequestId = typeof body.clientRequestId === 'string' && body.clientRequestId ? body.clientRequestId.slice(0, 64) : null;

  if (clientRequestId) {
    const existing = await Items.findByClientRequestId(storeId, clientRequestId);
    if (existing) return res.status(200).json({ item: adminItem(existing, originOf(req)), duplicate: true });
  }

  const fields = parseItemFields(body);
  if (!req.file) throw new HttpError(400, 'Falta la foto de la prenda.', { fields: ['photo'] });

  const photo = await savePhoto(req.file.buffer, req.file.mimetype);
  let item;
  try {
    item = await Items.create(storeId, fields, photo, clientRequestId, config.store.refPrefix);
  } catch (error) {
    // Two identical retries raced each other: return the winner.
    if (error.code === '23505' && clientRequestId) {
      const existing = await Items.findByClientRequestId(storeId, clientRequestId);
      if (existing) return res.status(200).json({ item: adminItem(existing, originOf(req)), duplicate: true });
    }
    throw error;
  }

  if (String(body.publishInstagram) === 'true' && instagramConfigured()) {
    item = await publishToInstagram(storeId, item.id, originOf(req));
  }
  res.status(201).json({ item: adminItem(item, originOf(req)) });
});

adminRouter.patch('/items/:id', async (req, res) => {
  const current = await ownItem(req);
  const item = await Items.update(req.user.storeId, current.id, parseItemFields(req.body || {}, { partial: true }));
  res.json({ item: adminItem(item, originOf(req)) });
});

// Soft delete: hides the garment everywhere but keeps history.
adminRouter.delete('/items/:id', async (req, res) => {
  const item = await ownItem(req);
  if (item.status === 'reserved') {
    throw new HttpError(409, 'Esta prenda tiene un apartado pendiente. Liberalo antes de eliminarla.');
  }
  if (!(await Items.archive(req.user.storeId, item.id))) throw new HttpError(409, 'La prenda cambió. Actualizá la lista.');
  res.status(204).end();
});

adminRouter.post('/items/:id/sell', async (req, res) => {
  const item = await ownItem(req);
  const sold = await sellDirectly(req.user.storeId, item.id, parseSaleChannel(req.body?.channel));
  res.json({ item: adminItem(sold, originOf(req)) });
});

adminRouter.post('/items/:id/available', async (req, res) => {
  const item = await ownItem(req);
  const again = await markAvailableAgain(req.user.storeId, item.id);
  res.json({ item: adminItem(again, originOf(req)) });
});

// Publish or retry. Safe to call repeatedly (see services/instagram.js).
adminRouter.post('/items/:id/instagram', async (req, res) => {
  const item = await ownItem(req);
  const published = await publishToInstagram(req.user.storeId, item.id, originOf(req));
  res.json({ item: adminItem(published, originOf(req)) });
});

adminRouter.post('/items/:id/instagram/manual', async (req, res) => {
  const item = await ownItem(req);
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
  const order = await confirmOrder(req.user.storeId, parseId(req.params.id));
  res.json({ order: adminOrder(order, originOf(req)) });
});

adminRouter.post('/orders/:id/cancel', async (req, res) => {
  const order = await cancelOrder(req.user.storeId, parseId(req.params.id));
  res.json({ order: adminOrder(order, originOf(req)) });
});
