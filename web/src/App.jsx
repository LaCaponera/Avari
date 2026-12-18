import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation, useParams, Navigate } from 'react-router-dom'
import { api } from './api.js'
import { useApi } from './useApi.js'
import { SiteFooter, SiteHeader } from './components/site.jsx'
import HomePage from './pages/HomePage.jsx'
import CatalogPage from './pages/CatalogPage.jsx'
import ItemPage from './pages/ItemPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import { WhatsAppIcon } from './components/common.jsx'
import { trackOutboundClicks, trackPage } from './lib/track.js'

// Pages most visitors never open load on demand.
const ReservePage = lazy(() => import('./pages/ReservePage.jsx'))
const OrderPage = lazy(() => import('./pages/OrderPage.jsx'))
const AdminPage = lazy(() => import('./pages/AdminPage.jsx'))

// Phones: WhatsApp one tap away on browsing pages. The garment page has its
// own bar; checkout, order and admin pages stay uncluttered.
function FloatingWhatsApp({ url }) {
  const { pathname } = useLocation()
  if (!url || /^\/(p|pedido|admin)(\/|$)/.test(pathname)) return null
  return (
    <a className="fab-whatsapp" href={url} target="_blank" rel="noreferrer" aria-label="Escribir a AVARI por WhatsApp">
      <WhatsAppIcon size={26} />
    </a>
  )
}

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

// Counts pages and WhatsApp/Instagram taps for the owner (lib/track.js).
function Analytics() {
  const { pathname } = useLocation()
  useEffect(() => trackOutboundClicks(), [])
  useEffect(() => {
    trackPage(pathname)
  }, [pathname])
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
      <Analytics />
      <SiteHeader config={config} />
      <main id="contenido" className="site-main" tabIndex={-1}>
        <Suspense fallback={<div className="page wrap page-loading" aria-busy="true" />}>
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
        </Suspense>
      </main>
      <SiteFooter config={config} />
      <FloatingWhatsApp url={config?.whatsappUrl} />
    </div>
  )
}
