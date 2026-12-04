import { Link } from 'react-router-dom'
import { faq } from '../content/store.js'
import { WhatsAppIcon } from './common.jsx'
import { PieceCard } from './pieces.jsx'
import { sortSizes } from '../lib/sizes.js'

export function SizeShop({ items }) {
  const counts = items.filter((i) => i.status === 'available').reduce((acc, i) => ({ ...acc, [i.size]: (acc[i.size] || 0) + 1 }), {})
  const sizes = Object.keys(counts).sort(sortSizes)
  if (sizes.length < 2) return null
  return (
    <section className="sizes" aria-labelledby="sizes-title">
      <div className="wrap sizes-inner" data-reveal>
        <div>
          <h2 id="sizes-title" className="sizes-title">
            Comprá por talla
          </h2>
          <p className="sizes-lede">La talla publicada es la real de cada prenda.</p>
        </div>
        <ul className="size-list">
          {sizes.map((s) => (
            <li key={s}>
              <Link to={`/catalogo?talla=${encodeURIComponent(s)}`} className="size-chip">
                <span className="size-label">{s}</span>
                <span className="size-count tnum">{counts[s]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export function SoldRow({ items }) {
  if (!items.length) return null
  return (
    <section className="section sold" aria-labelledby="sold-title">
      <div className="wrap">
        <header className="drop-head" data-reveal>
          <h2 id="sold-title" className="drop-title">
            Se fueron rápido
          </h2>
          <p className="section-meta">Piezas vendidas en los últimos días. Cada una existía una sola vez.</p>
        </header>
        <ul className="pieces sold-grid" data-reveal-stagger>
          {items.slice(0, 4).map((item, i) => (
            <PieceCard key={item.ref} item={item} style={{ '--i': i }} />
          ))}
        </ul>
      </div>
    </section>
  )
}

export function BrandBelt({ brands }) {
  if (brands.length < 3) return null
  const row = (hidden) => (
    <ul className="brand-row" aria-hidden={hidden || undefined}>
      {brands.map((b) => (
        <li key={b}>{b}</li>
      ))}
    </ul>
  )
  return (
    <section className="brands" aria-label="Marcas que pasaron por Avari">
      <p className="wrap eyebrow brands-eyebrow">Marcas que pasaron por Avari</p>
      <div className="brand-belt">
        {row(false)}
        {row(true)}
      </div>
    </section>
  )
}

export function Faq() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  }
  return (
    <section className="section faq" aria-labelledby="faq-title" id="preguntas">
      <div className="wrap faq-grid">
        <header data-reveal>
          <p className="eyebrow">Antes de comprar</p>
          <h2 id="faq-title" className="section-title faq-title">
            Preguntas frecuentes
          </h2>
        </header>
        <div className="faq-list" data-reveal-stagger>
          {faq.map((f, i) => (
            <details key={f.q} style={{ '--i': i }}>
              <summary>
                {f.q}
                <span className="faq-plus" aria-hidden="true" />
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
      <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
    </section>
  )
}

export function NextDrop({ items, whatsappUrl, instagramHandle }) {
  const photos = items.filter((i) => i.photo?.card).slice(0, 4)
  return (
    <section className="next-drop" aria-labelledby="next-title">
      <div className="wrap next-grid">
        <div className="next-copy" data-reveal>
          <p className="eyebrow">El próximo drop</p>
          <h2 id="next-title" className="next-title">
            Las mejores piezas se van <em>el mismo día.</em>
          </h2>
          <p className="next-lede">Los drops salen sin aviso. Seguinos en Instagram o escribinos por WhatsApp para enterarte primero.</p>
          <div className="next-actions">
            {instagramHandle && (
              <a className="btn" href={`https://instagram.com/${instagramHandle}`} target="_blank" rel="noreferrer">
                Seguir @{instagramHandle}
              </a>
            )}
            {whatsappUrl && (
              <a className="btn btn-secondary" href={whatsappUrl} target="_blank" rel="noreferrer">
                <WhatsAppIcon size={18} />
                Avisame por WhatsApp
              </a>
            )}
          </div>
        </div>
        {photos.length >= 2 && (
          <ul className="next-photos" aria-hidden="true" data-reveal-stagger>
            {photos.map((p, i) => (
              <li key={p.ref} style={{ '--i': i }}>
                <img src={p.photo.card} alt="" loading="lazy" decoding="async" />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
