import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api.js'
import { useApi } from '../useApi.js'
import { campaign, drop as dropConfig } from '../content/home.js'
import { formatDropDate, selectDrop } from '../content/selectDrop.js'
import { isSample } from '../lib/garments.js'
import { PieceCard, PieceSkeletons } from '../components/pieces.jsx'
import HangerShowcase from '../components/HangerShowcase.jsx'
import { WhatsAppIcon } from '../components/common.jsx'
import { useReveal } from '../useReveal.js'
import { useMarquee } from '../components/Marquee.jsx'
import { BrandBelt, Faq, NextDrop, SizeShop, SoldRow } from '../components/HomeSections.jsx'
import { useTitle } from '../useTitle.js'

function Hero({ whatsappUrl }) {
  const { photo, credit } = campaign
  const [lineA, lineB] = campaign.headline.split(/,\s*/)
  const scene = photo.mode === 'scene'
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="wrap">
        <div className={`hero-panel ${scene ? 'hero-scene' : 'hero-cutout'}`}>
          <picture className="hero-photo">
            <source media="(max-width: 640px)" srcSet={photo.portrait} />
            <img
              src={photo.desktopSmall}
              srcSet={photo.desktopSmall === photo.desktop ? undefined : `${photo.desktopSmall} 1400w, ${photo.desktop} 2400w`}
              sizes="(max-width: 640px) 100vw, 1480px"
              width={photo.width}
              height={photo.height}
              alt={photo.alt}
              fetchPriority="high"
              decoding="async"
            />
          </picture>
          <div className="hero-copy">
            <p className="eyebrow">{campaign.eyebrow}</p>
            {/* Plain text: the headline is visible on the very first paint. */}
            <h1 id="hero-title" className="hero-title">
              <span className="hero-line">{lineA},</span>
              <span className="hero-line hero-line-em">{lineB}</span>
            </h1>
            <p className="hero-lede">{campaign.lede}</p>
            <div className="hero-actions">
              {/* A plain link: it works before any script runs and when motion is off. */}
              <a href="#drop" className="btn hero-cta">
                {campaign.cta}
                <svg className="arrow" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                  <path d="M8 2.5v10.5M3.5 8.5 8 13l4.5-4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
                </svg>
              </a>
              {whatsappUrl && (
                <a href={whatsappUrl} className="btn btn-secondary hero-wa" target="_blank" rel="noreferrer">
                  <WhatsAppIcon size={18} />
                  Consultar por WhatsApp
                </a>
              )}
            </div>
          </div>
          <p className="hero-credit">
            {credit.url ? (
              <a href={credit.url} target="_blank" rel="noreferrer">
                {credit.text}
              </a>
            ) : (
              credit.text
            )}
            . {credit.note}
          </p>
        </div>
      </div>
    </section>
  )
}

const TRUST = [
  {
    label: 'Autenticidad verificada',
    icon: <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.3 7.5 9.5 4.3-1.2 7.5-4.9 7.5-9.5V6L12 3Zm-3.2 9.2 2.3 2.3 4.3-4.6" />,
  },
  {
    label: 'Lavada antes de publicarse',
    icon: <path d="M7 4h10l1 3H6l1-3Zm-2 3h14v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7Zm7 3.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" />,
  },
  {
    label: 'Revisada pieza por pieza',
    icon: <path d="M10.5 4a6.5 6.5 0 1 0 4 11.6L19 20m-8.5-9.5 1.6 1.6 3-3.2" />,
  },
  {
    label: 'Una sola unidad de cada prenda',
    icon: <path d="M12 3v3m0 0a2 2 0 1 1 0 4M4 20h16L12 12 4 20Z" />,
  },
]

