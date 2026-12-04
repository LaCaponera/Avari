import { useEffect } from 'react'

// Section entrances: elements marked data-reveal fade and rise once, the first
// time they enter the screen. Children of data-reveal-stagger follow one after
// another. Nothing is hidden until this runs (no script, nothing hidden) and
// nothing moves with reduced motion. The hero, prices and buttons are never
// marked: they are visible on the first paint.
export function useReveal(deps = []) {
  useEffect(() => {
    const root = document.documentElement
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return undefined
    const nodes = [...document.querySelectorAll('[data-reveal]:not(.is-in), [data-reveal-stagger]:not(.is-in)')]
    // Anything already on screen shows at once, without a delay.
    const vh = window.innerHeight
    nodes.forEach((n) => {
      if (n.getBoundingClientRect().top < vh * 0.9) n.classList.add('is-in')
    })
    root.classList.add('reveal-ready')
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return
          e.target.classList.add('is-in')
          io.unobserve(e.target)
        })
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.08 },
    )
    nodes.filter((n) => !n.classList.contains('is-in')).forEach((n) => io.observe(n))
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
