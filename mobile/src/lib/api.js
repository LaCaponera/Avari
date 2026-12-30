import { isOnline } from '../data/network';
import { API_URL } from './config';

// status 0 = the request never got an answer. `reason` says which kind:
//   'offline'     the phone itself has no connection (NetInfo)
//   'unreachable' the phone is online but the Avari server does not answer at all
//                 (server off, wrong address in EXPO_PUBLIC_API_URL, firewall)
//   'slow'        the server answers, but this request ran out of time
//   'failed'      the server answers, but this request never got through
//                 (for uploads: usually the photo file on the phone)
export class ApiError extends Error {
  constructor(status, body, reason = null) {
    super(
      body?.error ||
        (status === 0
          ? {
              offline: 'El teléfono no tiene conexión.',
              slow: 'El servidor responde, pero este envío tardó demasiado.',
              failed: 'El servidor responde, pero este envío no llegó.',
            }[reason] || 'El servidor de Avari no responde.'
          : 'Ocurrió un error.'),
    );
    this.status = status;
    this.body = body;
    this.reason = status === 0 ? reason || 'unreachable' : null;
    this.detail = null; // the platform's own error text, for diagnosis
  }
}

// After a request fails: is the server up at all? (4 s, no auth, tiny.)
async function serverAnswers() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`${API_URL}/api/health`, { signal: controller.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export const isNetworkError = (err) => err instanceof ApiError && err.status === 0;

let authToken = null;
let onUnauthorized = () => {};

export function setAuthToken(token) {
  authToken = token;
}

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

// The only place in the app that talks HTTP. Screens never call it directly:
// they go through a ViewModel (src/viewmodels).
async function request(path, { method = 'GET', json, formData, timeoutMs = 30000, signal, as = 'json' } = {}) {
  if (!isOnline()) throw new ApiError(0, null, 'offline'); // fail fast instead of waiting for a timeout
  const headers = { Accept: 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  let body;
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (formData) {
    // fetch sets the multipart boundary itself; the web form builds its Blobs first (lib/form.web.js)
    body = typeof formData.build === 'function' ? await formData.build() : formData;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel); // the screen went away
  let res;
  try {
    res = await fetch(`${API_URL}/api${path}`, { method, headers, body, signal: controller.signal });
  } catch (err) {
    if (signal?.aborted) throw err;
    const timedOut = controller.signal.aborted;
    let reason = 'offline';
    if (isOnline()) reason = (await serverAnswers()) ? (timedOut ? 'slow' : 'failed') : 'unreachable';
    const error = new ApiError(0, null, reason);
    error.detail = timedOut ? `sin respuesta en ${Math.round(timeoutMs / 1000)} s` : String(err?.message || err);
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }

  if (as === 'blob' && res.ok) return res.blob(); // a file (photo), not JSON
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.status === 401 && authToken) onUnauthorized();
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const api = {
  // client: 'mobile' → the API returns the token in the body (the website gets an HttpOnly cookie instead).
  login: (email, password) => request('/auth/login', { method: 'POST', json: { email, password, client: 'mobile' } }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  refresh: () => request('/auth/refresh', { method: 'POST' }),
  changePassword: (currentPassword, newPassword) => request('/auth/password', { method: 'POST', json: { currentPassword, newPassword } }),
  summary: (signal) => request('/admin/summary', { signal }),
  // The owner's lists for the garment form ("Mis listas").
  lists: (signal) => request('/admin/lists', { signal }),
  addListOption: (list, label) => request(`/admin/lists/${list}`, { method: 'POST', json: { label } }),
  updateListOption: (list, id, change) => request(`/admin/lists/${list}/${encodeURIComponent(id)}`, { method: 'PATCH', json: change }),
  items: (status, signal) => request(`/admin/items${status ? `?status=${encodeURIComponent(status)}` : ''}`, { signal }),
  item: (id, signal) => request(`/admin/items/${encodeURIComponent(id)}`, { signal }),
  // Upload + Instagram can take a while on a slow connection.
  createItem: (formData) => request('/admin/items', { method: 'POST', formData, timeoutMs: 120000 }),
  updateItem: (id, fields) => request(`/admin/items/${id}`, { method: 'PATCH', json: fields }),
  deleteItem: (id) => request(`/admin/items/${id}`, { method: 'DELETE' }),
  // Gallery (up to 6 photos; the first is the cover).
  addPhoto: (id, formData) => request(`/admin/items/${id}/photos`, { method: 'POST', formData, timeoutMs: 90000 }),
  // One photo as the 1080×1350 JPEG (a Blob), for sharing the carousel.
  photoFile: (id, photoId) => request(`/admin/items/${id}/photos/${encodeURIComponent(photoId)}/file`, { as: 'blob', timeoutMs: 60000 }),
  removePhoto: (id, photoId) => request(`/admin/items/${id}/photos/${encodeURIComponent(photoId)}`, { method: 'DELETE' }),
  setCover: (id, photoId) => request(`/admin/items/${id}/photos/${encodeURIComponent(photoId)}/cover`, { method: 'POST' }),
  sell: (id, channel, finalPriceCordobas) => request(`/admin/items/${id}/sell`, { method: 'POST', json: { channel, finalPriceCordobas } }),
  markAvailable: (id) => request(`/admin/items/${id}/available`, { method: 'POST' }),
  publishInstagram: (id) => request(`/admin/items/${id}/instagram`, { method: 'POST', timeoutMs: 90000 }),
  markSharedManually: (id) => request(`/admin/items/${id}/instagram/manual`, { method: 'POST' }),
  orders: (status, signal) => request(`/admin/orders${status ? `?status=${encodeURIComponent(status)}` : ''}`, { signal }),
  confirmOrder: (id, finalPriceCordobas) => request(`/admin/orders/${id}/confirm`, { method: 'POST', json: { finalPriceCordobas } }),
  cancelOrder: (id) => request(`/admin/orders/${id}/cancel`, { method: 'POST' }),

  // Money (owner only): cost, bale and final price of a garment; offers.
  itemFinance: (id, fields) => request(`/admin/items/${id}/finance`, { method: 'PATCH', json: fields }),
  setOffer: (id, offer) => request(`/admin/items/${id}/offer`, { method: 'PUT', json: offer }),
  clearOffer: (id) => request(`/admin/items/${id}/offer`, { method: 'DELETE' }),
  purchases: (signal) => request('/admin/purchases', { signal }),
  purchase: (id, signal) => request(`/admin/purchases/${encodeURIComponent(id)}`, { signal }),
  createPurchase: (fields) => request('/admin/purchases', { method: 'POST', json: fields }),
  updatePurchase: (id, fields) => request(`/admin/purchases/${id}`, { method: 'PATCH', json: fields }),
  deletePurchase: (id) => request(`/admin/purchases/${id}`, { method: 'DELETE' }),
  expenses: (range, signal) => request(`/admin/expenses?from=${range.from}&to=${range.to}`, { signal }),
  createExpense: (fields) => request('/admin/expenses', { method: 'POST', json: fields }),
  deleteExpense: (id) => request(`/admin/expenses/${id}`, { method: 'DELETE' }),
  finance: (range, signal) => request(`/admin/finance?from=${range.from}&to=${range.to}`, { signal }),
  traffic: (range, signal) => request(`/admin/traffic?from=${range.from}&to=${range.to}`, { signal }),
  // Sales outside Avari (or a past period summed up) and the store's capital.
  outsideSales: (range, signal) => request(`/admin/outside-sales?from=${range.from}&to=${range.to}`, { signal }),
  createOutsideSale: (fields) => request('/admin/outside-sales', { method: 'POST', json: fields }),
  deleteOutsideSale: (id) => request(`/admin/outside-sales/${id}`, { method: 'DELETE' }),
  capital: (signal) => request('/admin/capital', { signal }),
  capitalMove: (fields) => request('/admin/capital/moves', { method: 'POST', json: fields }),
  undoCapitalMove: (id) => request(`/admin/capital/moves/${id}`, { method: 'DELETE' }),
};
