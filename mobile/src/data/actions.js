// Every owner action the app can queue while offline, and how to send it.
// The outbox stores { kind, payload }; this table turns it back into a call.
import { api } from '../lib/api';
import { photoPart } from '../lib/photoPart';
import { createForm } from '../lib/form';
import { deleteQueuedPhoto, photoExists } from './photoFiles';

export const executors = {
  confirmOrder: ({ orderId, finalPriceCordobas }) => api.confirmOrder(orderId, finalPriceCordobas),
  cancelOrder: ({ orderId }) => api.cancelOrder(orderId),
  sell: ({ itemId, channel, finalPriceCordobas }) => api.sell(itemId, channel, finalPriceCordobas),
  markAvailable: ({ itemId }) => api.markAvailable(itemId),
  updatePrice: ({ itemId, priceCordobas }) => api.updateItem(itemId, { priceCordobas }),
  // Money. PUT/DELETE/PATCH are idempotent; creations carry a clientRequestId,
  // so replaying any of these after a lost answer never duplicates anything.
  itemFinance: ({ itemId, fields }) => api.itemFinance(itemId, fields),
  setOffer: ({ itemId, offer }) => api.setOffer(itemId, offer),
  clearOffer: ({ itemId }) => api.clearOffer(itemId),
  createPurchase: ({ fields }) => api.createPurchase(fields),
  updatePurchase: ({ purchaseId, fields }) => api.updatePurchase(purchaseId, fields),
  createExpense: ({ fields }) => api.createExpense(fields),
  deleteExpense: ({ expenseId }) => api.deleteExpense(expenseId),
  createOutsideSale: ({ fields }) => api.createOutsideSale(fields),
  capitalMove: ({ fields }) => api.capitalMove(fields),
  undoCapitalMove: ({ moveId }) => api.undoCapitalMove(moveId),
  deleteOutsideSale: ({ saleId }) => api.deleteOutsideSale(saleId),
  // Older outbox entries (before the gallery) carry one photoPath.
  createItem: async ({ fields, photos, photoPath, mimeType, clientRequestId, instagramUntil }) => {
    const list = photos?.length ? photos : [{ path: photoPath, mimeType, label: null }];
    // A photo the phone no longer has can never be sent: say so instead of retrying forever.
    const present = await Promise.all(list.map((p) => photoExists(p.path)));
    const missing = list.filter((_, i) => !present[i]);
    if (missing.length) {
      throw Object.assign(new Error(`${missing.length === list.length ? 'Las fotos guardadas' : 'Una foto guardada'} de esta prenda ya no está en el teléfono. Volvé a cargarla.`), { status: 410 });
    }
    const [cover, ...extras] = list;
    const data = createForm();
    data.append('photo', photoPart(cover.path, 'prenda.jpg', cover.mimeType));
    extras.forEach((p, i) => data.append('photos', photoPart(p.path, `prenda-${i + 2}.jpg`, p.mimeType)));
    if (extras.length) data.append('photoLabels', extras.map((p) => p.label || '').join(','));
    Object.entries(fields).forEach(([k, v]) => v !== null && v !== undefined && v !== '' && data.append(k, String(v)));
    data.append('clientRequestId', clientRequestId);
    // Instagram only if it goes out within minutes of tapping Publicar: never
    // auto-post hours later without the owner watching.
    data.append('publishInstagram', String(Boolean(instagramUntil && Date.now() < instagramUntil)));
    const result = await api.createItem(data);
    await Promise.all(list.map((p) => deleteQueuedPhoto(p.path)));
    return result;
  },
  updateCondition: ({ itemId, condition }) => api.updateItem(itemId, { condition: condition || '' }),
};

export function execute(action) {
  const run = executors[action.kind];
  if (!run) return Promise.reject(Object.assign(new Error('Acción desconocida'), { status: 400 }));
  return run(action.payload);
}

// Queued photos: see photoFiles.js (phone) and photoFiles.web.js (browser).
export { keepPhotoForLater } from './photoFiles';
