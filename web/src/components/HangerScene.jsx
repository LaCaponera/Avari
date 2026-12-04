import { useEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { WhatsAppIcon } from './common.jsx'

gsap.registerPlugin(ScrollTrigger)

// The full-screen steel hanger chapter. The section is several screens tall and
// its stage is sticky; the scroll plays the story and reverses it. Plain
// scroll, no scroll-jacking. The 3D (three/hangerSteel.js) loads only when the
// section is near; until then, and with reduced motion or without WebGL, a
// still render and all the text are shown.
const STILL = '/feature/hanger-steel-1536.webp'

const BEATS = [
  { from: 0, eyebrow: 'Cómo trabajamos', title: 'Cada prenda pasa por nuestras manos.', text: 'Una por una, antes de que llegue a la tienda.' },
  { from: 0.16, eyebrow: 'Primero', title: 'Verificamos que sea auténtica.', text: 'Si no podemos confirmar que es original, no se publica.' },
  {
    from: 0.44,
    eyebrow: 'Después',
    title: 'La lavamos y la revisamos pieza por pieza.',
    text: 'Y le ponemos su etiqueta: una referencia, una talla, un precio.',
  },
  { from: 0.72, eyebrow: 'Al final', title: 'Cuelga aquí una sola vez.', text: 'Cuando se va, se fue.', cta: true },
]

function webglAvailable() {
  try {
    const c = document.createElement('canvas')
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

function beatAt(p) {
  let i = 0
  BEATS.forEach((b, k) => {
    if (p >= b.from) i = k
  })
  return i
}

export default function HangerScene({ piece, cta, whatsappUrl }) {
  const sectionRef = useRef(null)
  const hostRef = useRef(null)
  // static | loading | live. Decided once on mount: reduced motion or no WebGL keeps it static.
  const [mode, setMode] = useState(() => (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && webglAvailable() ? 'loading' : 'static'))
  const [beat, setBeat] = useState(0)
  const pieceKey = piece ? `${piece.ref}|${piece.priceLabel}|${piece.size}` : ''
  const pieceRef = useRef(piece)
  useEffect(() => {
    pieceRef.current = piece
  })

  useEffect(() => {
    const section = sectionRef.current
    const host = hostRef.current
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reduce.matches || !webglAvailable()) return undefined

    let stage = null
    let cancelled = false
    let visible = false
    let trigger = null
    let io = null
    let ro = null
    let target = 0
    let current = 0
    let pointerTarget = 0
    let pointer = 0
    let lastBeat = -1

    const tick = (time) => {
      current += (target - current) * 0.09
      if (Math.abs(target - current) < 0.0002) current = target
      pointer += (pointerTarget - pointer) * 0.05
      stage.setProgress(current)
      stage.setPointer(pointer)
      stage.render(time)
      const b = beatAt(current)
      if (b !== lastBeat) {
        lastBeat = b
        setBeat(b)
      }
      section.style.setProperty('--scene-p', current.toFixed(4))
    }
    const run = () => visible && stage && gsap.ticker.add(tick)
    const stop = () => gsap.ticker.remove(tick)
    const onPointer = (e) => {
      pointerTarget = (e.clientX / window.innerWidth - 0.5) * 2
    }

    async function start() {
      const { createSteelStage } = await import('../three/hangerSteel.js')
      if (cancelled) return
      try {
        stage = await createSteelStage({ host, piece: pieceRef.current })
      } catch {
        setMode('static')
        return
      }
      if (cancelled) {
        stage.dispose()
        return
      }
      const header = document.querySelector('.site-header')
      trigger = ScrollTrigger.create({
        trigger: section,
        start: () => `top ${header ? header.offsetHeight : 0}px`,
        end: 'bottom bottom',
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          target = self.progress
        },
      })
      target = trigger.progress
      current = target
      io = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting
        if (visible) run()
        else stop()
      })
      io.observe(section)
      ro = new ResizeObserver(() => stage?.resize())
      ro.observe(host)
      if (window.matchMedia('(pointer: fine)').matches) window.addEventListener('pointermove', onPointer, { passive: true })
      setMode('live')
    }

    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        near.disconnect()
        start()
      },
      { rootMargin: '900px 0px' },
    )
    near.observe(section)

    const onReduce = (e) => {
      if (!e.matches) return
      stop()
      stage?.dispose()
      stage = null
      setMode('static')
    }
    reduce.addEventListener('change', onReduce)

    return () => {
      cancelled = true
      near.disconnect()
      reduce.removeEventListener('change', onReduce)
      window.removeEventListener('pointermove', onPointer)
      stop()
      trigger?.kill()
      io?.disconnect()
      ro?.disconnect()
      stage?.dispose()
    }
    // Rebuild only when the piece on the tag changes.
  }, [pieceKey])

  const animated = mode !== 'static'
  return (
    <section ref={sectionRef} className={`scene scene-${mode}`} aria-labelledby="scene-title">
      <div className="scene-sticky">
        <div className="scene-stage" ref={hostRef} aria-hidden="true">
          <img className="scene-still" src={STILL} alt="" width="1536" height="1024" loading="lazy" decoding="async" />
        </div>

        <div className="wrap scene-copy">
          <h2 id="scene-title" className="visually-hidden">
            Cómo trabajamos cada prenda
          </h2>
          <ol className="scene-beats">
            {BEATS.map((b, i) => (
              <li key={b.title} className={!animated || beat === i ? 'is-on' : undefined} aria-current={animated && beat === i ? 'step' : undefined}>
                <p className="eyebrow">{b.eyebrow}</p>
                <p className="scene-title">{b.title}</p>
                <p className="scene-text">{b.text}</p>
                {b.cta && (
                  <div className="scene-actions">
                    <a href="#drop" className="btn">
                      {cta}
                    </a>
                    {whatsappUrl && (
                      <a href={whatsappUrl} className="btn btn-secondary" target="_blank" rel="noreferrer">
                        <WhatsAppIcon size={18} />
                        Consultar por WhatsApp
                      </a>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ol>
          {animated && (
            <div className="scene-progress" aria-hidden="true">
              <span className="tnum">0{beat + 1}</span>
              <span className="scene-bar">
                <span />
              </span>
              <span className="tnum">0{BEATS.length}</span>
            </div>
          )}
        </div>

        {piece && (
          <p className={animated ? 'visually-hidden' : 'scene-piece'}>
            En la etiqueta: <strong>{piece.ref}</strong> · {piece.brand || piece.garment} · Talla {piece.size} · {piece.priceLabel}
          </p>
        )}
      </div>
    </section>
  )
}
