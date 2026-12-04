import { API_URL } from './config';

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || (status === 0 ? 'No hay conexión con el servidor de Avari.' : 'Ocurrió un error.'));
    this.status = status;
    this.body = body;
  }
}

let authToken = null;
let onUnauthorized = () => {};

export function setAuthToken(token) {
  authToken = token;
}

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

async function request(path, { method = 'GET', json, formData, timeoutMs = 30000 } = {}) {
  const headers = { Accept: 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  let body;
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (formData) {
    body = formData; // fetch sets the multipart boundary itself
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(`${API_URL}/api${path}`, { method, headers, body, signal: controller.signal });
  } catch {
    throw new ApiError(0, null);
  } finally {
    clearTimeout(timer);
  }

  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.status === 401 && authToken) onUnauthorized();
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const api = {
  login: (password) => request('/auth/login', { method: 'POST', json: { password } }),
  summary: () => request('/admin/summary'),
  items: (status) => request(`/admin/items${status ? `?status=${status}` : ''}`),
  item: (id) => request(`/admin/items/${id}`),
  // Upload + Instagram can take a while on a slow connection.
  createItem: (formData) => request('/admin/items', { method: 'POST', formData, timeoutMs: 120000 }),
  updateItem: (id, fields) => request(`/admin/items/${id}`, { method: 'PATCH', json: fields }),
  deleteItem: (id) => request(`/admin/items/${id}`, { method: 'DELETE' }),
  sell: (id, channel) => request(`/admin/items/${id}/sell`, { method: 'POST', json: { channel } }),
  markAvailable: (id) => request(`/admin/items/${id}/available`, { method: 'POST' }),
  publishInstagram: (id) => request(`/admin/items/${id}/instagram`, { method: 'POST', timeoutMs: 90000 }),
  markSharedManually: (id) => request(`/admin/items/${id}/instagram/manual`, { method: 'POST' }),
  orders: (status) => request(`/admin/orders${status ? `?status=${status}` : ''}`),
  confirmOrder: (id) => request(`/admin/orders/${id}/confirm`, { method: 'POST' }),
  cancelOrder: (id) => request(`/admin/orders/${id}/cancel`, { method: 'POST' }),
};
