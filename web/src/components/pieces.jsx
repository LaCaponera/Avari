import { Link, useNavigate } from 'react-router-dom'
import { navigateWithPhoto } from '../lib/transition.js'
import { garmentKind, isSample } from '../lib/garments.js'

// ---------------------------------------------------------------------------
// Garment illustrations
// Pieces without a real photo (demo data) get a neutral line drawing of their
// garment type, so a pair of trousers never shows up as a T-shirt. Clothes hang
// from a hanger, like on the store rail; shoes and belts rest on the floor.
// ---------------------------------------------------------------------------

const HANGER = (
  <g className="ga-hanger">
    <path d="M200 96V82c0-7 13-9 13-20a13 13 0 1 0-26 0" />
    <path d="M118 134 200 96l82 38" />
  </g>
)

const ART = {
  tee: (
    <>
      {HANGER}
      <path className="ga-fill" d="M176 128q24 22 48 0l46 14 42 56-28 20-22-26v228H138V192l-22 26-28-20 42-56Z" />
      <path d="M182 131q18 13 36 0M116 218l-4-6M284 218l4-6M138 396h124" />
    </>
  ),
  shirt: (
    <>
      {HANGER}
      <path className="ga-fill" d="M176 126h48l46 14q22 60 30 190l-24 4q-8-84-14-128v214H138V206q-6 44-14 128l-24-4q8-130 30-190Z" />
      <path d="m176 126 24 30 24-30m-48 0 10 24 14 6m24-30-10 24-14 6M200 156v264M100 318l24 4M276 322l24-4" />
      {[190, 230, 270, 310, 350, 390].map((y) => (
        <circle key={y} className="ga-dot" cx="207" cy={y} r="2.6" />
      ))}
    </>
  ),
  jacket: (
    <>
      {HANGER}
      <path className="ga-fill" d="M174 126h52l48 16q24 62 32 200l-26 4q-8-90-16-134v228H136V212q-8 44-16 134l-26-4q8-138 32-200Z" />
      <path d="m174 126 26 124 26-124m-52 0-16 54 26 20 16 50m26-124 16 54-26 20-16 50M200 250v208M150 340h34M216 340h34M94 330l26 4M280 334l26-4" />
      <circle className="ga-dot" cx="200" cy="292" r="3.4" />
      <circle className="ga-dot" cx="200" cy="334" r="3.4" />
    </>
  ),
  hoodie: (
    <>
      {HANGER}
      <path className="ga-fill" d="M168 130q-10-50 32-54 42 4 32 54" />
      <path className="ga-fill" d="M172 126h56l44 16q22 64 28 186l-24 4q-6-80-14-122v204H138V210q-8 42-14 122l-24-4q6-122 28-186Z" />
      <path d="M172 126q28 26 56 0M190 140v42M210 140v42M158 316h84l14 60H144Z M138 396h124M100 316l24 4M276 320l24-4" />
    </>
  ),
  pants: (
    <>
      {HANGER}
      <path className="ga-fill" d="M134 134h132v22H134Z" />
      <path className="ga-fill" d="m134 156-10 300h68l8-246 8 246h68l-10-300Z" />
      <path d="M200 156v54M142 164q20 16 24-8M258 164q-20 16-24-8M124 440h68M208 440h68M160 134v22M240 134v22" />
    </>
  ),
  dress: (
    <>
      {HANGER}
      <path className="ga-fill" d="m166 128 10 4q24 28 48 0l10-4 12 124 56 192H98l56-192Z" />
      <path d="M154 252q46 12 92 0M176 132l-4 120M224 132l4 120M200 262l-8 182M200 262l30 182" />
    </>
  ),
  shoes: (
    <>
      <path className="ga-fill" d="M78 356 88 246q2-14 18-14h62q12 62 72 82l72 16q22 6 22 26v18H78Z" />
      <path d="M78 356h256M150 248l20 10M158 270l20 10M168 292l20 10M106 232l2 124" />
      <path className="ga-fill" d="M78 374v16h54v-16" />
      <path className="ga-fill" d="M250 374v16h84v-16" />
    </>
  ),
  belt: (
    <>
      <circle className="ga-fill" cx="200" cy="276" r="116" />
      <circle className="ga-fill" cx="200" cy="276" r="90" />
      <circle cx="200" cy="276" r="64" />
      <path className="ga-fill" d="M166 146h68v40h-68Z" />
      <path d="M178 158h44v16h-44ZM200 158v16" />
      {[120, 140, 160].map((x) => (
        <circle key={x} className="ga-dot" cx={x} cy="230" r="3" transform={`rotate(-30 ${x} 230)`} />
      ))}
    </>
  ),
  empty: HANGER,
  generic: (
    <>
      {HANGER}
      <path className="ga-fill" d="M150 150h100l10 260H140Z" />
    </>
  ),
}

