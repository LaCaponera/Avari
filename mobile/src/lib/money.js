// Money and periods for the finance panel. Pure functions (unit tested).

// C$1,234 · negative values keep the sign: −C$300
export function cordobas(n) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  const abs = Math.round(Math.abs(n)).toLocaleString('en-US');
  return n < 0 ? `−C$${abs}` : `C$${abs}`;
}

export function percent(n) {
  if (n === null || n === undefined) return '—';
  return `${Number.isInteger(n) ? n : n.toFixed(1)}%`;
}

// What the owner types: "1,250", "C$ 300", "300.00" → 300 (whole córdobas).
export function parseAmount(text) {
  const clean = String(text ?? '')
    .replace(/[^\d.,]/g, '')
    .replace(/,/g, '');
  if (!clean) return null;
  const n = Math.round(Number(clean));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const lastDay = (y, m) => new Date(y, m + 1, 0).getDate();

export const PERIODS = [
  { key: 'month', label: 'Este mes' },
  { key: 'last', label: 'Mes pasado' },
  { key: '3m', label: '3 meses' },
  { key: 'year', label: 'Este año' },
  { key: '12m', label: '12 meses' },
];

// Calendar days in the phone's local time (the store's time zone).
export function periodRange(key, now = new Date()) {
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = ymd(now);
  switch (key) {
    case 'last': {
      const d = new Date(y, m - 1, 1);
      return { from: ymd(d), to: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(lastDay(d.getFullYear(), d.getMonth()))}` };
    }
    case '3m':
      return { from: ymd(new Date(y, m - 2, 1)), to: today };
    case 'year':
      return { from: `${y}-01-01`, to: today };
    case 'today':
      return { from: today, to: today };
    case '12m':
      return { from: ymd(new Date(y, m - 11, 1)), to: today };
    default:
      return { from: `${y}-${pad(m + 1)}-01`, to: today };
  }
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const monthShort = (ym) => MONTHS[Number(ym.slice(5, 7)) - 1];

// "2026-12-05" → "5 dic"
export function dayLabel(ymdText) {
  if (!ymdText) return '';
  const [, m, d] = ymdText.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

// Offer end dates offered as one-tap choices → 'YYYY-MM-DD' (last day).
export function offerEndDay(days, now = new Date()) {
  if (!days) return null;
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days - 1);
  return ymd(d);
}

// Price after a percentage off, as the server computes it.
export const discounted = (price, pct) => Math.round(price * (1 - pct / 100));

// An instant (ISO string) → the phone's local calendar day 'YYYY-MM-DD'.
// Offers end at 23:59 local, which is already the next day in UTC.
export function localDayOf(iso) {
  if (!iso) return null;
  return ymd(new Date(iso));
}

// Today and yesterday on the phone, and what the owner types as a date:
// "15/1/2026", "15-01-26" → '2026-01-15' (null if it is not a real day).
export const todayYmd = (now = new Date()) => ymd(now);
export const yesterdayYmd = (now = new Date()) => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
export function parseDayText(text) {
  const m = String(text || '').trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (!m) return null;
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const d = new Date(year, Number(m[2]) - 1, Number(m[1]));
  if (d.getFullYear() !== year || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[1])) return null;
  return ymd(d);
}
