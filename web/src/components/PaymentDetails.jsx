import { useState } from 'react'

// Payment details as the store wrote them in BANK_DETAILS / PICKUP_DETAILS,
// one fact per line ("LAFISE córdobas: 136009433"). Lines with a value get a
// "Copiar" button, so the customer never retypes an account number (numbers
// are copied as digits only: "8156-8257" → "81568257"). A line
// that says who the account belongs to ("… a nombre de: …") becomes the
// header. Free text without "label: value" is shown as written.
export function parseDetails(text) {
  const lines = String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  let holder = null
  const rows = []
  const notes = []
  for (const line of lines) {
    const i = line.indexOf(':')
    const label = i > 0 ? line.slice(0, i).trim() : ''
    const value = i > 0 ? line.slice(i + 1).trim() : ''
    if (!label || !value || label.length > 40) notes.push(line)
    else if (/a nombre de|titular/i.test(label) && !holder) holder = value
    else rows.push({ label, value })
  }
  return { holder, rows, notes }
}

function CopyButton({ value, label }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard blocked (old browser, no HTTPS): the value stays selectable.
    }
  }
  return (
    <button type="button" className="copy-btn" onClick={copy} aria-label={`Copiar ${label}`}>
      {copied ? 'Copiado ✓' : 'Copiar'}
    </button>
  )
}

export default function PaymentDetails({ text }) {
  const { holder, rows, notes } = parseDetails(text)
  if (!rows.length && !holder) return <p className="pre">{text}</p>
  return (
    <div className="pay-card">
      {holder && (
        <div className="pay-holder">
          <span>Todos los pagos a nombre de</span>
          <strong>{holder}</strong>
        </div>
      )}
      {rows.length > 0 && (
        <dl className="pay-rows">
          {rows.map((r) => (
            <div key={r.label + r.value}>
              <dt>{r.label}</dt>
              <dd>
                <span className="pay-value">{r.value}</span>
                <CopyButton value={/^[\d\s-]+$/.test(r.value) ? r.value.replace(/[\s-]/g, '') : r.value} label={r.label} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {notes.map((n) => (
        <p key={n} className="pay-note">
          {n}
        </p>
      ))}
    </div>
  )
}