export function GarmentArt({ garment, label }) {
  const kind = garmentKind(garment)
  return (
    <svg
      className={`garment-art ga-${kind}`}
      viewBox="0 0 400 500"
      preserveAspectRatio="xMidYMid meet"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : 'true'}
    >
      <g fill="none" stroke="var(--ink)" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
        {ART[kind]}
      </g>
    </svg>
  )
}

// Photo of the piece, or the illustration when it has none.
export function PieceMedia({ item, size = 'card', eager = false }) {
  const src = item.photo?.[size]
  if (src) {
    return <img src={src} alt={item.title} loading={eager ? 'eager' : 'lazy'} decoding="async" />
  }
  return <GarmentArt garment={item.garment} label={`Ilustración de ${item.garment.toLowerCase()}, sin foto real`} />
}

export function RefTag({ refCode }) {
  return (
    <span className="piece-tag" aria-label={`Referencia ${refCode}`}>
      {refCode}
    </span>
  )
}

// Red ribbon across the corner of a garment on offer.
export function OfferRibbon({ offer }) {
  if (!offer) return null
  return (
    <span className="piece-offer" aria-hidden="true">
      <span>Oferta −{offer.percentOff}%</span>
    </span>
  )
}

// Price with the offer: the old price struck through, the new one in red.
// Screen readers hear "Antes C$500, ahora C$400".
export function Price({ item, className = 'piece-price' }) {
  if (!item.offer) return <span className={className}>{item.priceLabel}</span>
  return (
    <span className="price-offer">
      <s className="price-was">
        <span className="visually-hidden">Antes </span>
        {item.offer.originalPriceLabel}
      </s>
      <span className={`${className} is-offer`}>
        <span className="visually-hidden">, ahora </span>
        {item.priceLabel}
      </span>
    </span>
  )
}

// copy: a repeat inside the moving drop. Hidden from screen readers and from
// the keyboard; the first copy is the real list.
export function PieceCard({ item, eager = false, featured = false, style, copy = false }) {
  const reserved = item.status === 'reserved'
  const sold = item.status === 'sold'
  const navigate = useNavigate()
  const to = `/p/${item.ref}`
  return (
    <li className={`piece${reserved ? ' piece-reserved' : ''}${sold ? ' piece-sold' : ''}${featured ? ' piece-featured' : ''}${item.offer ? ' piece-on-offer' : ''}`} style={style} aria-hidden={copy || undefined} inert={copy || undefined}>
      <div className="piece-tile">
        <PieceMedia item={item} eager={eager} size={featured ? 'large' : 'card'} />
        <RefTag refCode={item.ref} />
        {!sold && <OfferRibbon offer={item.offer} />}
        <span className="piece-view" aria-hidden="true">
          Ver pieza
          <svg viewBox="0 0 16 16" width="14" height="14">
            <path d="M3 8h10M8.5 3.5 13 8l-4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </span>
        {isSample(item) && <span className="piece-sample">Muestra</span>}
        {reserved && <span className="piece-state">Apartada</span>}
        {sold && <span className="piece-state">Vendida</span>}
      </div>
      <div className="piece-body">
        <Link to={to} className="piece-link" onClick={(e) => navigateWithPhoto(e, navigate, to)}>
          <span className="piece-brand">{item.brand || item.garment}</span>
          {item.offer && !sold && <span className="visually-hidden"> (en oferta, {item.offer.percentOff}% menos)</span>}
        </Link>
        <span className="piece-name">
          {item.brand ? item.garment : 'Sin marca'} · <span className="nowrap">Talla {item.size}</span>
        </span>
        <div className="piece-row">
          <Price item={item} />
          {item.status === 'available' && (
            <a className="piece-ask" href={item.whatsappUrl} target="_blank" rel="noreferrer" aria-label={`Consultar ${item.title} por WhatsApp`}>
              Consultar
            </a>
          )}
        </div>
      </div>
    </li>
  )
}

export function PieceSkeletons({ count = 4 }) {
  return Array.from({ length: count }, (_, i) => (
    <li key={i} className="piece" aria-hidden="true">
      <div className="skeleton-tile" />
      <div className="skeleton-line" />
      <div className="skeleton-line short" />
    </li>
  ))
}
