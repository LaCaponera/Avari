import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { admin } from '../api.js'
import { useTitle } from '../useTitle.js'

// Owner panel on the web. The session lives in an HttpOnly cookie set by the
// API (JavaScript cannot read it): this page only asks /api/auth/me whether
// it is logged in. Every action is scoped by the API to the owner's store.

const ORDER_TABS = [
  { key: 'pending', label: 'Pendientes' },
  { key: 'confirmed', label: 'Pagados' },
  { key: 'cancelled', label: 'Liberados' },
]
const ITEM_TABS = [
  { key: 'available', label: 'Disponibles' },
  { key: 'reserved', label: 'Apartadas' },
  { key: 'sold', label: 'Vendidas' },
]
const CHANNELS = [
  { key: 'instagram', label: 'Instagram' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'in_person', label: 'En persona' },
  { key: 'other', label: 'Otro' },
]
// Asks how much the customer actually paid (haggling), with the price filled in.
// null = cancelled.
function askFinalPrice(label, price) {
  const answer = window.prompt(`¿Cuánto pagó el cliente por ${label}? (C$)`, String(price))
  if (answer === null) return null
  const n = Number(String(answer).replace(/[^\d]/g, ''))
  return n > 0 ? n : price
}

const when = (d) => (d ? new Date(d).toLocaleString('es-NI', { dateStyle: 'medium', timeStyle: 'short' }) : '')

function Login({ onDone }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const { user } = await admin.login(email, password)
      onDone(user)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="page wrap narrow admin-login">
      <h1 className="page-title">Panel de Avari</h1>
      <p className="hint">Solo para el dueño de la tienda.</p>
      <form onSubmit={submit} className="form" noValidate>
        <label>
          Correo
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
        </label>
        <label>
          Contraseña
          <span className="pw-field">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              required
            />
            <button
              type="button"
              className="pw-eye"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              aria-pressed={showPassword}
            >
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
                {showPassword && <path d="M4 4l16 16" />}
              </svg>
            </button>
          </span>
        </label>
        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
        <button type="submit" className="btn btn-block" disabled={busy}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </div>
  )
}

