// Website counters for the owner's finance panel ("Sitio web").
// No cookies and nothing that identifies the visitor: each event is only
// {kind, ref}, and the server adds 1 to a daily total. A "visit" is the first
// page of a browser session (sessionStorage, never sent anywhere).
// Respects Global Privacy Control and Do Not Track: then nothing is sent.

const SKIP = /^\/(admin|app)(\/|$)/ // the owner's own pages are not traffic
const ITEM = /^\/p\/([A-Za-z]{1,5}-\d{1,6})(\/|$)/i

function optedOut() {
  return navigator.globalPrivacyControl === true || navigator.doNotTrack === '1'
}

export function refFromPath(pathname) {
  return pathname.match(ITEM)?.[1]?.toUpperCase() || ''
}

export function track(kind, ref = '') {
  try {
    if (optedOut() || SKIP.test(location.pathname)) return
    const body = JSON.stringify(ref ? { kind, ref } : { kind })
    const blob = new Blob([body], { type: 'application/json' })
    if (!navigator.sendBeacon?.('/api/events', blob)) {
      fetch('/api/events', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {})
    }
  } catch {
    // counting must never break the page
  }
}

export function trackPage(pathname) {
  try {
    if (!sessionStorage.getItem('avari.visit')) {
      sessionStorage.setItem('avari.visit', '1')
      track('visit')
    }
  } catch {
    // storage blocked: count the page anyway
  }
  track('view', refFromPath(pathname))
}

// Taps on WhatsApp and Instagram links anywhere on the site. The WhatsApp
// message sent after reserving (order and reserve pages) is a notice, not a
// question, so it is not counted as a "consulta".
export function trackOutboundClicks() {
  const onClick = (e) => {
    const a = e.target.closest?.('a[href]')
    if (!a) return
    let host
    try {
      host = new URL(a.href, location.href).hostname
    } catch {
      return
    }
    const path = location.pathname
    if (/(^|\.)wa\.me$|whatsapp\.com$/.test(host)) {
      if (/^\/pedido\//.test(path) || /\/apartar\/?$/.test(path)) return
      track('whatsapp', refFromPath(path))
    } else if (/(^|\.)instagram\.com$/.test(host)) {
      track('instagram', refFromPath(path))
    }
  }
  document.addEventListener('click', onClick, { capture: true })
  return () => document.removeEventListener('click', onClick, { capture: true })
}
