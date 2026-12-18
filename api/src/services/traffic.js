// "Sitio web" card of the finance panel: visits and WhatsApp taps from the
// counters, reservations from the orders themselves, in the same period.
import { db } from '../db/index.js';
import * as Stats from '../repos/siteStats.js';
import { STORE_UTC_OFFSET_MINUTES } from './finance.js';

// Bots, link previews and uptime checkers are not people.
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|curl|wget|python|headless|lighthouse|pingdom|uptime|cron/i;
export const isBot = (userAgent) => !userAgent || BOT.test(userAgent);

const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null);

// Local day bounds → UTC instants (the store is UTC-6 all year).
function bounds({ from, to }) {
  const shift = -STORE_UTC_OFFSET_MINUTES * 60_000;
  const start = new Date(Date.parse(`${from}T00:00:00Z`) + shift);
  const end = new Date(Date.parse(`${to}T00:00:00Z`) + 86_400_000 + shift);
  return [start, end];
}

export async function loadTraffic(storeId, period) {
  const [start, end] = bounds(period);
  const [totals, days, top, orders] = await Promise.all([
    Stats.totals(storeId, period),
    Stats.byDay(storeId, period),
    Stats.topItems(storeId, period),
    db().query(
      `SELECT count(*)::int AS created,
              count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
              count(*) FILTER (WHERE status = 'pending')::int AS pending,
              count(*) FILTER (WHERE status = 'cancelled' AND cancel_reason = 'expired')::int AS expired,
              count(*) FILTER (WHERE status = 'cancelled' AND cancel_reason = 'owner')::int AS released
         FROM orders WHERE store_id = $1 AND created_at >= $2 AND created_at < $3`,
      [storeId, start, end],
    ),
  ]);
  const visits = totals.visit || 0;
  const whatsapp = totals.whatsapp || 0;
  const reservations = orders.rows[0];
  const perDay = new Map();
  for (const r of days) {
    const d = perDay.get(r.day) || { day: r.day, visits: 0, whatsapp: 0 };
    d[r.kind === 'visit' ? 'visits' : 'whatsapp'] = r.n;
    perDay.set(r.day, d);
  }
  return {
    period,
    visits,
    pageViews: totals.view || 0,
    whatsapp,
    instagram: totals.instagram || 0,
    reservations,
    rates: {
      whatsappPerVisitPct: pct(whatsapp, visits),
      reservationsPerVisitPct: pct(reservations.created, visits),
      confirmedPct: pct(reservations.confirmed, reservations.created),
      expiredPct: pct(reservations.expired, reservations.created),
    },
    topItems: top.map((t) => ({ ref: t.ref, title: [t.garment, t.brand].filter(Boolean).join(' '), status: t.status, views: t.views, whatsapp: t.whatsapp })),
    byDay: [...perDay.values()],
  };
}
