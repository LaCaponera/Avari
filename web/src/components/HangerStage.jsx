import { useEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

// Static composition used before the 3D loads, with reduced motion, and when
// WebGL is unavailable. Rendered from the same model (tools/export-hanger.mjs).
const STILL = '/three/hanger-still.webp'

function webglAvailable() {
  try {
    const c = document.createElement('canvas')
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

// The hanger hangs from the hero rail. Its pose follows the scroll through the
// hero (and reverses on the way back); it never takes over the scroll.
export default function HangerStage({ piece }) {
  const hostRef = useRef(null)
  const probeRef = useRef(null)
  const [live, setLive] = useState(false)
  const pieceKey = piece ? `${piece.ref}|${piece.priceLabel}|${piece.size}` : ''
  const pieceRef = useRef(piece)
  useEffect(() => {
    pieceRef.current = piece
  })

  useEffect(() => {
    const host = hostRef.current
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reduce.matches || !webglAvailable()) return undefined

    let stage = null
    let cancelled = false
    let visible = true
    let trigger = null
    let observer = null
    let resizeObserver = null
    let target = 0
    let current = 0
    let pointerTarget = 0
    let pointer = 0
    let idleHandle = 0

    const tick = (time) => {
      current += (target - current) * 0.12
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

    async function start() {
      const { createStage } = await import('../three/hanger.js')
      if (cancelled) return
      try {
        stage = await createStage({ host, probe: probeRef.current, piece: pieceRef.current })
      } catch {
        return // keep the still image
      }
      if (cancelled) {
        stage.dispose()
        return
      }
      const hero = host.closest('.hero') || host
      const header = document.querySelector('.site-header')
      trigger = ScrollTrigger.create({
        trigger: hero,
        start: () => `top ${header ? header.offsetHeight : 0}px`,
        end: 'bottom top',
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          target = self.progress
        },
      })
      target = trigger.progress
      current = target
      // Pause rendering while the hero is off screen.
      observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting
        if (visible) run()
        else stop()
      })
      observer.observe(hero)
      resizeObserver = new ResizeObserver(() => stage?.resize())
      resizeObserver.observe(host)
      if (window.matchMedia('(pointer: fine)').matches) window.addEventListener('pointermove', onPointer, { passive: true })
      run()
      setLive(true)
    }

    // The photo, headline and button come first; the 3D waits for an idle moment.
    const begin = () => {
      idleHandle = (window.requestIdleCallback || ((cb) => setTimeout(cb, 200)))(start, { timeout: 1500 })
    }
    if (document.readyState === 'complete') begin()
    else window.addEventListener('load', begin, { once: true })

    const onReduce = (e) => {
      if (e.matches) {
        stop()
        setLive(false)
        stage?.dispose()
        stage = null
      }
    }
    reduce.addEventListener('change', onReduce)

    return () => {
      cancelled = true
      window.removeEventListener('load', begin)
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
    <div className={`hero-stage${live ? ' is-live' : ''}`} ref={hostRef} aria-hidden="true">
      <div className="stage-probe" ref={probeRef} />
      <img className="stage-still" src={STILL} alt="" width="600" height="460" decoding="async" />
    </div>
  )
}
