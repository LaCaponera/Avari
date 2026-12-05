import { flushSync } from 'react-dom'

// Card → garment page: the photo of the tapped card grows into the page's
// main photo (View Transitions API). Browsers without it, or people who ask
// for less motion, get a normal navigation.
export function navigateWithPhoto(event, navigate, to) {
  if (
    !document.startViewTransition ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.button !== 0
  ) {
    return // let the <Link> do its normal job
  }
  event.preventDefault()
  const img = event.currentTarget.closest('.piece')?.querySelector('.piece-tile img')
  if (img) img.style.viewTransitionName = 'piece-photo'
  const transition = document.startViewTransition(() => flushSync(() => navigate(to)))
  transition.finished.finally(() => {
    if (img) img.style.viewTransitionName = ''
  })
}
