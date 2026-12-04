import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

// The drop as a slow, endless belt. It never fights the visitor: it stops
// while the mouse is over it, while a finger or a drag is on it, while
// something inside has keyboard focus, when it is off screen, when the tab is
// hidden, and when the visitor presses pause. With reduced motion it is a
// normal horizontal list with snap.
const SPEED = { desktop: 34, phone: 26 } // px per second

export function useMarquee({ count }) {
  const trackRef = useRef(null)
  const [reduce, setReduce] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [copies, setCopies] = useState(1)
  const [userPaused, setUserPaused] = useState(false)
  const pausers = useRef(new Set())
  const pos = useRef(0)
  const loop = useRef(0)
  const auto = !reduce && count > 1

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const on = (e) => setReduce(e.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  // Enough copies to always cover the screen twice over.
  useLayoutEffect(() => {
    const track = trackRef.current
    if (!track || !auto) {
      setCopies(1)
      return undefined
    }
    const measure = () => {
      const items = track.querySelectorAll(':scope > li')
      const perCopy = items.length / Math.max(1, copies)
      if (!items.length) return
      const first = items[0]
      const lastOfSet = items[perCopy - 1]
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0
      const setWidth = lastOfSet.offsetLeft + lastOfSet.offsetWidth + gap - first.offsetLeft
      loop.current = setWidth
      const need = Math.max(2, Math.ceil((track.clientWidth * 2) / Math.max(1, setWidth)) + 1)
      if (need !== copies) setCopies(need)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(track)
    return () => ro.disconnect()
  }, [auto, count, copies])

  const pause = useCallback((why) => pausers.current.add(why), [])
  const resume = useCallback((why) => {
    pausers.current.delete(why)
    if (trackRef.current) pos.current = trackRef.current.scrollLeft
  }, [])

  useEffect(() => {
    const track = trackRef.current
    if (!track || !auto) return undefined
    let raf = 0
    let last = 0
    let touchTimer = 0
    let arrowTimer = 0
    const phone = window.matchMedia('(max-width: 640px)').matches
    const speed = phone ? SPEED.phone : SPEED.desktop

    const wrap = () => {
      const L = loop.current
      if (!L) return
      if (track.scrollLeft >= L * (copies - 1) - 1) {
        track.scrollLeft -= L
        pos.current -= L
      } else if (track.scrollLeft < 1) {
        track.scrollLeft += L
        pos.current += L
      }
    }
    const frame = (t) => {
      const dt = last ? Math.min(64, t - last) / 1000 : 0
      last = t
      if (pausers.current.size === 0 && !userPaused) {
        pos.current += speed * dt
        const L = loop.current
        if (L && pos.current >= L) pos.current -= L
        track.scrollLeft = pos.current
      }
      raf = requestAnimationFrame(frame)
    }
    pos.current = track.scrollLeft
    raf = requestAnimationFrame(frame)

    const onScroll = () => {
      if (pausers.current.size || userPaused) wrap()
    }
    const onEnter = (e) => e.pointerType === 'mouse' && pause('hover')
    const onLeave = (e) => e.pointerType === 'mouse' && resume('hover')
    const onDown = (e) => {
      if (e.pointerType !== 'mouse') {
        clearTimeout(touchTimer)
        pause('touch')
      }
    }
    const onUp = (e) => {
      if (e.pointerType !== 'mouse') touchTimer = setTimeout(() => resume('touch'), 2600)
    }
    const onFocusIn = () => pause('focus')
    const onFocusOut = (e) => !track.contains(e.relatedTarget) && resume('focus')
    const io = new IntersectionObserver(([entry]) => (entry.isIntersecting ? resume('offscreen') : pause('offscreen')))
    io.observe(track)
    const onVis = () => (document.hidden ? pause('hidden') : resume('hidden'))
    const onArrow = () => {
      clearTimeout(arrowTimer)
      pause('arrow')
      arrowTimer = setTimeout(() => resume('arrow'), 1400)
    }

    track.addEventListener('scroll', onScroll, { passive: true })
    track.addEventListener('pointerenter', onEnter)
    track.addEventListener('pointerleave', onLeave)
    track.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    track.addEventListener('focusin', onFocusIn)
    track.addEventListener('focusout', onFocusOut)
    track.addEventListener('marquee:arrow', onArrow)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(touchTimer)
      clearTimeout(arrowTimer)
      io.disconnect()
      track.removeEventListener('scroll', onScroll)
      track.removeEventListener('pointerenter', onEnter)
      track.removeEventListener('pointerleave', onLeave)
      track.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      track.removeEventListener('focusin', onFocusIn)
      track.removeEventListener('focusout', onFocusOut)
      track.removeEventListener('marquee:arrow', onArrow)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [auto, copies, userPaused, pause, resume])

  // Mouse drag (touch scrolls natively). A drag never opens the piece.
  useEffect(() => {
    const track = trackRef.current
    if (!track) return undefined
    let down = null
    let moved = false
    const onDown = (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return
      down = { x: e.clientX, left: track.scrollLeft }
      moved = false
    }
    const onMove = (e) => {
      if (!down) return
      const dx = e.clientX - down.x
      if (!moved && Math.abs(dx) > 6) {
        moved = true
        track.classList.add('is-dragging')
        pause('drag')
      }
      if (moved) track.scrollLeft = down.left - dx
    }
    const onUp = () => {
      if (!down) return
      down = null
      track.classList.remove('is-dragging')
      resume('drag')
    }
    const onClick = (e) => {
      if (moved) {
        e.preventDefault()
        e.stopPropagation()
        moved = false
      }
    }
    track.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    track.addEventListener('click', onClick, true)
    return () => {
      track.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      track.removeEventListener('click', onClick, true)
    }
  }, [pause, resume])

  const step = (dir) => {
    const track = trackRef.current
    if (!track) return
    track.dispatchEvent(new Event('marquee:arrow'))
    const card = track.querySelector(':scope > li')
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0
    const by = card ? card.offsetWidth + gap : track.clientWidth * 0.8
    track.scrollBy({ left: dir * by, behavior: reduce ? 'auto' : 'smooth' })
  }

  return { trackRef, copies: auto ? copies : 1, auto, userPaused, togglePause: () => setUserPaused((p) => !p), step }
}
