import { Link, useParams } from 'react-router-dom'
import { api } from '../api.js'
import { useApi } from '../useApi.js'
import { useTitle } from '../useTitle.js'
import { ErrorState, Loading, StatusBadge, WhatsAppIcon } from '../components/common.jsx'
import { isSample } from '../lib/garments.js'
import { OfferRibbon, PieceMedia, Price, RefTag } from '../components/pieces.jsx'

const endLabel = (iso) => new Date(iso).toLocaleDateString('es-NI', { day: 'numeric', month: 'long', timeZone: 'America/Managua' })

export default function ItemPage() {
  const { ref } = useParams()
  const { data, error, loading, reload } = useApi(() => api.item(ref), [ref])
  const it = data?.item
  useTitle(it ? `${it.title}, talla ${it.size} · ${it.priceLabel}` : 'Prenda', it ? `${it.title}, talla ${it.size}, ${it.priceLabel}. Pieza única de segunda mano en AVARI. Consultá por WhatsApp o apartala.` : undefined)

  if (loading) return <div className="page wrap page-loading"><Loading /></div>
  if (error) return <div className="page wrap"><ErrorState error={error} onRetry={error.status === 404 ? null : reload} /></div>
  const { item } = data

  return (
    <article className="item page wrap">
      <Link to={`/catalogo/${item.category}`} className="back">
        <span className="back-arrow" aria-hidden="true">←</span> {item.categoryLabel}
      </Link>

      <div className="item-layout">
        <div className="item-photo">
          <PieceMedia item={item} size="large" eager />
          <RefTag refCode={item.ref} />
          {item.status !== 'sold' && <OfferRibbon offer={item.offer} />}
        </div>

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
          <div className="actions">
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
    </article>
  )
}
