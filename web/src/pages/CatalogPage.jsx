import { Link, NavLink, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../api.js'
import { useApi } from '../useApi.js'
import { useTitle } from '../useTitle.js'
import { ErrorState } from '../components/common.jsx'
import { isSample } from '../lib/garments.js'
import { PieceCard, PieceSkeletons } from '../components/pieces.jsx'
import { sortSizes } from '../lib/sizes.js'

export default function CatalogPage({ categories = [] }) {
  const { category } = useParams()
  const { data, error, loading, reload } = useApi(() => api.items(category), [category])
  const current = categories.find((c) => c.key === category)
  const [params] = useSearchParams()
  const talla = params.get('talla')
  const all = data?.items || []
  // Sizes present in this category, for the size filter.
  const sizes = [...new Set(all.map((i) => i.size))].sort(sortSizes)
  const items = talla ? all.filter((i) => i.size.toLowerCase() === talla.toLowerCase()) : all
  const withTalla = (path, size) => (size ? `${path}?talla=${encodeURIComponent(size)}` : path)
  useTitle(
    current ? `${current.label}: catálogo` : 'Catálogo',
    `Ropa de marca de segunda mano${current ? `, categoría ${current.label.toLowerCase()}` : ''}. Precios en córdobas, una sola unidad de cada prenda.`,
  )

  return (
    <div className="page wrap">
      <div className="catalog-head">
        <h1 className="page-title">{current ? current.label : 'Catálogo'}</h1>
        {data && (
          <p className="section-meta">
            <strong className="tnum">{items.length}</strong> {items.length === 1 ? 'pieza' : 'piezas'}
          </p>
        )}
      </div>

      <nav className="categories" aria-label="Categorías">
        <NavLink to={withTalla('/catalogo', talla)} end className="chip">
          Todo
        </NavLink>
        {categories.map((c) => (
          <NavLink key={c.key} to={withTalla(`/catalogo/${c.key}`, talla)} className="chip">
            {c.label}
          </NavLink>
        ))}
      </nav>

      {sizes.length > 1 && (
        <nav className="size-filter" aria-label="Talla">
          <span className="size-filter-label">Talla</span>
          <Link to={category ? `/catalogo/${category}` : '/catalogo'} className="size-pill" aria-current={!talla ? 'true' : undefined}>
            Todas
          </Link>
          {sizes.map((s) => (
            <Link
              key={s}
              to={withTalla(category ? `/catalogo/${category}` : '/catalogo', s)}
              className="size-pill"
              aria-current={talla?.toLowerCase() === s.toLowerCase() ? 'true' : undefined}
            >
              {s}
            </Link>
          ))}
        </nav>
      )}

      {error && <ErrorState error={error} onRetry={reload} />}
      {data && items.length === 0 && (
        <div className="state">
          <p>
            {talla
              ? `Por ahora no hay piezas en talla ${talla} aquí. Probá otra talla o volvé pronto.`
              : 'Por ahora no hay piezas en esta categoría. Volvé pronto.'}
          </p>
        </div>
      )}
      {(loading || items.length > 0) && (
        <ul className="pieces" aria-busy={loading || undefined}>
          {loading ? <PieceSkeletons count={8} /> : items.map((item, i) => <PieceCard key={item.ref} item={item} eager={i < 4} />)}
        </ul>
      )}
      {items.some(isSample) && (
        <p className="demo-note" style={{ marginTop: 32 }}>
          Piezas de muestra para probar la tienda: no son inventario.
        </p>
      )}
    </div>
  )
}
