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
