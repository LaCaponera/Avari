import { NavLink, useParams } from 'react-router-dom'
import { api } from '../api.js'
import { useApi } from '../useApi.js'
import { useTitle } from '../useTitle.js'
import { ErrorState } from '../components/common.jsx'
import { isSample } from '../lib/garments.js'
import { PieceCard, PieceSkeletons } from '../components/pieces.jsx'

export default function CatalogPage({ categories = [] }) {
  const { category } = useParams()
  const { data, error, loading, reload } = useApi(() => api.items(category), [category])
  const current = categories.find((c) => c.key === category)
  const items = data?.items || []
  useTitle(current ? `${current.label}: catálogo` : 'Catálogo', `Ropa de marca de segunda mano${current ? `, categoría ${current.label.toLowerCase()}` : ''}. Precios en córdobas, una sola unidad de cada prenda.`)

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
        <NavLink to="/catalogo" end className="chip">
          Todo
        </NavLink>
        {categories.map((c) => (
          <NavLink key={c.key} to={`/catalogo/${c.key}`} className="chip">
            {c.label}
          </NavLink>
        ))}
      </nav>

      {error && <ErrorState error={error} onRetry={reload} />}
      {data && items.length === 0 && (
        <div className="state">
          <p>Por ahora no hay piezas en esta categoría. Volvé pronto.</p>
        </div>
      )}
      {(loading || items.length > 0) && (
        <ul className="pieces" aria-busy={loading || undefined}>
          {loading ? <PieceSkeletons count={8} /> : items.map((item, i) => <PieceCard key={item.ref} item={item} eager={i < 4} />)}
        </ul>
      )}
      {items.some(isSample) && (
        <p className="demo-note" style={{ marginTop: 32 }}>
          Piezas de muestra para probar la tienda, sin foto real: no son inventario.
        </p>
      )}

    </div>
  )
}
