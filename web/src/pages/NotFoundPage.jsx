import { Link } from 'react-router-dom'
import { useTitle } from '../useTitle.js'

export default function NotFoundPage() {
  useTitle('Página no encontrada')
  return (
    <div className="page wrap notfound">
      <div className="notfound-art">
        <svg viewBox="100 30 200 120" width="200" height="120" aria-hidden="true" fill="none" stroke="var(--ink)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M200 96V82c0-7 13-9 13-20a13 13 0 1 0-26 0" />
          <path d="M118 134 200 96l82 38Z" />
        </svg>
      </div>
      <h1 className="page-title">Esta percha está vacía.</h1>
      <p className="lead">No encontramos la página que buscabas. Puede que el enlace esté mal escrito.</p>
      <div>
        <Link to="/catalogo" className="btn">
          Ir al catálogo
        </Link>
      </div>
    </div>
  )
}
