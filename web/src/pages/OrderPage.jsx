import { Link, useLocation, useParams } from 'react-router-dom'
import { api } from '../api.js'
import { useApi } from '../useApi.js'
import { useTitle } from '../useTitle.js'
import { ErrorState, Loading, WhatsAppIcon } from '../components/common.jsx'
import { GarmentArt } from '../components/pieces.jsx'
import PaymentDetails from '../components/PaymentDetails.jsx'

const ORDER_STATUS = {
  pending: { label: 'Apartado · pendiente de pago', tone: 'reserved' },
  confirmed: { label: 'Pago confirmado · ¡es tuya!', tone: 'available' },
  cancelled: { label: 'Apartado cancelado', tone: 'sold' },
}

export default function OrderPage() {
  const { code } = useParams()
  const location = useLocation()
  // Always read the current status from the server (Avari may have confirmed it).
  const { data, error, loading, reload } = useApi(() => api.order(code), [code])
  useTitle(`Pedido ${code}`)

  if (loading) return <Loading />
  if (error) return <div className="page wrap"><ErrorState error={error} onRetry={reload} /></div>
  const { order } = data
  const status = ORDER_STATUS[order.status]
  const justCreated = Boolean(location.state?.justCreated)

  return (
    <div className="order page wrap narrow">
      {justCreated ? (
        <>
          <h1 className="page-title">¡Listo! Apartaste la prenda {order.itemRef}</h1>
          <p className="lead">Tu apartado ya quedó registrado. Guardá tu código de pedido.</p>
        </>
      ) : (
        <h1 className="page-title">Pedido {order.code}</h1>
      )}

      <div className="summary">
        <div className="summary-thumb">
          {order.photo?.card ? <img src={order.photo.card} alt="" /> : <GarmentArt garment={order.itemTitle} />}
        </div>
        <div>
          <p className="summary-title">{order.itemTitle}</p>
          <p className="summary-meta">{order.itemRef}</p>
          <p className="summary-price">{order.priceLabel}</p>
        </div>
      </div>

      <div className="code-box">
        <span>Código de pedido</span>
        <strong>{order.code}</strong>
        <span className={`badge badge-${status.tone}`}>{status.label}</span>
      </div>

      {order.status === 'pending' && (
        <>
          <section className="panel">
            <h2>{order.payment.title}</h2>
            <PaymentDetails text={order.payment.details} />
            <p>{order.payment.next}</p>
          </section>

          <a className="btn btn-whatsapp btn-block" href={order.notifyWhatsappUrl} target="_blank" rel="noreferrer">
            <WhatsAppIcon /> Avisar a Avari por WhatsApp
          </a>
          <p className="hint">
            Avari ya ve tu apartado aunque no envíes el mensaje. Escribir por WhatsApp ayuda a coordinar el pago y la
            entrega más rápido.
          </p>
        </>
      )}

      {order.status === 'confirmed' && <p className="lead">Avari confirmó tu pago. ¡Gracias por tu compra!</p>}
      {order.status === 'cancelled' && (
        <p className="lead">
          Este apartado se canceló y la prenda volvió al catálogo. <Link to="/catalogo">Ver prendas disponibles</Link>
        </p>
      )}

      <div className="stack">
        <Link to="/catalogo" className="btn btn-secondary btn-block">
          Seguir viendo prendas
        </Link>
      </div>
    </div>
  )
}
