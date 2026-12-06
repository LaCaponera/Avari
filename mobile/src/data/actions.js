// Every owner action the app can queue while offline, and how to send it.
// The outbox stores { kind, payload }; this table turns it back into a call.
import { Directory, File, Paths } from 'expo-file-system';
import { api } from '../lib/api';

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
  // Older outbox entries (before the gallery) carry one photoPath.
  createItem: async ({ fields, photos, photoPath, mimeType, clientRequestId }) => {
    const list = photos?.length ? photos : [{ path: photoPath, mimeType, label: null }];
    // A photo the phone no longer has can never be sent: say so instead of retrying forever.
    const missing = list.filter((p) => !fileExists(p.path));
    if (missing.length) {
      throw Object.assign(new Error(`${missing.length === list.length ? 'Las fotos guardadas' : 'Una foto guardada'} de esta prenda ya no está en el teléfono. Volvé a cargarla.`), { status: 410 });
    }
    const [cover, ...extras] = list;
    const data = new FormData();
    data.append('photo', { uri: cover.path, name: 'prenda.jpg', type: cover.mimeType || 'image/jpeg' });
    extras.forEach((p, i) => data.append('photos', { uri: p.path, name: `prenda-${i + 2}.jpg`, type: p.mimeType || 'image/jpeg' }));
    if (extras.length) data.append('photoLabels', extras.map((p) => p.label || '').join(','));
    Object.entries(fields).forEach(([k, v]) => v !== null && v !== undefined && v !== '' && data.append(k, String(v)));
    data.append('clientRequestId', clientRequestId);
    data.append('publishInstagram', 'false'); // never auto-post hours later without the owner watching
    const result = await api.createItem(data);
    list.forEach((p) => deleteQueuedPhoto(p.path));
    return result;
  },
  updateCondition: ({ itemId, condition }) => api.updateItem(itemId, { condition: condition || '' }),
};

export function execute(action) {
  const run = executors[action.kind];
  if (!run) return Promise.reject(Object.assign(new Error('Acción desconocida'), { status: 400 }));
  return run(action.payload);
}

// A photo picked from the camera lives in a temporary cache folder that the
// OS may clear. A garment queued offline gets its photo copied to the app's
// documents folder until it is uploaded.
export async function keepPhotoForLater(uri, id) {
  const dir = new Directory(Paths.document, 'outbox');
  dir.create({ idempotent: true, intermediates: true });
  const target = new File(dir, `${id}.jpg`);
  await new File(uri).copy(target);
  return target.uri;
}

function fileExists(path) {
  try {
    return new File(path).exists;
  } catch {
    return true; // can't tell: let the upload try
  }
}

function deleteQueuedPhoto(path) {
  try {
    const f = new File(path);
    if (f.exists) f.delete();
  } catch {
    // best effort
  }
}
