import { faq } from '../content/store.js'
import { WhatsAppIcon } from './common.jsx'
import { PieceCard } from './pieces.jsx'

// Social proof chapter: the brands that passed through the store, then the
// pieces that sold in the last days. One band, one message: good pieces come
// through here and they go fast.
export function Proof({ brands, sold }) {
  if (brands.length < 3 && !sold.length) return null
  const row = (hidden) => (
    <ul className="brand-row" aria-hidden={hidden || undefined}>
      {brands.map((b) => (
        <li key={b}>{b}</li>
      ))}
    </ul>
  )
  return (
    <section className="proof" aria-labelledby="proof-title">
      {brands.length >= 3 && (
        <div className="brands" aria-label="Marcas que pasaron por Avari">
          <p className="wrap eyebrow brands-eyebrow">Marcas que pasaron por Avari</p>
          <div className="brand-belt">
            {row(false)}
            {row(true)}
          </div>
        </div>
      )}
      {sold.length > 0 && (
        <div className="wrap proof-sold">
          <header className="drop-head" data-reveal>
            <h2 id="proof-title" className="drop-title">
              Se fueron rápido
            </h2>
            <p className="section-meta">Vendidas en los últimos días. Cada una existía una sola vez.</p>
          </header>
          <ul className="pieces sold-grid" data-reveal-stagger>
            {sold.slice(0, 4).map((item, i) => (
              <PieceCard key={item.ref} item={item} style={{ '--i': i }} />
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

const STEPS = [
  { title: 'Elegí la pieza', text: 'Cada prenda lleva su referencia AV en la etiqueta y existe una sola vez.' },
  { title: 'Consultá o apartá', text: 'Escribinos por WhatsApp con la referencia, o tocá Apartar en la página de la prenda. Te la guardamos 24 horas.' },
  {
    title: 'Pagá y recibí',
    text: 'Transferencia, depósito o efectivo al retirar. Entrega gratis en el parque de Jinotepe o envío a toda Nicaragua y Costa Rica.',
  },
]

// Help chapter: how buying works, then the questions people ask before buying.
export function Help() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  }
  return (
    <section className="section help" aria-labelledby="help-title" id="preguntas">
      <div className="wrap">
        <header className="help-head" data-reveal>
          <p className="eyebrow">Cómo comprar</p>
          <h2 id="help-title" className="section-title help-title">
            Tres pasos, <em>sin carrito.</em>
          </h2>
        </header>
        <ol className="help-steps" data-reveal-stagger>
          {STEPS.map((st, i) => (
            <li key={st.title} style={{ '--i': i }}>
              <span className="help-num">{i + 1}</span>
              <h3>{st.title}</h3>
              <p>{st.text}</p>
            </li>
          ))}
        </ol>
      </div>
      <div className="wrap faq-grid">
        <header data-reveal>
          <h2 id="faq-title" className="faq-title">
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
    <section className="next-drop on-ink" aria-labelledby="next-title">
      <div className="wrap next-grid">
        <div className="next-copy" data-reveal>
          <p className="eyebrow">El próximo drop</p>
          <h2 id="next-title" className="next-title">
            Las mejores piezas se van <em>el mismo día.</em>
          </h2>
          <p className="next-lede">Los drops salen sin aviso. Seguinos en Instagram o escribinos por WhatsApp para enterarte primero.</p>
          <div className="next-actions">
            {instagramHandle && (
              <a className="btn btn-light" href={`https://instagram.com/${instagramHandle}`} target="_blank" rel="noreferrer">
                Seguir @{instagramHandle}
              </a>
            )}
            {whatsappUrl && (
              <a className="btn btn-outline-light" href={whatsappUrl} target="_blank" rel="noreferrer">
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
