import { useEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

// Static composition used before the 3D loads, with reduced motion, and when
// WebGL is unavailable.
const STILL = '/three/hanger-still.webp'

const STEPS = [
  { title: 'Elegí la pieza', text: 'Cada prenda lleva su referencia AV en la etiqueta y existe una sola vez.' },
  { title: 'Consultá o apartá', text: 'Escribí a AVARI por WhatsApp con la referencia, o tocá Apartar en la página de la prenda.' },
  { title: 'Pagá y retirá', text: 'Transferencia, depósito o efectivo al retirar. AVARI confirma el pago y coordina la entrega.' },
]

function webglAvailable() {
  try {
    const c = document.createElement('canvas')
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

// The steel hanger section between the drop and the categories. The section is
// taller than the screen and its stage is sticky: while it passes, the hanger
// turns once and the tag flips to show the lead piece. Plain scroll, no
// scroll-jacking; it reverses on the way back.
export default function HangerFeature({ piece }) {
  const sectionRef = useRef(null)
  const hostRef = useRef(null)
  const probeRef = useRef(null)
  const [live, setLive] = useState(false)
  // -1: static (all steps shown). 0..2: the step lit by the scroll.
  const [step, setStep] = useState(-1)
  const pieceKey = piece ? `${piece.ref}|${piece.priceLabel}|${piece.size}` : ''
  const pieceRef = useRef(piece)
  useEffect(() => {
    pieceRef.current = piece
  })

  useEffect(() => {
    const host = hostRef.current
    const section = sectionRef.current
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reduce.matches || !webglAvailable()) return undefined

    let stage = null
    let cancelled = false
    let visible = false
    let trigger = null
    let observer = null
    let resizeObserver = null
    let target = 0
    let current = 0
    let pointerTarget = 0
    let pointer = 0
    let idleHandle = 0
    let lastStep = -2

    const tick = (time) => {
      current += (target - current) * 0.1
      if (Math.abs(target - current) < 0.0005) current = target
      pointer += (pointerTarget - pointer) * 0.06
      stage.setProgress(current)
      stage.setPointer(pointer)
      stage.render(time)
    }
    const run = () => visible && stage && gsap.ticker.add(tick)
    const stop = () => gsap.ticker.remove(tick)
    const onPointer = (e) => {
      pointerTarget = (e.clientX / window.innerWidth - 0.5) * 2
    }
    const lightStep = (p) => {
      const s = Math.min(2, Math.floor(p * 3.2))
      if (s !== lastStep) {
        lastStep = s
        setStep(s)
      }
    }

    async function start() {
      const { createStage } = await import('../three/hanger.js')
      if (cancelled) return
      try {
        stage = await createStage({ host, probe: probeRef.current, piece: pieceRef.current, mode: 'feature', finish: 'steel' })
      } catch {
        return // keep the still image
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
          lightStep(self.progress)
        },
      })
      target = trigger.progress
      current = target
      lightStep(target)
      observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting
        if (visible) run()
        else stop()
      })
      observer.observe(section)
      resizeObserver = new ResizeObserver(() => stage?.resize())
      resizeObserver.observe(host)
      if (window.matchMedia('(pointer: fine)').matches) window.addEventListener('pointermove', onPointer, { passive: true })
      setLive(true)
    }

    // Load the 3D only when the section is about to enter, after the page is idle.
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        near.disconnect()
        idleHandle = (window.requestIdleCallback || ((cb) => setTimeout(cb, 120)))(start, { timeout: 800 })
      },
      { rootMargin: '600px 0px' },
    )
    near.observe(section)

    const onReduce = (e) => {
      if (e.matches) {
        stop()
        setLive(false)
        setStep(-1)
        stage?.dispose()
        stage = null
      }
    }
    reduce.addEventListener('change', onReduce)

    return () => {
      cancelled = true
      near.disconnect()
      ;(window.cancelIdleCallback || clearTimeout)(idleHandle)
      reduce.removeEventListener('change', onReduce)
      window.removeEventListener('pointermove', onPointer)
      stop()
      trigger?.kill()
      observer?.disconnect()
      resizeObserver?.disconnect()
      stage?.dispose()
      setLive(false)
    }
    // Rebuild only when the piece shown on the tag changes.
  }, [pieceKey])

  return (
    <section ref={sectionRef} className={`feature${live ? ' is-live' : ''}`} aria-labelledby="feature-title">
      <div className="feature-sticky">
        <div className="feature-stage" ref={hostRef} aria-hidden="true">
          <div className="feature-rail" />
          <div className="stage-probe feature-probe" ref={probeRef} />
          <img className="stage-still feature-still" src={STILL} alt="" width="600" height="460" loading="lazy" decoding="async" />
        </div>
        <div className="feature-copy" data-reveal>
          <p className="eyebrow">Cómo comprar</p>
          <h2 id="feature-title" className="feature-title">
            Una pieza, <em>una sola vez.</em>
          </h2>
          <ol className="feature-steps">
            {STEPS.map((s, i) => (
              <li key={s.title} className={step === -1 || step >= i ? 'is-on' : undefined} aria-current={step === i ? 'step' : undefined}>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
