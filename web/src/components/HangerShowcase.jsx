import { useEffect, useRef } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { WhatsAppIcon } from './common.jsx'

gsap.registerPlugin(ScrollTrigger)

// Option C from the Figma file: the steel hanger in a studio panel, with the
// lead piece of the drop on two tag callouts and the headline over the empty
// lower part of the panel. On scroll the render settles (1.08 to 1) and the
// callouts come in one by one; with reduced motion it is static.
export default function HangerShowcase({ piece, headline, lede, cta, whatsappUrl }) {
  const mediaRef = useRef(null)

  useEffect(() => {
    const media = mediaRef.current
    if (!media || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const img = media.querySelector('img')
    const tween = gsap.fromTo(
      img,
      { scale: 1.08, yPercent: 3 },
      { scale: 1, yPercent: 0, ease: 'none', scrollTrigger: { trigger: media, start: 'top bottom', end: 'center center', scrub: 0.6 } },
    )
    return () => {
      tween.scrollTrigger?.kill()
      tween.kill()
    }
  }, [])

  const [lineA, lineB] = headline.split(/,\s*/)
  return (
    <section className="showcase" aria-labelledby="showcase-title">
      <div className="wrap">
        <div className="showcase-panel">
          <div className="showcase-media" ref={mediaRef}>
            <picture>
              <source media="(max-width: 640px)" srcSet="/feature/hanger-steel-900.webp" />
              <img src="/feature/hanger-steel-1536.webp" width="1536" height="1024" alt="" loading="lazy" decoding="async" />
            </picture>
            {piece && (
              <ul className="showcase-callouts" aria-label={`Pieza destacada del drop: ${piece.ref}`} data-reveal-stagger>
                <li style={{ '--i': 0 }}>
                  <span className="callout-label">Ref</span>
                  <span className="callout-value">{piece.ref}</span>
                </li>
                <li style={{ '--i': 1 }}>
                  <span className="callout-label">Talla · Precio</span>
                  <span className="callout-value">
                    {piece.size} · {piece.priceLabel}
                  </span>
                </li>
              </ul>
            )}
          </div>
          <div className="showcase-copy" data-reveal>
            <h2 id="showcase-title" className="showcase-title">
              {lineA}, {lineB}
            </h2>
            <p className="showcase-lede">{lede}</p>
            <div className="showcase-actions">
              <a href="#drop" className="btn">
                {cta}
                <svg className="arrow" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                  <path d="M8 2.5v10.5M3.5 8.5 8 13l4.5-4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
                </svg>
              </a>
              {whatsappUrl && (
                <a href={whatsappUrl} className="btn btn-secondary showcase-wa" target="_blank" rel="noreferrer">
                  <WhatsAppIcon size={18} />
                  Consultar por WhatsApp
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
