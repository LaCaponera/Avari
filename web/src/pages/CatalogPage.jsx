import { Link, NavLink, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../api.js'
import { useApi } from '../useApi.js'
import { useTitle } from '../useTitle.js'
import { ErrorState } from '../components/common.jsx'
import { isSample } from '../lib/garments.js'
import { PieceCard, PieceSkeletons } from '../components/pieces.jsx'
import { sortSizes } from '../lib/sizes.js'

// Reserved pieces always go last: they cannot be bought right now.
const byStatus = (a, b) => (a.status === 'reserved') - (b.status === 'reserved')
const SORTS = {
  recientes: { label: 'Recientes', compare: (a, b) => byStatus(a, b) || (a.createdAt < b.createdAt ? 1 : -1) },
  'precio-asc': { label: 'Menor precio', compare: (a, b) => byStatus(a, b) || a.priceCordobas - b.priceCordobas },
  'precio-desc': { label: 'Mayor precio', compare: (a, b) => byStatus(a, b) || b.priceCordobas - a.priceCordobas },
}

export default function CatalogPage({ categories = [] }) {
  const { category } = useParams()
  const { data, error, loading, reload } = useApi(() => api.items(category), [category])
  const current = categories.find((c) => c.key === category)
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const talla = params.get('talla')
  const onlyOffers = params.get('ofertas') === '1'
  const marca = params.get('marca')
  const orden = SORTS[params.get('orden')] ? params.get('orden') : 'recientes'
  const all = data?.items || []
  const offerCount = all.filter((i) => i.offer).length
  const pool = onlyOffers ? all.filter((i) => i.offer) : all
  // Sizes and brands present here, for the filters.
  const sizes = [...new Set(pool.map((i) => i.size))].sort(sortSizes)
  const brands = [...new Set(pool.map((i) => i.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'))
  const items = pool
    .filter((i) => !talla || i.size.toLowerCase() === talla.toLowerCase())
    .filter((i) => !marca || i.brand === marca)
    .sort(SORTS[orden].compare)
  // Builds a catalog link keeping the other filters.
  const link = (path, { size = talla, offers = onlyOffers, brand = marca, sort = orden } = {}) => {
    const q = new URLSearchParams()
    if (size) q.set('talla', size)
    if (offers) q.set('ofertas', '1')
    if (brand) q.set('marca', brand)
    if (sort !== 'recientes') q.set('orden', sort)
    const qs = q.toString()
    return qs ? `${path}?${qs}` : path
  }
  const base = category ? `/catalogo/${category}` : '/catalogo'
  const withTalla = (path, size) => link(path, { size })
  useTitle(
    current ? `${current.label}: catálogo` : 'Catálogo',
    `Ropa de marca de segunda mano${current ? `, categoría ${current.label.toLowerCase()}` : ''}. Precios en córdobas, una sola unidad de cada prenda.`,
  )

  return (
    <div className="page wrap">
      <div className="catalog-head">
        <h1 className="page-title">
          {onlyOffers ? 'Ofertas' : current ? current.label : 'Catálogo'}
          {onlyOffers && current && <span className="page-title-sub"> · {current.label}</span>}
        </h1>
        {data && (
          <p className="section-meta">
            <strong className="tnum">{items.length}</strong> {items.length === 1 ? 'pieza' : 'piezas'}
          </p>
        )}
      </div>

      <nav className="categories" aria-label="Categorías">
        <NavLink to={link('/catalogo')} end className="chip">
          Todo
        </NavLink>
        {categories.map((c) => (
          <NavLink key={c.key} to={link(`/catalogo/${c.key}`)} className="chip">
            {c.label}
          </NavLink>
        ))}
      </nav>

      <div className="catalog-tools">
        {(offerCount > 0 || onlyOffers) && (
          <Link to={link(base, { offers: !onlyOffers })} className="size-pill offer-pill" aria-current={onlyOffers ? 'true' : undefined}>
            {onlyOffers ? 'Ver todo' : `Ofertas (${offerCount})`}
          </Link>
        )}
        {brands.length > 1 && (
          <label className="tool-select">
            <span className="visually-hidden">Marca</span>
            <select value={marca || ''} onChange={(e) => navigate(link(base, { brand: e.target.value || null }), { replace: true })}>
              <option value="">Marcas</option>
              {brands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="tool-select">
          <span className="visually-hidden">Ordenar</span>
          <select value={orden} onChange={(e) => navigate(link(base, { sort: e.target.value }), { replace: true })}>
            {Object.entries(SORTS).map(([key, s]) => (
              <option key={key} value={key}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Holds the size row's place while loading, so the grid doesn't jump. */}
      {loading && (
        <div className="size-filter" aria-hidden="true" style={{ visibility: 'hidden' }}>
          <span className="size-pill">M</span>
        </div>
      )}
      {sizes.length > 1 && (
        <nav className="size-filter" aria-label="Talla">
          <span className="size-filter-label">Talla</span>
          <Link to={link(base, { size: null })} className="size-pill" aria-current={!talla ? 'true' : undefined}>
            Todas
          </Link>
          {sizes.map((s) => (
            <Link
              key={s}
              to={withTalla(base, s)}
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
            {marca
              ? `No hay piezas de ${marca} con estos filtros.`
              : onlyOffers
              ? 'Por ahora no hay ofertas aquí. Mirá el catálogo completo o volvé pronto.'
              : talla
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
