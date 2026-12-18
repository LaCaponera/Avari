import { lazy, Suspense, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api.js'
import { useApi } from '../useApi.js'
import { campaign, drop as dropConfig } from '../content/home.js'
import { store } from '../content/store.js'
import { formatDropDate, selectDrop } from '../content/selectDrop.js'
import { isSample } from '../lib/garments.js'
import { PieceCard, PieceSkeletons } from '../components/pieces.jsx'
import { WhatsAppIcon } from '../components/common.jsx'
import { useReveal } from '../useReveal.js'
import { useMarquee } from '../components/Marquee.jsx'
import { Help, NextDrop, Proof } from '../components/HomeSections.jsx'
import { sizeCounts } from '../lib/sizes.js'
import { useTitle } from '../useTitle.js'

// The 3D section (GSAP + three.js) is far below the first screen: its code
// downloads after the page is usable, not before.
const HangerScene = lazy(() => import('../components/HangerScene.jsx'))

// Today's date where the store is (Nicaragua, UTC-6), e.g. "Jueves, 17 de diciembre".
// Computed in the browser, so it changes by itself every day.
function storeToday() {
  try {
    const text = new Intl.DateTimeFormat('es-NI', { timeZone: 'America/Managua', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
    // Spanish writes weekdays in lowercase; as a heading line it starts with a capital.
    return text.charAt(0).toUpperCase() + text.slice(1)
  } catch {
    return null
  }
}

// Full-screen campaign photo (Figma "Hero v2", option A, after Aimé Leon Dore):
// the header floats over it, a place-and-date line sits at the top, and the
// usual copy anchors the bottom-left corner.
function Hero({ whatsappUrl }) {
  const { photo, credit } = campaign
  const [lineA, lineB] = campaign.headline.split(/,\s*/)
  const today = storeToday()

  // At the very top of the page the header is transparent with cream text
  // (.is-over), floating over the photo. As soon as the page scrolls it turns
  // solid again, so it never sits on top of the headline.
  useEffect(() => {
    const header = document.querySelector('.site-header')
    if (!header) return undefined
    let frame = 0
    const update = () => {
      frame = 0
      header.classList.toggle('is-over', window.scrollY < 24)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
      header.classList.remove('is-over')
    }
  }, [])

  return (
    <section className="hero" aria-labelledby="hero-title">
      <picture className="hero-photo">
        <source media="(max-width: 640px)" srcSet={photo.portrait} />
        <img
          src={photo.desktopSmall}
          srcSet={photo.desktopSmall === photo.desktop ? undefined : `${photo.desktopSmall} 1400w, ${photo.desktop} 2400w`}
          sizes="100vw"
          width={photo.width}
          height={photo.height}
          alt={photo.alt}
          fetchPriority="high"
          decoding="async"
        />
      </picture>
      {today && (
        <p className="hero-dateline">
          {store.city} <span aria-hidden="true">|</span> <time>{today}</time>
        </p>
      )}
      <div className="wrap hero-inner">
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

function Drop({ data, loading, error, reload }) {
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
    </section>
  )
}

// Garments on offer, right after the drop. Only shown when there are offers.
function Offers({ items }) {
  if (items.length === 0) return null
  const shown = items.slice(0, 8)
  const best = Math.max(...items.map((i) => i.offer.percentOff))
  return (
    <section className="section offers" aria-labelledby="offers-title">
      <div className="wrap">
        <header className="offers-head" data-reveal>
          <div>
            <p className="eyebrow">Rebajas</p>
            <h2 id="offers-title" className="offers-title">En oferta</h2>
          </div>
          <p className="section-meta">
            <strong className="tnum">{items.length}</strong> {items.length === 1 ? 'pieza' : 'piezas'} · hasta {best}% menos
          </p>
          {items.length > shown.length && (
            <Link to="/catalogo?ofertas=1" className="offers-all">
              Ver todas las ofertas
            </Link>
          )}
        </header>
        <ul className="pieces" data-reveal-stagger>
          {shown.map((item, i) => (
            <PieceCard key={item.ref} item={item} style={{ '--i': i }} />
          ))}
        </ul>
      </div>
    </section>
  )
}

// The red "Explorá" chapter right under the drop: two ways into the catalog,
// by category and by size.
function Explore({ categories, counts, sizes, loading, total }) {
  return (
    <section className="explore on-red" aria-labelledby="explore-title">
      <div className="wrap">
        <header className="section-head" data-reveal>
          <h2 id="explore-title" className="section-title">
            Explorá la tienda
          </h2>
          {total > 0 && (
            <Link to="/catalogo" className="explore-all">
              Ver todo el catálogo <span className="tnum">({total})</span>
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                <path d="M3 8h10M8.5 3.5 13 8l-4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </Link>
          )}
        </header>
        <div className="explore-grid">
          <div>
            <h3 className="explore-sub">Por categoría</h3>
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
          {sizes.length > 1 && (
            <div>
              <h3 className="explore-sub">Por talla</h3>
              <p className="explore-note">La talla publicada es la real de cada prenda.</p>
              <ul className="size-list" data-reveal-stagger>
                {sizes.map(({ size, count }, i) => (
                  <li key={size} style={{ '--i': i }}>
                    <Link to={`/catalogo?talla=${encodeURIComponent(size)}`} className="size-chip">
                      <span className="size-label">{size}</span>
                      <span className="size-count tnum">{count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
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
  // Available pieces on offer, biggest discounts first.
  const offers = useMemo(
    () => items.filter((i) => i.offer && i.status === 'available').sort((a, b) => b.offer.percentOff - a.offer.percentOff),
    [items],
  )
  useReveal([loading, dropData.pieces.length, categories.length, sold.length, offers.length])
  const sizes = useMemo(() => sizeCounts(items), [items])
  const counts = useMemo(() => items.reduce((acc, i) => ({ ...acc, [i.category]: (acc[i.category] || 0) + 1 }), {}), [items])

  return (
    <>
      <Hero whatsappUrl={config?.whatsappUrl} />
      <TrustBar />
      <Drop data={dropData} loading={loading} error={error} reload={reload} />
      <Offers items={offers} />
      <Explore categories={categories} counts={counts} sizes={sizes} loading={loading} total={items.length} />
      <Suspense fallback={<section className="scene" aria-hidden="true" />}>
        <HangerScene piece={dropData.pieces.find((p) => p.status === 'available')} cta={campaign.cta} whatsappUrl={config?.whatsappUrl} />
      </Suspense>
      <Proof brands={brands} sold={sold} />
      <Help />
      <NextDrop items={items} whatsappUrl={config?.whatsappUrl} instagramHandle={config?.instagramHandle} />
    </>
  )
}
