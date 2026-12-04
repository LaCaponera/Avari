// Every owner action the app can queue while offline, and how to send it.
// The outbox stores { kind, payload }; this table turns it back into a call.
import { Directory, File, Paths } from 'expo-file-system';
import { api } from '../lib/api';

export const executors = {
  confirmOrder: ({ orderId }) => api.confirmOrder(orderId),
  cancelOrder: ({ orderId }) => api.cancelOrder(orderId),
  sell: ({ itemId, channel }) => api.sell(itemId, channel),
  markAvailable: ({ itemId }) => api.markAvailable(itemId),
  updatePrice: ({ itemId, priceCordobas }) => api.updateItem(itemId, { priceCordobas }),
  createItem: async ({ fields, photoPath, mimeType, clientRequestId }) => {
    const data = new FormData();
    data.append('photo', { uri: photoPath, name: 'prenda.jpg', type: mimeType || 'image/jpeg' });
    Object.entries(fields).forEach(([k, v]) => data.append(k, String(v)));
    data.append('clientRequestId', clientRequestId);
    data.append('publishInstagram', 'false'); // never auto-post hours later without Daniel watching
    const result = await api.createItem(data);
    deleteQueuedPhoto(photoPath);
    return result;
  },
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

function deleteQueuedPhoto(path) {
  try {
    const f = new File(path);
    if (f.exists) f.delete();
  } catch {
    // best effort
  }
}
