// Endpoints for Daniel's mobile app. Every route below requires login.
import { Router } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { config, instagramConfigured } from '../config.js';
import { HttpError } from '../middleware/errors.js';
import { checkPassword, issueToken, loginRateLimit, requireOwner } from '../middleware/auth.js';
import { nextSequence } from '../models/Counter.js';
import { Item, ITEM_STATUS } from '../models/Item.js';
import { Order, ORDER_STATUS } from '../models/Order.js';
import { cancelOrder, confirmOrder, markAvailableAgain, sellDirectly } from '../services/inventory.js';
import { markSharedManually, publishToInstagram } from '../services/instagram.js';
import { activeDriver, savePhoto } from '../services/photos.js';
import { adminItem, adminOrder, originOf } from '../services/presenters.js';
import { parseItemFields, parseSaleChannel } from './validate.js';

export const authRouter = Router();
export const adminRouter = Router();

authRouter.post('/login', loginRateLimit, (req, res) => {
  if (!checkPassword(req.body?.password)) throw new HttpError(401, 'Contraseña incorrecta.');
  res.json({ token: issueToken() });
});

adminRouter.use(requireOwner);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /^image\//.test(file.mimetype)),
});

async function loadItem(id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Prenda no encontrada.');
  const item = await Item.findOne({ _id: id, archivedAt: null });
  if (!item) throw new HttpError(404, 'Prenda no encontrada.');
  return item;
}

// --- Overview -------------------------------------------------------------

adminRouter.get('/summary', async (req, res) => {
  const [counts, pendingOrders] = await Promise.all([
    Item.aggregate([{ $match: { archivedAt: null } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Order.countDocuments({ status: 'pending' }),
  ]);
  const byStatus = Object.fromEntries(ITEM_STATUS.map((s) => [s, 0]));
  counts.forEach((c) => (byStatus[c._id] = c.n));
  res.json({
    items: byStatus,
    pendingOrders,
    instagramConfigured: instagramConfigured(),
    photoStorage: activeDriver(),
    categories: config.categories,
  });
});

// --- Items ----------------------------------------------------------------

adminRouter.get('/items', async (req, res) => {
  const filter = { archivedAt: null };
  if (ITEM_STATUS.includes(req.query.status)) filter.status = req.query.status;
  const items = await Item.find(filter).sort({ createdAt: -1 }).limit(500);
  const origin = originOf(req);
  res.json({ items: items.map((i) => adminItem(i, origin)) });
});

adminRouter.get('/items/:id', async (req, res) => {
  res.json({ item: adminItem(await loadItem(req.params.id), originOf(req)) });
});

// "Publicar": one photo + the data typed once. Creates the product page and,
// if requested and configured, the Instagram post.
adminRouter.post('/items', upload.single('photo'), async (req, res) => {
  const body = req.body || {};
  const clientRequestId = typeof body.clientRequestId === 'string' ? body.clientRequestId.slice(0, 64) : undefined;

  if (clientRequestId) {
    const existing = await Item.findOne({ clientRequestId });
    if (existing) return res.status(200).json({ item: adminItem(existing, originOf(req)), duplicate: true });
  }

  const fields = parseItemFields(body);
  if (!req.file) throw new HttpError(400, 'Falta la foto de la prenda.', { fields: ['photo'] });

  const photo = await savePhoto(req.file.buffer, req.file.mimetype);
  const seq = await nextSequence('item');
  const ref = `${config.store.refPrefix}-${String(seq).padStart(3, '0')}`;

  let item;
  try {
    item = await Item.create({ ...fields, ref, photo, clientRequestId });
  } catch (error) {
    // Two identical retries raced each other: return the winner.
    if (error.code === 11000 && clientRequestId) {
      const existing = await Item.findOne({ clientRequestId });
      if (existing) return res.status(200).json({ item: adminItem(existing, originOf(req)), duplicate: true });
    }
    throw error;
  }

  if (String(body.publishInstagram) === 'true' && instagramConfigured()) {
    item = await publishToInstagram(item._id, originOf(req));
  }
  res.status(201).json({ item: adminItem(item, originOf(req)) });
});

adminRouter.patch('/items/:id', async (req, res) => {
  const item = await loadItem(req.params.id);
  Object.assign(item, parseItemFields(req.body || {}, { partial: true }));
  await item.save();
  res.json({ item: adminItem(item, originOf(req)) });
});

// Soft delete: hides the garment everywhere but keeps history.
adminRouter.delete('/items/:id', async (req, res) => {
  const item = await loadItem(req.params.id);
  if (item.status === 'reserved') {
    throw new HttpError(409, 'Esta prenda tiene un apartado pendiente. Liberalo antes de eliminarla.');
  }
  item.archivedAt = new Date();
  await item.save();
  res.status(204).end();
});

adminRouter.post('/items/:id/sell', async (req, res) => {
  await loadItem(req.params.id);
  const item = await sellDirectly(req.params.id, parseSaleChannel(req.body?.channel));
  res.json({ item: adminItem(item, originOf(req)) });
});

adminRouter.post('/items/:id/available', async (req, res) => {
  await loadItem(req.params.id);
  const item = await markAvailableAgain(req.params.id);
  res.json({ item: adminItem(item, originOf(req)) });
});

// Publish or retry. Safe to call repeatedly (see services/instagram.js).
adminRouter.post('/items/:id/instagram', async (req, res) => {
  await loadItem(req.params.id);
  const item = await publishToInstagram(req.params.id, originOf(req));
  res.json({ item: adminItem(item, originOf(req)) });
});

adminRouter.post('/items/:id/instagram/manual', async (req, res) => {
  await loadItem(req.params.id);
  const item = await markSharedManually(req.params.id);
  res.json({ item: adminItem(item, originOf(req)) });
});

// --- Orders ---------------------------------------------------------------

adminRouter.get('/orders', async (req, res) => {
  const filter = {};
  if (ORDER_STATUS.includes(req.query.status)) filter.status = req.query.status;
  const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(200).populate('item');
  const origin = originOf(req);
  res.json({ orders: orders.map((o) => adminOrder(o, origin)) });
});

adminRouter.post('/orders/:id/confirm', async (req, res) => {
  const { order } = await confirmOrder(req.params.id);
  await order.populate('item');
  res.json({ order: adminOrder(order, originOf(req)) });
});

adminRouter.post('/orders/:id/cancel', async (req, res) => {
  const { order } = await cancelOrder(req.params.id);
  await order.populate('item');
  res.json({ order: adminOrder(order, originOf(req)) });
});