function Orders({ onChange }) {
  const [tab, setTab] = useState('pending')
  const [orders, setOrders] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(null)
  const load = useCallback(async () => {
    try {
      setOrders((await admin.orders(tab)).orders)
      setError(null)
    } catch (err) {
      setError(err.message)
    }
  }, [tab])
  useEffect(() => {
    load()
  }, [load])

  async function act(order, action) {
    let finalPrice
    if (action === 'confirm') {
      finalPrice = askFinalPrice(order.itemRef, order.priceCordobas)
      if (finalPrice === null) return
    } else if (!window.confirm(`¿Liberás ${order.itemRef}? Vuelve al catálogo.`)) return
    setBusy(order.id)
    try {
      await admin.orderAction(order.id, action, finalPrice)
      await load()
      onChange()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="admin-block" aria-labelledby="orders-title">
      <div className="admin-block-head">
        <h2 id="orders-title" className="admin-h">
          Pedidos
        </h2>
        <nav className="admin-tabs" aria-label="Estado del pedido">
          {ORDER_TABS.map((t) => (
            <button key={t.key} type="button" className="chip" aria-pressed={tab === t.key} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </nav>
      </div>
      {error && <div className="alert">{error}</div>}
      {orders && orders.length === 0 && <p className="hint">No hay pedidos aquí.</p>}
      <ul className="admin-list">
        {orders?.map((o) => (
          <li key={o.id} className="admin-row">
            <div className="admin-thumb">{o.photo?.card && <img src={o.photo.card} alt="" loading="lazy" />}</div>
            <div className="admin-main">
              <p className="admin-title">
                <strong>{o.itemRef}</strong> · {o.itemTitle} · <span className="tnum">{o.priceLabel}</span>
              </p>
              <p className="admin-meta">
                {o.customerName} ·{' '}
                <a href={o.customerWhatsappUrl} target="_blank" rel="noreferrer">
                  WhatsApp
                </a>{' '}
                · {o.paymentMethod === 'transfer' ? 'Transferencia' : 'Efectivo'} · Código {o.code}
              </p>
              <p className="admin-meta">
                {o.status === 'pending' && <>Vence: {when(o.expiresAt)}</>}
                {o.status === 'confirmed' && <>Pagado: {when(o.confirmedAt)}</>}
                {o.status === 'cancelled' && <>{o.cancelReason === 'expired' ? 'Venció' : 'Liberado'}: {when(o.cancelledAt)}</>}
              </p>
              {o.customerNote && <p className="admin-note">“{o.customerNote}”</p>}
            </div>
            {o.status === 'pending' && (
              <div className="admin-actions">
                <button type="button" className="btn" disabled={busy === o.id} onClick={() => act(o, 'confirm')}>
                  Confirmar pago
                </button>
                <button type="button" className="btn btn-secondary" disabled={busy === o.id} onClick={() => act(o, 'cancel')}>
                  Liberar
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Inventory({ version }) {
  const [tab, setTab] = useState('available')
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(null)
  const load = useCallback(async () => {
    try {
      setItems((await admin.items(tab)).items)
      setError(null)
    } catch (err) {
      setError(err.message)
    }
  }, [tab])
  useEffect(() => {
    load()
  }, [load, version])

  async function sell(item, channel) {
    if (!channel) return
    const finalPrice = askFinalPrice(item.ref, item.priceCordobas)
    if (finalPrice === null) return
    setBusy(item.id)
    try {
      await admin.sell(item.id, channel, finalPrice)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }
  async function undo(item) {
    setBusy(item.id)
    try {
      await admin.available(item.id)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="admin-block" aria-labelledby="inv-title">
      <div className="admin-block-head">
        <h2 id="inv-title" className="admin-h">
          Inventario
        </h2>
        <nav className="admin-tabs" aria-label="Estado de la prenda">
          {ITEM_TABS.map((t) => (
            <button key={t.key} type="button" className="chip" aria-pressed={tab === t.key} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </nav>
      </div>
      <p className="hint">Para publicar prendas nuevas usá la app del teléfono (foto + datos + Instagram).</p>
      {error && <div className="alert">{error}</div>}
      {items && items.length === 0 && <p className="hint">No hay prendas aquí.</p>}
      <ul className="admin-list">
        {items?.map((i) => (
          <li key={i.id} className="admin-row">
            <div className="admin-thumb">{i.photo?.card && <img src={i.photo.card} alt="" loading="lazy" />}</div>
            <div className="admin-main">
              <p className="admin-title">
                <Link to={`/p/${i.ref}`}>
                  <strong>{i.ref}</strong>
                </Link>{' '}
                · {i.title} · Talla {i.size} · <span className="tnum">{i.status === 'sold' && i.soldPriceCordobas ? `C$${i.soldPriceCordobas.toLocaleString('en-US')} (final)` : i.priceLabel}</span>
                {i.offer && i.status !== 'sold' && <span className="admin-offer"> · Oferta −{i.offer.percentOff}%</span>}
              </p>
              <p className="admin-meta">
                {i.status === 'sold' ? `Vendida por ${CHANNELS.find((c) => c.key === i.saleChannel)?.label || 'la web'} · ${when(i.soldAt)}` : `Publicada ${when(i.createdAt)}`}
              </p>
            </div>
            <div className="admin-actions">
              {i.status === 'available' && (
                <label className="admin-select">
                  <span className="visually-hidden">Marcar {i.ref} como vendida</span>
                  <select value="" disabled={busy === i.id} onChange={(e) => sell(i, e.target.value)}>
                    <option value="">Marcar vendida…</option>
                    {CHANNELS.map((c) => (
                      <option key={c.key} value={c.key}>
                        Vendida por {c.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {i.status === 'sold' && i.saleChannel !== 'web' && (
                <button type="button" className="btn btn-secondary" disabled={busy === i.id} onClick={() => undo(i)}>
                  Deshacer venta
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function AdminPage() {
  useTitle('Panel', 'Panel del dueño de Avari.')
  const [user, setUser] = useState(undefined) // undefined: checking; null: logged out
  const [version, setVersion] = useState(0)

  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex'
    document.head.appendChild(meta)
    admin
      .me()
      .then(({ user }) => {
        setUser(user)
        admin.refresh().catch(() => {}) // keep the 30-day session alive while it is used
      })
      .catch(() => setUser(null))
    return () => meta.remove()
  }, [])

  async function logout() {
    await admin.logout().catch(() => {})
    setUser(null)
  }

  if (user === undefined) return <div className="page wrap page-loading" aria-busy="true" />
  if (!user) return <Login onDone={setUser} />
  return (
    <div className="page wrap admin">
      <header className="admin-head">
        <div>
          <p className="eyebrow">Panel del dueño</p>
          <h1 className="page-title">Avari</h1>
        </div>
        <div className="admin-user">
          <span>{user.email}</span>
          <button type="button" className="btn btn-secondary" onClick={logout}>
            Cerrar sesión
          </button>
        </div>
      </header>
      <Orders onChange={() => setVersion((v) => v + 1)} />
      <Inventory version={version} />
    </div>
  )
}
