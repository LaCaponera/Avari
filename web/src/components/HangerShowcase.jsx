import { useEffect, useRef } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { WhatsAppIcon } from './common.jsx'

gsap.registerPlugin(ScrollTrigger)

// Option C: the steel hanger in a studio panel (Figma). The hang tag is NOT in
// the photo (it was removed from the render); it is built here, placed exactly
// where it was, so it can swing and flip. While the section is held on screen
// the scroll plays one scene: the photo settles, the two promises come in, the
// tag swings on its string and flips to show the lead piece of the drop.
// No scroll-jacking: plain scroll drives it and reverses it.
//
// Tag geometry, measured on the 1536x1024 render: top center (867.7, 485.4),
// 91 x 222 px, leaning 14.45 degrees. The CSS uses the same numbers in %.
export default function HangerShowcase({ piece, title, lede, cta, whatsappUrl }) {
  const panelRef = useRef(null)

  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return undefined
    const mm = gsap.matchMedia()
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const q = gsap.utils.selector(panel)
      const header = document.querySelector('.site-header')
      panel.classList.add('is-scene')
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: panel,
          start: () => `top ${(header ? header.offsetHeight : 0) + 16}px`,
          end: '+=130%',
          pin: true,
          scrub: 0.7,
          invalidateOnRefresh: true,
        },
      })
      tl.fromTo(q('.showcase-media img'), { scale: 1.07 }, { scale: 1, duration: 0.6 }, 0)
        .fromTo(q('.sc-callout-1'), { autoAlpha: 0, x: 18 }, { autoAlpha: 1, x: 0, duration: 0.12, ease: 'power2.out' }, 0.06)
        .fromTo(q('.sc-callout-1 .sc-lead'), { scaleX: 0 }, { scaleX: 1, duration: 0.1 }, 0.1)
        .fromTo(q('.sc-callout-2'), { autoAlpha: 0, x: 18 }, { autoAlpha: 1, x: 0, duration: 0.12, ease: 'power2.out' }, 0.18)
        .fromTo(q('.sc-callout-2 .sc-lead'), { scaleX: 0 }, { scaleX: 1, duration: 0.1 }, 0.22)
        // The tag swings on its string: a push to one side, back past rest, settle.
        .to(q('.sc-tag'), { rotate: -2, duration: 0.14, ease: 'sine.inOut' }, 0.12)
        .to(q('.sc-tag'), { rotate: -24, duration: 0.16, ease: 'sine.inOut' }, 0.26)
        .to(q('.sc-tag'), { rotate: -10, duration: 0.12, ease: 'sine.inOut' }, 0.42)
        .to(q('.sc-tag'), { rotate: -14.45, duration: 0.1, ease: 'sine.out' }, 0.54)
        // ...and turns over: the back shows the piece.
        .fromTo(q('.sc-tag-card'), { rotateY: 0 }, { rotateY: 180, duration: 0.24, ease: 'power2.inOut' }, 0.44)
        .fromTo(q('.sc-callout-3'), { autoAlpha: 0, x: 18 }, { autoAlpha: 1, x: 0, duration: 0.12, ease: 'power2.out' }, 0.68)
        .fromTo(q('.sc-callout-3 .sc-lead'), { scaleX: 0 }, { scaleX: 1, duration: 0.1 }, 0.72)
        .to({}, { duration: 0.2 }) // hold the finished frame a moment before releasing
      return () => panel.classList.remove('is-scene')
    })
    return () => mm.revert()
  }, [piece?.ref])

  return (
    <section className="showcase" aria-labelledby="showcase-title">
      <div className="wrap">
        <div className="showcase-panel" ref={panelRef}>
          <div className="showcase-media">
            <div className="sc-stage">
              <picture>
                <source media="(max-width: 640px)" srcSet="/feature/hanger-steel-notag-900.webp" />
                <img src="/feature/hanger-steel-notag-1536.webp" width="1536" height="1024" alt="" loading="lazy" decoding="async" />
              </picture>

              <div className="sc-tag" aria-hidden="true">
                <div className="sc-tag-card">
                  <div className="sc-tag-face sc-tag-front">
                    <span className="sc-grommet" />
                  </div>
                  <div className="sc-tag-face sc-tag-back">
                    <span className="sc-grommet" />
                    {piece ? (
                      <>
                        <span className="sc-tag-ref">{piece.ref}</span>
                        <span className="sc-tag-rule" />
                        <span className="sc-tag-size">Talla {piece.size}</span>
                        <span className="sc-tag-price">{piece.priceLabel}</span>
                      </>
                    ) : (
                      <span className="sc-tag-size">AVARI</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <ul className="showcase-callouts">
              <li className="sc-callout sc-callout-1">
                <span className="sc-lead" />
                <span className="callout-label">Autenticidad</span>
                <span className="callout-value">Verificada</span>
              </li>
              <li className="sc-callout sc-callout-2">
                <span className="sc-lead" />
                <span className="callout-label">Estado</span>
                <span className="callout-value">Lavada y revisada</span>
              </li>
              {piece && (
                <li className="sc-callout sc-callout-3">
                  <span className="sc-lead" />
                  <span className="callout-label">Pieza única</span>
                  <span className="callout-value">
                    {piece.ref} · {piece.size} · {piece.priceLabel}
                  </span>
                </li>
              )}
            </ul>

            <div className="showcase-copy" data-reveal>
              <h2 id="showcase-title" className="showcase-title">
                {title}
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
      </div>
    </section>
  )
}
