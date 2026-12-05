import { useCallback, useEffect, useRef, useState } from 'react'
import { PieceMedia } from './pieces.jsx'

// Photos of one garment: a swipeable strip (native scroll-snap, so it works
// with a finger, a trackpad and the keyboard), thumbnails, and a full-screen
// viewer with zoom. Garments without photos show their illustration.

const altFor = (item, photo, i) => (photo.labelText ? `${item.title}: ${photo.labelText.toLowerCase()}` : i === 0 ? item.title : `${item.title}, foto ${i + 1}`)

export default function Gallery({ item, children }) {
  const photos = (item.photos || []).filter((p) => p.large)
  const strip = useRef(null)
  const [index, setIndex] = useState(0)
  const [viewer, setViewer] = useState(null) // index open in the viewer

  // Keep the dots/thumbnails in sync with the strip while swiping.
  const onScroll = useCallback(() => {
    const el = strip.current
    if (el) setIndex(Math.round(el.scrollLeft / el.clientWidth))
  }, [])

  const go = (i) => {
    const el = strip.current
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el?.scrollTo({ left: i * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' })
  }

  if (photos.length === 0) {
    return (
      <div className="item-photo">
        <PieceMedia item={item} size="large" eager />
        {children}
      </div>
    )
  }

  return (
    <div className="gallery">
      <div className="item-photo">
        <div className="gallery-strip" ref={strip} onScroll={onScroll} tabIndex={photos.length > 1 ? 0 : undefined} aria-label={photos.length > 1 ? `Fotos de la prenda, ${photos.length} en total` : undefined}>
          {photos.map((p, i) => (
            <button key={p.id} type="button" className="gallery-slide" onClick={() => setViewer(i)} aria-label={`Ampliar: ${altFor(item, p, i)}`}>
              <img
                src={p.large}
                alt={altFor(item, p, i)}
                loading={i === 0 ? 'eager' : 'lazy'}
                fetchPriority={i === 0 ? 'high' : undefined}
                decoding="async"
                className={i === 0 ? 'item-cover' : undefined}
              />
            </button>
          ))}
        </div>
        {children}
        {photos.length > 1 && (
          <>
            <button type="button" className="gallery-arrow prev" onClick={() => go(Math.max(index - 1, 0))} disabled={index === 0} aria-label="Foto anterior">
              ‹
            </button>
            <button type="button" className="gallery-arrow next" onClick={() => go(Math.min(index + 1, photos.length - 1))} disabled={index === photos.length - 1} aria-label="Foto siguiente">
              ›
            </button>
            <p className="gallery-count" aria-hidden="true">
              {index + 1} / {photos.length}
              {photos[index]?.labelText ? ` · ${photos[index].labelText}` : ''}
            </p>
          </>
        )}
      </div>

      {photos.length > 1 && (
        <ul className="gallery-thumbs" aria-label="Miniaturas">
          {photos.map((p, i) => (
            <li key={p.id}>
              <button type="button" onClick={() => go(i)} aria-current={i === index ? 'true' : undefined} aria-label={`Ver ${p.labelText ? p.labelText.toLowerCase() : `foto ${i + 1}`}`}>
                <img src={p.card} alt="" loading="lazy" decoding="async" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {viewer !== null && <Viewer item={item} photos={photos} start={viewer} onClose={(i) => { setViewer(null); go(i) }} />}
    </div>
  )
}

// Full-screen viewer: <dialog> gives focus trapping and Esc for free.
// Tap/click zooms to 2.2× around the pointer; pinch-zoom also works.
function Viewer({ item, photos, start, onClose }) {
  const dialog = useRef(null)
  const [i, setI] = useState(start)
  const [zoom, setZoom] = useState(null) // { x, y } in % or null

  const iRef = useRef(start)
  const closeRef = useRef(onClose)
  useEffect(() => {
    iRef.current = i
    closeRef.current = onClose
  })
  useEffect(() => {
    const d = dialog.current
    d.showModal()
    const close = () => closeRef.current(iRef.current)
    d.addEventListener('close', close)
    return () => d.removeEventListener('close', close)
  }, [])

  const move = (d) => {
    setZoom(null)
    setI((v) => Math.min(Math.max(v + d, 0), photos.length - 1))
  }

  const onKey = (e) => {
    if (e.key === 'ArrowRight') move(1)
    if (e.key === 'ArrowLeft') move(-1)
  }

  // Swipe left/right when not zoomed.
  const touch = useRef(null)
  const onTouchStart = (e) => (touch.current = e.touches.length === 1 ? e.touches[0].clientX : null)
  const onTouchEnd = (e) => {
    if (touch.current === null || zoom) return
    const dx = e.changedTouches[0].clientX - touch.current
    if (Math.abs(dx) > 50) move(dx < 0 ? 1 : -1)
    touch.current = null
  }

  const toggleZoom = (e) => {
    if (zoom) return setZoom(null)
    const r = e.currentTarget.getBoundingClientRect()
    setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 })
  }

  const photo = photos[i]
  return (
    <dialog ref={dialog} className="viewer" onKeyDown={onKey} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} aria-label={`Fotos de ${item.title}`}>
      <button type="button" className="viewer-close" onClick={() => dialog.current.close()} aria-label="Cerrar">
        ×
      </button>
      <img
        key={photo.id}
        src={photo.original || photo.large}
        alt={altFor(item, photo, i)}
        className={zoom ? 'is-zoomed' : undefined}
        style={zoom ? { transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
        onClick={toggleZoom}
      />
      {photos.length > 1 && (
        <div className="viewer-bar">
          <button type="button" onClick={() => move(-1)} disabled={i === 0} aria-label="Foto anterior">
            ‹
          </button>
          <span aria-live="polite">
            {i + 1} / {photos.length}
            {photo.labelText ? ` · ${photo.labelText}` : ''}
          </span>
          <button type="button" onClick={() => move(1)} disabled={i === photos.length - 1} aria-label="Foto siguiente">
            ›
          </button>
        </div>
      )}
      <p className="viewer-hint">{zoom ? 'Tocá para alejar' : 'Tocá la foto para acercar'}</p>
    </dialog>
  )
}
