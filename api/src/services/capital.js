// The owner's capital: how much money the store has, and how it moved.
//
// He says once "today I have C$X (and C$Y saved apart)": a 'start' move.
// From then on the cash moves by itself with what he already records:
//   + a garment sold (what the customer paid)
//   + an outside sale: its gross profit (amount − its cost)
//   − a bale bought, − the own cost of a garment added (not in a bale),
//   − an expense
// and by hand: money in, money out for himself, to/from savings, and
// "I counted the cash" (an adjustment for the difference).
//
// Only what happens after the start counts: what came before is already in
// the amount he typed. Something dated the same day counts when it was
// recorded after the start. A new 'start' begins again from scratch.
import { localDay, loadFinanceData } from './finance.js';
import * as Money from '../repos/money.js';

const DAY_MS = 86_400_000;
const MANUAL_LABELS = {
  in: 'Puse plata',
  out: 'Saqué para mí',
  save: 'Pasé al ahorro',
  unsave: 'Saqué del ahorro',
  adjust: 'Conté la caja',
};

const EXPENSE_LABELS = { transporte: 'transporte', lavado: 'lavado', envio: 'envío', empaque: 'empaque', publicidad: 'publicidad', otro: 'otro' };

const addDays = (ymd, n) => new Date(Date.parse(`${ymd}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

export function computeCapital({ items, purchases, expenses, outsideSales }, moves, { today = localDay(Date.now()), days = 60 } = {}) {
  const starts = moves.filter((m) => m.kind === 'start');
  const start = starts[starts.length - 1]; // moves come ordered by day, then by when they were recorded
  if (!start) return { started: false };

  const startAt = new Date(start.createdAt).getTime();
  // Counts if after the start day, or the same day but recorded after it.
  const after = (day, recordedAt) => day > start.movedOn || (day === start.movedOn && new Date(recordedAt).getTime() > startAt);

  const events = [];
  const push = (e) => after(e.day, e.at) && events.push(e);
  for (const it of items) {
    if (it.status === 'sold' && it.soldAt) {
      push({ day: localDay(it.soldAt), at: it.soldAt, kind: 'sale', label: `Venta ${it.ref} ${it.title}`.trim(), amount: it.soldPriceCordobas ?? it.priceCordobas });
    }
    if (!it.purchaseId && it.costCordobas) {
      push({ day: localDay(it.createdAt), at: it.createdAt, kind: 'piece', label: `Costo ${it.ref} ${it.title}`.trim(), amount: -it.costCordobas });
    }
  }
  for (const o of outsideSales) {
    const net = o.amountCordobas - (o.costCordobas ?? 0);
    if (net) push({ day: o.soldOn, at: o.createdAt, kind: 'outside', label: `Venta fuera: ${o.description}`, amount: net });
  }
  for (const p of purchases) if (p.costCordobas) push({ day: p.purchasedOn, at: p.createdAt, kind: 'bale', label: `Paca ${p.name}`, amount: -p.costCordobas });
  for (const e of expenses) push({ day: e.spentOn, at: e.createdAt, kind: 'expense', label: `Gasto${e.kind ? ` de ${EXPENSE_LABELS[e.kind] || e.kind}` : ''}${e.note ? `: ${e.note}` : ''}`, amount: -e.amountCordobas });
  for (const m of moves) {
    if (m.kind === 'start' || !after(m.movedOn, m.createdAt)) continue;
    const cash = { in: m.amountCordobas, out: -m.amountCordobas, save: -m.amountCordobas, unsave: m.amountCordobas, adjust: m.amountCordobas }[m.kind];
    const saved = { save: m.amountCordobas, unsave: -m.amountCordobas }[m.kind] || 0;
    events.push({ day: m.movedOn, at: m.createdAt, kind: m.kind, label: m.note ? `${MANUAL_LABELS[m.kind]}: ${m.note}` : MANUAL_LABELS[m.kind], amount: cash, saved, moveId: m.id });
  }
  events.sort((a, b) => (a.day === b.day ? new Date(a.at) - new Date(b.at) : a.day < b.day ? -1 : 1));

  let available = start.amountCordobas;
  let saved = start.savedCordobas ?? 0;
  const byDay = new Map();
  const totals = { inCordobas: 0, outCordobas: 0 }; // this month
  const month = today.slice(0, 7);
  for (const e of events) {
    available += e.amount;
    saved += e.saved || 0;
    e.balance = available;
    e.savedAfter = saved;
    byDay.set(e.day, { available, saved });
    if (e.day.slice(0, 7) === month && !['save', 'unsave'].includes(e.kind)) {
      if (e.amount > 0) totals.inCordobas += e.amount;
      else totals.outCordobas -= e.amount;
    }
  }

  // One point per day for the chart (the last `days` days, or since the start).
  const first = start.movedOn > addDays(today, -(days - 1)) ? start.movedOn : addDays(today, -(days - 1));
  const series = [];
  let last = { available: start.amountCordobas, saved: start.savedCordobas ?? 0 };
  for (const e of events) if (e.day < first) last = { available: e.balance, saved: e.savedAfter };
  for (let d = first; d <= today; d = addDays(d, 1)) {
    if (byDay.has(d)) last = byDay.get(d);
    series.push({ day: d, availableCordobas: last.available, savedCordobas: last.saved });
  }

  return {
    started: true,
    start: { id: start.id, day: start.movedOn, amountCordobas: start.amountCordobas, savedCordobas: start.savedCordobas ?? 0 },
    availableCordobas: available,
    savedCordobas: saved,
    totalCordobas: available + saved,
    month: { month, ...totals, netCordobas: totals.inCordobas - totals.outCordobas },
    series,
    // Newest first; manual moves carry their id so they can be undone.
    movements: events
      .slice(-80)
      .reverse()
      .map((e) => ({ day: e.day, kind: e.kind, label: e.label, amountCordobas: e.amount, savedChangeCordobas: e.saved || 0, balanceCordobas: e.balance, moveId: e.moveId || null })),
  };
}

export async function loadCapital(storeId) {
  const [data, moves] = await Promise.all([loadFinanceData(storeId), Money.listMoves(storeId)]);
  return computeCapital(data, moves);
}
