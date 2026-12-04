import { Link, NavLink } from 'react-router-dom'
import { campaign } from '../content/home.js'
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
        </Link>
        <nav className="site-nav" aria-label="Principal">
          <Link to="/#drop" className="nav-link">
            Último drop
          </Link>
          <NavLink to="/catalogo" className="nav-link">
            Catálogo
          </NavLink>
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
      <div className="wrap">
        <img src="/brand/avari-wordmark-cream.png" alt="AVARI" width="700" height="206" loading="lazy" />
        <p>Ropa de marca de segunda mano, desde Nicaragua.</p>
        <ul className="footer-links">
          <li>
            <Link to="/catalogo">Catálogo</Link>
          </li>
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
                Instagram
              </a>
            </li>
          )}
        </ul>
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
          <span>Precios en córdobas (C$).</span>
        </div>
      </div>
    </footer>
  )
}
