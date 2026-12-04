import { useEffect } from 'react'

const BASE = 'AVARI'
// Gives each page its own title and description (search results, shared links).
export function useTitle(title, description) {
  useEffect(() => {
    document.title = title ? `${title} · ${BASE}` : `${BASE} · Ropa de marca de segunda mano en Nicaragua`
    if (description) document.querySelector('meta[name="description"]')?.setAttribute('content', description)
  }, [title, description])
}
