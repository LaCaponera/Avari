import { drop as dropConfig } from './home.js'

const DAY = 24 * 60 * 60 * 1000
// '2026-12-04' is read as local noon so the label never shifts a day.
const parseDate = (d) => (d ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T12:00:00` : d) : null)

// Picks the pieces of the latest drop from the live catalog.
// 1. With drop.refs set: exactly those pieces, in that order (sold ones drop out).
// 2. Otherwise: every piece uploaded within `windowDays` of the newest one
//    (one batch of uploads), topped up with the next newest to at least
//    `minPieces`, never more than `limit`.
export function selectDrop(items, config = dropConfig) {
  const { refs = [], limit = 8, windowDays = 3, minPieces = 4 } = config
  if (!items?.length) return { pieces: [], date: parseDate(config.date), curated: false }

  if (refs.length) {
    const byRef = new Map(items.map((i) => [i.ref, i]))
    const pieces = refs
      .map((r) => byRef.get(String(r).toUpperCase()))
      .filter(Boolean)
      .slice(0, limit)
    if (pieces.length) {
      const newest = Math.max(...pieces.map((p) => +new Date(p.createdAt)))
      return { pieces, date: parseDate(config.date) || new Date(newest), curated: true }
    }
  }

  const sorted = [...items].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  const newest = +new Date(sorted[0].createdAt)
  let pieces = sorted.filter((i) => newest - new Date(i.createdAt) <= windowDays * DAY)
  if (pieces.length < minPieces) pieces = sorted.slice(0, minPieces)
  return { pieces: pieces.slice(0, limit), date: parseDate(config.date) || new Date(newest), curated: false }
}

export function formatDropDate(date) {
  if (!date || Number.isNaN(+date)) return ''
  return new Intl.DateTimeFormat('es-NI', { day: 'numeric', month: 'long' }).format(date)
}
