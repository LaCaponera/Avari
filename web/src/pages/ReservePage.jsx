import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api.js'
import { useApi } from '../useApi.js'
import { useTitle } from '../useTitle.js'
import { ErrorState, Loading } from '../components/common.jsx'
import { PieceMedia } from '../components/pieces.jsx'

const FIELD_ERRORS = {
  customerName: 'Escribí tu nombre.',
  customerPhone: 'Escribí un número de teléfono válido (8 dígitos).',
  paymentMethod: 'Elegí cómo vas a pagar.',
}

export default function ReservePage() {
  const { ref } = useParams()
  const navigate = useNavigate()
  const { data, error, loading, reload } = useApi(() => api.item(ref), [ref])
  useTitle(`Apartar ${ref}`)
  const [form, setForm] = useState({ customerName: '', customerPhone: '', paymentMethod: '', customerNote: '' })
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState([])

  if (loading) return <Loading />
  if (error) return <div className="page wrap"><ErrorState error={error} onRetry={reload} /></div>
  const { item } = data

  if (item.status !== 'available') {
    return (
      <div className="state page">
        <p>Esta prenda ya no está disponible para apartar.</p>
        <Link to={`/p/${item.ref}`} className="btn btn-secondary">
          Ver la prenda
        </Link>
      </div>
    )
  }

  const update = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setSubmitError(null)
    setFieldErrors([])
    try {
      const { order } = await api.reserve({ itemRef: item.ref, ...form })
      // The reservation is already saved at this point.
      navigate(`/pedido/${order.code}`, { replace: true, state: { order, justCreated: true } })
    } catch (err) {
      setSubmitError(err)
      setFieldErrors(err.body?.fields || [])
      setSubmitting(false)
    }
  }

  const fieldError = (name) => fieldErrors.includes(name) && <span className="field-error">{FIELD_ERRORS[name]}</span>

  return (
    <div className="reserve page wrap narrow">
      <Link to={`/p/${item.ref}`} className="back">
        <span aria-hidden="true">←</span> Volver a la prenda
      </Link>
      <h1 className="page-title">Apartar prenda</h1>

      <div className="summary">
        <div className="summary-thumb">
          <PieceMedia item={item} />
        </div>
        <div>
          <p className="summary-title">{item.title}</p>
          <p className="summary-meta">
            Talla {item.size} · {item.ref}
          </p>
          <p className="summary-price">
            {item.offer && (
              <s className="price-was">
                <span className="visually-hidden">Antes </span>
                {item.offer.originalPriceLabel}
              </s>
            )}{' '}
            {item.priceLabel}
          </p>
        </div>
      </div>

      <form onSubmit={submit} className="form" noValidate>
        <label>
          Nombre
          <input value={form.customerName} onChange={update('customerName')} autoComplete="name" required maxLength={80} />
          {fieldError('customerName')}
        </label>

        <label>
          Teléfono (WhatsApp)
          <input
            value={form.customerPhone}
            onChange={update('customerPhone')}
            inputMode="tel"
            autoComplete="tel"
            placeholder="8888 8888"
            required
          />
          {fieldError('customerPhone')}
        </label>

        <fieldset>
          <legend>¿Cómo vas a pagar?</legend>
          <label className="option">
            <input type="radio" name="paymentMethod" value="transfer" checked={form.paymentMethod === 'transfer'} onChange={update('paymentMethod')} />
            <span>
              <strong>Transferencia o depósito</strong>
              <small>Te mostramos los datos de la cuenta al apartar.</small>
            </span>
          </label>
          <label className="option">
            <input type="radio" name="paymentMethod" value="cash" checked={form.paymentMethod === 'cash'} onChange={update('paymentMethod')} />
            <span>
              <strong>Efectivo al retirar</strong>
              <small>Pagás cuando recibís la prenda.</small>
            </span>
          </label>
          {fieldError('paymentMethod')}
        </fieldset>

        <label>
          Comentario (opcional)
          <textarea value={form.customerNote} onChange={update('customerNote')} rows={2} maxLength={300} placeholder="Ej.: puedo retirar el sábado" />
        </label>

        <p className="hint">
          Apartar reserva la prenda para vos por 24 horas mientras Avari confirma el pago. Todavía no estás pagando. Si en ese tiempo no se confirma, pasa a la siguiente persona.
        </p>

        {submitError && (
          <div className="alert" role="alert">
            {submitError.message}
            {submitError.status === 409 && (
              <>
                {' '}
                <Link to="/catalogo">Ver otras prendas</Link>
              </>
            )}
          </div>
        )}

        <button type="submit" className="btn btn-block" disabled={submitting}>
          {submitting ? 'Apartando…' : 'Confirmar apartado'}
        </button>
      </form>
    </div>
  )
}
