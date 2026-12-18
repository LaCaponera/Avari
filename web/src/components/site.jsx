import { Link, NavLink } from 'react-router-dom'
import { campaign } from '../content/home.js'
import { store } from '../content/store.js'
import { WhatsAppIcon } from './common.jsx'

// The brand wordmark. Replace web/public/brand/avari-wordmark.png (and the
// cream version used on red) with the official file; keep the 700:206 ratio
// or update the aspect-ratio in index.css (.brand img, .site-footer img).
export function SiteHeader({ config }) {
  return (
    <header className="site-header">
      <div className="wrap">
        <Link to="/" className="brand" aria-label="AVARI, inicio">
          <img src="/brand/avari-wordmark.png" alt="AVARI" width="700" height="206" />
          {/* Shown instead while the header floats over the home hero (.is-over). */}
          <img className="brand-cream" src="/brand/avari-wordmark-cream.png" alt="" width="700" height="206" aria-hidden="true" />
        </Link>
        <nav className="site-nav" aria-label="Principal">
          <Link to="/#drop" className="nav-link nav-drop">
            Último drop
          </Link>
          <NavLink to="/catalogo" end className="nav-link">
            Catálogo
          </NavLink>
          <Link to="/catalogo?ofertas=1" className="nav-link nav-offers">
            Ofertas
          </Link>
          {config?.whatsappUrl && (
            <a className="nav-link whatsapp" href={config.whatsappUrl} target="_blank" rel="noreferrer" aria-label="Escribir a AVARI por WhatsApp">
              <WhatsAppIcon size={18} />
              <span className="label">WhatsApp</span>
            </a>
          )}
        </nav>
      </div>
    </header>
  )
}

export function SiteFooter({ config }) {
  return (
    <footer className="site-footer on-red">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <img src="/brand/avari-wordmark-cream.png" alt="AVARI" width="700" height="206" loading="lazy" />
          <p>Ropa de marca de segunda mano, revisada pieza por pieza.</p>
          <p className="footer-place">
            {store.city}, {store.country}
          </p>
        </div>
        <div>
          <h2 className="footer-h">Tienda</h2>
          <ul className="footer-links">
            <li>
              <Link to="/#drop">Último drop</Link>
            </li>
            <li>
              <Link to="/catalogo">Catálogo</Link>
            </li>
            <li>
              <Link to="/catalogo?ofertas=1">Ofertas</Link>
            </li>
            <li>
              <Link to="/#preguntas">Preguntas frecuentes</Link>
            </li>
          </ul>
        </div>
        <div>
          <h2 className="footer-h">Entregas</h2>
          <ul className="footer-text">
            <li>Gratis en el parque de Jinotepe</li>
            <li>Envíos a toda Nicaragua por Cargotrans</li>
            <li>Envíos a Costa Rica</li>
          </ul>
        </div>
        <div>
          <h2 className="footer-h">Pagos</h2>
          <ul className="footer-text">
            {store.payments.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="footer-h">Contacto</h2>
          <ul className="footer-links">
            {config?.whatsappUrl && (
              <li>
                <a href={config.whatsappUrl} target="_blank" rel="noreferrer">
                  WhatsApp
                </a>
              </li>
            )}
            {config?.instagramHandle && (
              <li>
                <a href={`https://instagram.com/${config.instagramHandle}`} target="_blank" rel="noreferrer">
                  Instagram @{config.instagramHandle}
                </a>
              </li>
            )}
          </ul>
        </div>
        <div className="footer-note">
          <span>
            {campaign.credit.url ? (
              <a href={campaign.credit.url} target="_blank" rel="noreferrer">
                {campaign.credit.text}
              </a>
            ) : (
              campaign.credit.text
            )}
            . {campaign.credit.note}
          </span>
          <span>Precios en córdobas (C$). Sin cambios ni devoluciones: cada prenda es única.</span>
        </div>
      </div>
    </footer>
  )
}