function TrustBar() {
  return (
    <section className="trust" aria-label="Lo que hacemos con cada prenda">
      <ul className="wrap trust-list">
        {TRUST.map((t) => (
          <li key={t.label}>
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {t.icon}
            </svg>
            {t.label}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Drop({ data, loading, error, reload, total }) {
  const { pieces, date } = data
  const samples = pieces.some(isSample)
  const dateLabel = formatDropDate(date)
  const { trackRef, copies, auto, userPaused, togglePause, step } = useMarquee({ count: loading ? 0 : pieces.length })
  const showArrows = !error && !loading && pieces.length > 1

  return (
    <section id="drop" className="section drop" aria-labelledby="drop-title">
      <div className="wrap">
        <header className="drop-head" data-reveal>
          <h2 id="drop-title" className="drop-title">
            {dropConfig.title}
          </h2>
          {pieces.length > 0 && (
            <p className="section-meta">
              <strong className="tnum">{pieces.length}</strong> {pieces.length === 1 ? 'pieza' : 'piezas'}
              {dateLabel && <> · subidas el {dateLabel}</>}
            </p>
          )}
          {showArrows && (
            <div className="drop-arrows">
              {auto && (
                <button
                  type="button"
                  className="arrow-btn"
                  onClick={togglePause}
                  aria-pressed={userPaused}
                  aria-label={userPaused ? 'Reanudar el movimiento' : 'Pausar el movimiento'}
                >
                  {userPaused ? (
                    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                      <path d="M4.5 2.8v10.4L13 8 4.5 2.8Z" fill="currentColor" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                      <path d="M5 3v10M11 3v10" stroke="currentColor" strokeWidth="2" />
                    </svg>
                  )}
                </button>
              )}
              <button type="button" className="arrow-btn" onClick={() => step(-1)} aria-label="Piezas anteriores">
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                  <path d="M13 8H3m4.5-4.5L3 8l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
                </svg>
              </button>
              <button type="button" className="arrow-btn" onClick={() => step(1)} aria-label="Piezas siguientes">
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                  <path d="M3 8h10M8.5 3.5 13 8l-4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
                </svg>
              </button>
            </div>
          )}
          {samples && (
            <p className="demo-note">
              Piezas de muestra para probar la tienda: no son inventario. Las prendas reales aparecen aquí en cuanto se publican desde la app.
            </p>
          )}
        </header>
      </div>

      {error ? (
        <div className="wrap">
          <div className="state" role="alert">
            <p>No pudimos cargar las piezas. Revisá tu conexión.</p>
            <button type="button" className="btn btn-secondary" onClick={reload}>
              Intentar de nuevo
            </button>
          </div>
        </div>
      ) : !loading && pieces.length === 0 ? (
        <div className="wrap">
          <div className="state">
            <p>Todavía no hay piezas publicadas. Volvé pronto o escribinos por WhatsApp.</p>
          </div>
        </div>
      ) : (
        <ul
          className={`drop-track${auto ? ' is-marquee' : ''}`}
          ref={trackRef}
          aria-busy={loading || undefined}
          aria-label={`${dropConfig.title}: desplazá para ver más`}
          tabIndex={0}
          data-reveal-stagger
        >
          {loading ? (
            <PieceSkeletons count={5} />
          ) : (
            Array.from({ length: copies }, (_, c) =>
              pieces.map((item, i) => (
                <PieceCard key={`${c}-${item.ref}`} item={item} eager={c === 0 && i < 3} style={{ '--i': c === 0 ? i : 6 }} copy={c > 0} />
              )),
            )
          )}
        </ul>
      )}

      {total > pieces.length && (
        <div className="wrap drop-foot">
          <Link to="/catalogo" className="btn btn-secondary">
            Ver el catálogo completo <span className="tnum">({total})</span>
          </Link>
        </div>
      )}
    </section>
  )
}

function Index({ categories, counts, loading }) {
  return (
    <section className="index on-red" aria-labelledby="index-title">
      <div className="wrap index-grid">
        <div>
          <header className="section-head" data-reveal>
            <h2 id="index-title" className="section-title">
              Por categoría
            </h2>
          </header>
          <ul className="cat-list" data-reveal-stagger>
            {categories.map((c, i) => (
              <li key={c.key} style={{ '--i': i }}>
                <Link to={`/catalogo/${c.key}`} className="cat-link">
                  <span className="cat-name">{c.label}</span>
                  {!loading && (
                    <span className="cat-count">
                      {counts[c.key] || 0} {counts[c.key] === 1 ? 'pieza' : 'piezas'}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="index-sub" data-reveal>
            Cómo comprar
          </h2>
          <ol className="steps" data-reveal-stagger>
            <li style={{ '--i': 0 }}>
              <h3>Elegí la pieza</h3>
              <p>Cada prenda lleva su referencia AV en la etiqueta y existe una sola vez.</p>
            </li>
            <li style={{ '--i': 1 }}>
              <h3>Consultá o apartá</h3>
              <p>Escribí a AVARI por WhatsApp con la referencia, o tocá Apartar en la página de la prenda. Te la guardamos 24 horas.</p>
            </li>
            <li style={{ '--i': 2 }}>
              <h3>Pagá y retirá</h3>
              <p>Transferencia, depósito o efectivo al retirar. Entregas gratis en el parque de Jinotepe o envío a toda Nicaragua y Costa Rica.</p>
            </li>
          </ol>
        </div>
      </div>
    </section>
  )
}

export default function HomePage({ categories = [], config }) {
  useTitle(null, 'AVARI: ropa de marca de segunda mano, elegida pieza por pieza en Nicaragua. Mirá el último drop, consultá por WhatsApp o apartá tu prenda.')
  const { data, error, loading, reload } = useApi(() => api.items(), ['home'])
  const items = useMemo(() => data?.items || [], [data])
  const soldApi = useApi(() => api.sold(8), ['home-sold'])
  const sold = useMemo(() => soldApi.data?.items || [], [soldApi.data])
  const brands = useMemo(() => [...new Set([...items, ...sold].map((i) => i.brand).filter(Boolean))], [items, sold])
  // The lead piece (first available) opens the drop and is the one the hang tag shows.
  const dropData = useMemo(() => {
    const d = selectDrop(items)
    const lead = d.pieces.find((p) => p.status === 'available')
    return lead ? { ...d, pieces: [lead, ...d.pieces.filter((p) => p !== lead)] } : d
  }, [items])
  useReveal([loading, dropData.pieces.length, categories.length, sold.length])
  const counts = useMemo(() => items.reduce((acc, i) => ({ ...acc, [i.category]: (acc[i.category] || 0) + 1 }), {}), [items])

  return (
    <>
      <Hero whatsappUrl={config?.whatsappUrl} />
      <TrustBar />
      <Drop data={dropData} loading={loading} error={error} reload={reload} total={items.length} />
      <SizeShop items={items} />
      <HangerShowcase
        piece={dropData.pieces.find((p) => p.status === 'available')}
        title={campaign.showcaseTitle}
        lede={campaign.showcaseLede}
        cta={campaign.cta}
        whatsappUrl={config?.whatsappUrl}
      />
      <SoldRow items={sold} />
      <BrandBelt brands={brands} />
      <Index categories={categories} counts={counts} loading={loading} />
      <Faq />
      <NextDrop items={items} whatsappUrl={config?.whatsappUrl} instagramHandle={config?.instagramHandle} />
    </>
  )
}
