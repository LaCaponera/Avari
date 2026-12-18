// Thin client for the Avari API. VITE_API_URL is only needed if the website is
// hosted on a different domain than the API.
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || 'No se pudo conectar con Avari. Revisá tu conexión.')
    this.status = status
    this.body = body
  }
}

async function request(path, options = {}) {
  let res
  try {
    res = await fetch(`${BASE}/api${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    })
  } catch {
    throw new ApiError(0, null)
  }
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, body)
  return body
}

export const api = {
  config: () => request('/config'),
  items: (category) => request(`/items${category ? `?category=${encodeURIComponent(category)}` : ''}`),
  sold: (limit = 8) => request(`/items/sold?limit=${limit}`),
  item: (ref) => request(`/items/${encodeURIComponent(ref)}`),
  reserve: (data) => request('/orders', { method: 'POST', body: JSON.stringify(data) }),
  order: (code) => request(`/orders/${encodeURIComponent(code)}`),
}

// Owner panel. Same origin: the browser sends the HttpOnly session cookie by
// itself; this code never sees the token.
const json = (method, body) => ({ method, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' })
export const admin = {
  me: () => request('/auth/me', { credentials: 'same-origin' }),
  login: (email, password) => request('/auth/login', json('POST', { email, password, client: 'web' })),
  logout: () => request('/auth/logout', json('POST')),
  // Renews the 30-day session cookie each time the panel opens.
  refresh: () => request('/auth/refresh', json('POST')),
  orders: (status) => request(`/admin/orders?status=${encodeURIComponent(status)}`, { credentials: 'same-origin' }),
  orderAction: (id, action, finalPriceCordobas) =>
    request(`/admin/orders/${encodeURIComponent(id)}/${action === 'confirm' ? 'confirm' : 'cancel'}`, json('POST', finalPriceCordobas ? { finalPriceCordobas } : undefined)),
  items: (status) => request(`/admin/items?status=${encodeURIComponent(status)}`, { credentials: 'same-origin' }),
  sell: (id, channel, finalPriceCordobas) => request(`/admin/items/${encodeURIComponent(id)}/sell`, json('POST', { channel, finalPriceCordobas })),
  available: (id) => request(`/admin/items/${encodeURIComponent(id)}/available`, json('POST')),
}
