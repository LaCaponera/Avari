import { useEffect } from 'react'
import { Route, Routes, useLocation, useParams, Navigate } from 'react-router-dom'
import { api } from './api.js'
import { useApi } from './useApi.js'
import { SiteFooter, SiteHeader } from './components/site.jsx'
import HomePage from './pages/HomePage.jsx'
import CatalogPage from './pages/CatalogPage.jsx'
import ItemPage from './pages/ItemPage.jsx'
import ReservePage from './pages/ReservePage.jsx'
import OrderPage from './pages/OrderPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import AdminPage from './pages/AdminPage.jsx'

// New page: start at the top. Link to "/#drop": scroll to that section once it
// is on the page (the home renders it immediately, even while loading).
function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0)
      return
    }
    const id = decodeURIComponent(hash.slice(1))
    let tries = 0
    const timer = setInterval(() => {
      const el = document.getElementById(id)
      if (el || ++tries > 20) {
        clearInterval(timer)
        el?.scrollIntoView({ block: 'start' })
      }
    }, 50)
    return () => clearInterval(timer)
  }, [pathname, hash])
  return null
}

// Old links shared before the redesign (/c/elegante) keep working.
function LegacyCategory() {
  const { category } = useParams()
  return <Navigate to={`/catalogo/${category}`} replace />
}

export default function App() {
  const { data: config } = useApi(() => api.config(), [])
  const categories = config?.categories || []

  return (
    <div className="app">
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <ScrollManager />
      <SiteHeader config={config} />
      <main id="contenido" className="site-main" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<HomePage categories={categories} config={config} />} />
          <Route path="/catalogo" element={<CatalogPage categories={categories} />} />
          <Route path="/catalogo/:category" element={<CatalogPage categories={categories} />} />
          <Route path="/c/:category" element={<LegacyCategory />} />
          <Route path="/p/:ref" element={<ItemPage />} />
          <Route path="/p/:ref/apartar" element={<ReservePage />} />
          <Route path="/pedido/:code" element={<OrderPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <SiteFooter config={config} />
    </div>
  )
}
