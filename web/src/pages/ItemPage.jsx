import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api.js'
import { useApi } from '../useApi.js'
import { useTitle } from '../useTitle.js'
import { ErrorState, StatusBadge, WhatsAppIcon } from '../components/common.jsx'
import Gallery from '../components/Gallery.jsx'
import { isSample } from '../lib/garments.js'
import { OfferRibbon, Price, RefTag } from '../components/pieces.jsx'

// Fixed scale, best first. Shown as 4 marks so it reads at a glance.
const CONDITION_SCALE = ['nueva_etiqueta', 'como_nueva', 'muy_buena', 'buena']

function Condition({ item }) {
  if (!item.condition) return null
  const level = CONDITION_SCALE.length - CONDITION_SCALE.indexOf(item.condition)
  return (
    <p className="condition">
      <span className="condition-label">Estado</span>
      <span className="condition-scale" aria-hidden="true">
        {CONDITION_SCALE.map((c, i) => (
          <span key={c} className={i < level ? 'on' : undefined} />
        ))}
      </span>
      <strong>{item.conditionLabel}</strong>
    </p>
  )
}

function ItemSkeleton() {
  return (
    <div className="item page wrap" aria-busy="true" aria-label="Cargando la prenda">
      <div className="skeleton-line short" style={{ width: 120, marginBottom: 24 }} />
      <div className="item-layout">
        <div className="item-photo skeleton-tile" />
        <div className="item-info">
          <div className="skeleton-line" style={{ height: 40, width: '80%' }} />
          <div className="skeleton-line short" style={{ height: 22 }} />
          <div className="skeleton-line" style={{ height: 52, width: '100%', marginTop: 28 }} />
          <div className="skeleton-line" style={{ height: 52, width: '100%' }} />
        </div>
      </div>
    </div>
  )
}

const endLabel = (iso) => new Date(iso).toLocaleDateString('es-NI', { day: 'numeric', month: 'long', timeZone: 'America/Managua' })

export default function ItemPage() {
  const { ref } = useParams()
  const { data, error, loading, reload } = useApi(() => api.item(ref), [ref])
  const it = data?.item
  // The phone bar appears only once the page's own buttons scroll away.
  const actions = useRef(null)
  const [actionsOut, setActionsOut] = useState(false)
  useEffect(() => {
    const el = actions.current
    if (!el || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([e]) => setActionsOut(!e.isIntersecting && e.boundingClientRect.top < 0))
    io.observe(el)
    return () => io.disconnect()
  }, [it])
  useTitle(it ? `${it.title}, talla ${it.size} · ${it.priceLabel}` : 'Prenda', it ? `${it.title}, talla ${it.size}, ${it.priceLabel}. Pieza única de segunda mano en AVARI. Consultá por WhatsApp o apartala.` : undefined)

  if (loading) return <ItemSkeleton />
  if (error) return <div className="page wrap"><ErrorState error={error} onRetry={error.status === 404 ? null : reload} /></div>
  const { item } = data

  return (
    <article className="item page wrap">
      <Link to={`/catalogo/${item.category}`} className="back">
        <span className="back-arrow" aria-hidden="true">←</span> {item.categoryLabel}
      </Link>

      <div className="item-layout">
        <Gallery item={item}>
          <RefTag refCode={item.ref} />
          {item.status !== 'sold' && <OfferRibbon offer={item.offer} />}
        </Gallery>

        <div className="item-info">
          <StatusBadge status={item.status} />
          <h1>{item.title}</h1>
          <p className="item-price">
            <Price item={item} className="item-price-now" /> <span className="item-size">· Talla {item.size}</span>
          </p>
          {item.offer && item.status !== 'sold' && (
            <p className="offer-note">
              <strong>{item.offer.percentOff}% menos</strong>
              {item.offer.endsAt ? ` · Oferta hasta el ${endLabel(item.offer.endsAt)}` : ' · Precio rebajado'}
            </p>
          )}
          <Condition item={item} />
          <div className="actions" ref={actions}>
            {item.status === 'available' && (
              <Link to={`/p/${item.ref}/apartar`} className="btn">
                Apartar
              </Link>
            )}
            {item.status !== 'sold' && (
              <a className="btn btn-whatsapp" href={item.whatsappUrl} target="_blank" rel="noreferrer">
                <WhatsAppIcon /> Consultar por WhatsApp
              </a>
            )}
          </div>

          {item.status === 'available' && (
            <p className="hint">
              Consultar no aparta la prenda. Para asegurarla, tocá <strong>Apartar</strong>.
            </p>
          )}

          {item.status === 'reserved' && (
            <p className="hint">Alguien ya apartó esta prenda. Si el apartado se libera, vuelve a estar disponible.</p>
          )}
          {item.status === 'sold' && (
            <p className="hint">
              Esta prenda ya se vendió. <Link to="/catalogo">Mirá las prendas disponibles</Link>.
            </p>
          )}
          <dl className="facts">
            <div>
              <dt>Talla</dt>
              <dd>{item.size}</dd>
            </div>
            {item.brand && (
              <div>
                <dt>Marca</dt>
                <dd>{item.brand}</dd>
              </div>
            )}
            {item.color && (
              <div>
                <dt>Color</dt>
                <dd>{item.color}</dd>
              </div>
            )}
            {item.conditionLabel && (
              <div>
                <dt>Estado</dt>
                <dd>{item.conditionLabel}</dd>
              </div>
            )}
            <div>
              <dt>Referencia</dt>
              <dd>{item.ref}</dd>
            </div>
          </dl>

          {item.notes && <p className="notes">{item.notes}</p>}
          {isSample(item) && (
            <p className="sample-note">Pieza de muestra para probar la tienda: no es inventario real.</p>
          )}

        </div>
      </div>

      {/* Phones: price and the two actions always at hand. */}
      {item.status !== 'sold' && (
        <div className={`buy-bar${actionsOut ? ' is-shown' : ''}`} role="region" aria-label="Acciones rápidas" inert={!actionsOut}>
          <div className="buy-bar-price">
            <Price item={item} className="item-price-now" />
            <span>Talla {item.size}</span>
          </div>
          {item.status === 'available' && (
            <Link to={`/p/${item.ref}/apartar`} className="btn">
              Apartar
            </Link>
          )}
          <a className="btn btn-whatsapp buy-bar-wa" href={item.whatsappUrl} target="_blank" rel="noreferrer" aria-label="Consultar por WhatsApp">
            <WhatsAppIcon />
          </a>
        </div>
      )}
    </article>
  )
}
