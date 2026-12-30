// Store finances: revenue, cost of what was sold, expenses, profit, bales.
//
// Two layers:
//   computeFinance(data, period)  pure function: rows in, numbers out (unit tested)
//   loadFinance(storeId, period)  reads the rows of ONE store and calls it
//
// Definitions (the same words the app shows):
//   Venta (revenue)      what customers actually paid: sold_price (haggling,
//                        offers), or the listing price for old sales without it.
//   Costo de lo vendido  the cost of each garment sold in the period:
//                          own cost if it has one; otherwise its share of the
//                          bale = (bale cost + bale expenses − own costs inside
//                          the bale) × its price ÷ total price of the bale's
//                          garments without own cost. If the bale says how
//                          many pieces it had and some are not registered
//                          yet, each missing piece counts at the average
//                          price, so early uploads don't carry the whole bale.
//   Gastos generales     expenses without a bale, paid in the period.
//   Ventas fuera         sales made outside the website and the app (or a past
//                        period summed up): their amount counts as Venta and
//                        their cost as Costo de lo vendido, on their day.
//   Ganancia (profit)    Venta − Costo de lo vendido − Gastos generales.
//   Invertido            cash spent in the period: bales bought + own costs of
//                        garments added (not in a bale) + all expenses.
//
// Money is in whole córdobas. Dates are the store's local days (Nicaragua,
// UTC−6, no daylight saving).

import { db } from '../db/index.js';
import { EFFECTIVE_PRICE } from '../repos/items.js';
import { categoryLabel } from '../repos/reference.js';

export const STORE_UTC_OFFSET_MINUTES = -6 * 60;
const DAY_MS = 86_400_000;

// Local calendar day ('YYYY-MM-DD') of an instant.
export function localDay(instant, offsetMinutes = STORE_UTC_OFFSET_MINUTES) {
  if (!instant) return null;
  return new Date(new Date(instant).getTime() + offsetMinutes * 60_000).toISOString().slice(0, 10);
}

export function defaultPeriod(now = new Date()) {
  const today = localDay(now);
  return { from: `${today.slice(0, 7)}-01`, to: today };
}

const round = (n) => Math.round(n);
const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null);
const inRange = (day, { from, to }) => day !== null && day >= from && day <= to;

function monthsEnding(toDay, count) {
  const [y, m] = toDay.split('-').map(Number);
  const out = [];
  for (let k = count - 1; k >= 0; k--) {
    const d = new Date(Date.UTC(y, m - 1 - k, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

// --- Cost allocation -------------------------------------------------------

// Returns Map(itemId → unit cost or null when unknown) and per-bale totals.
export function allocateCosts(items, purchases, expenses) {
  const unitCost = new Map();
  const lots = new Map(
    purchases.map((p) => [p.id, { ...p, expensesCordobas: 0, items: [], ownCosts: 0, weight: 0 }]),
  );
  for (const e of expenses) if (e.purchaseId && lots.has(e.purchaseId)) lots.get(e.purchaseId).expensesCordobas += e.amountCordobas;
  for (const it of items) {
    const lot = it.purchaseId ? lots.get(it.purchaseId) : null;
    if (lot) {
      lot.items.push(it);
      if (it.costCordobas !== null) lot.ownCosts += it.costCordobas;
      else lot.weight += it.priceCordobas;
    }
  }
  for (const lot of lots.values()) {
    const missing = lot.pieceCount ? Math.max(lot.pieceCount - lot.items.length, 0) : 0;
    const shared = lot.items.filter((it) => it.costCordobas === null);
    // Missing pieces stand in at the average price of the registered ones.
    if (missing > 0 && shared.length > 0) lot.weight += missing * (lot.weight / shared.length);
    lot.totalCostCordobas = lot.costCordobas + lot.expensesCordobas;
    lot.toShare = Math.max(lot.totalCostCordobas - lot.ownCosts, 0);
  }
  for (const it of items) {
    if (it.costCordobas !== null) unitCost.set(it.id, it.costCordobas);
    else if (it.purchaseId && lots.has(it.purchaseId)) {
      const lot = lots.get(it.purchaseId);
      unitCost.set(it.id, lot.weight > 0 ? (lot.toShare * it.priceCordobas) / lot.weight : 0);
    } else unitCost.set(it.id, null);
  }
  return { unitCost, lots };
}

// --- The report ------------------------------------------------------------

export function computeFinance({ items, purchases, expenses, outsideSales = [] }, period, { offsetMinutes = STORE_UTC_OFFSET_MINUTES } = {}) {
  const { unitCost, lots } = allocateCosts(items, purchases, expenses);
  const day = (t) => localDay(t, offsetMinutes);
  const finalPrice = (it) => it.soldPriceCordobas ?? it.priceCordobas;

  const sold = items.filter((it) => it.status === 'sold' && it.soldAt);
  const soldInPeriod = sold.filter((it) => inRange(day(it.soldAt), period));
  const generalExpenses = (range) => expenses.filter((e) => !e.purchaseId && inRange(e.spentOn, range));
  // Sales made outside the website and the app (or a past period summed up).
  const outsideIn = (range) => outsideSales.filter((o) => inRange(o.soldOn, range));

  function summarize(list, range) {
    let revenue = 0;
    let cost = 0;
    let unknownCost = 0;
    let discount = 0;
    let days = 0;
    for (const it of list) {
      revenue += finalPrice(it);
      const c = unitCost.get(it.id);
      if (c === null) unknownCost += 1;
      else cost += c;
      discount += Math.max(it.priceCordobas - finalPrice(it), 0);
      days += (new Date(it.soldAt) - new Date(it.createdAt)) / DAY_MS;
    }
    const overhead = range ? generalExpenses(range).reduce((s, e) => s + e.amountCordobas, 0) : 0;
    // Outside sales count in a period's totals (not in the groups by category,
    // size or brand: they have none).
    const outside = range ? outsideIn(range) : [];
    const outsideRevenue = outside.reduce((s, o) => s + o.amountCordobas, 0);
    const outsideCost = outside.reduce((s, o) => s + (o.costCordobas ?? 0), 0);
    revenue += outsideRevenue;
    cost += outsideCost;
    const profit = revenue - cost - overhead;
    return {
      revenueCordobas: round(revenue),
      costOfSalesCordobas: round(cost),
      generalExpensesCordobas: round(overhead),
      profitCordobas: round(profit),
      marginPct: pct(profit, revenue),
      soldCount: list.length,
      averageSaleCordobas: list.length ? round((revenue - outsideRevenue) / list.length) : null,
      averageDaysToSell: list.length ? Math.round((days / list.length) * 10) / 10 : null,
      discountsCordobas: round(discount),
      soldWithoutCost: unknownCost,
      outsideSalesCordobas: round(outsideRevenue),
      outsideCostCordobas: round(outsideCost),
      outsideCount: outside.length,
    };
  }

  function invested(range) {
    const bales = purchases.filter((p) => inRange(p.purchasedOn, range)).reduce((s, p) => s + p.costCordobas, 0);
    const pieces = items
      .filter((it) => !it.purchaseId && it.costCordobas !== null && inRange(day(it.createdAt), range))
      .reduce((s, it) => s + it.costCordobas, 0);
    const extra = expenses.filter((e) => inRange(e.spentOn, range)).reduce((s, e) => s + e.amountCordobas, 0);
    return { balesCordobas: bales, piecesCordobas: pieces, expensesCordobas: extra, totalCordobas: bales + pieces + extra };
  }

  // Grouped results for the period (what sells, how fast, how much it leaves).
  function groupBy(keyOf, labelOf = (k) => k) {
    const groups = new Map();
    for (const it of soldInPeriod) {
      const k = keyOf(it) || '—';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(it);
    }
    return [...groups.entries()]
      .map(([key, list]) => {
        const s = summarize(list, null);
        return {
          key,
          label: labelOf(key),
          soldCount: s.soldCount,
          revenueCordobas: s.revenueCordobas,
          profitCordobas: s.revenueCordobas - s.costOfSalesCordobas,
          averageDaysToSell: s.averageDaysToSell,
        };
      })
      .sort((a, b) => b.revenueCordobas - a.revenueCordobas);
  }

  const unsold = items.filter((it) => !it.archivedAt && (it.status === 'available' || it.status === 'reserved'));
  const unsoldKnown = unsold.filter((it) => unitCost.get(it.id) !== null);

  const months = monthsEnding(period.to, 12).map((month) => {
    const range = { from: `${month}-01`, to: `${month}-31` };
    const s = summarize(
      sold.filter((it) => inRange(day(it.soldAt), range)),
      range,
    );
    return { month, revenueCordobas: s.revenueCordobas, profitCordobas: s.profitCordobas, soldCount: s.soldCount, investedCordobas: invested(range).totalCordobas };
  });

  const bales = [...lots.values()].map((lot) => {
    const lotSold = lot.items.filter((it) => it.status === 'sold' && it.soldAt);
    const revenue = lotSold.reduce((s, it) => s + finalPrice(it), 0);
    const left = lot.items.filter((it) => !it.archivedAt && it.status !== 'sold');
    // Pieces of the bale not uploaded yet, valued at the average listing price.
    const unregistered = lot.pieceCount ? Math.max(lot.pieceCount - lot.items.length, 0) : 0;
    const avgPrice = lot.items.length ? lot.items.reduce((s, it) => s + it.priceCordobas, 0) / lot.items.length : 0;
    const leftValue = round(left.reduce((s, it) => s + it.effectivePriceCordobas, 0) + unregistered * avgPrice);
    return {
      id: lot.id,
      name: lot.name,
      supplier: lot.supplier,
      purchasedOn: lot.purchasedOn,
      costCordobas: lot.costCordobas,
      pieceCount: lot.pieceCount ?? null,
      expensesCordobas: lot.expensesCordobas,
      totalCostCordobas: lot.totalCostCordobas,
      itemCount: lot.items.filter((it) => !it.archivedAt || it.status === 'sold').length,
      soldCount: lotSold.length,
      leftCount: left.length,
      unregisteredCount: unregistered,
      revenueCordobas: revenue,
      profitCordobas: revenue - lot.totalCostCordobas,
      recoveredPct: pct(revenue, lot.totalCostCordobas),
      leftValueCordobas: leftValue,
      projectedProfitCordobas: revenue + leftValue - lot.totalCostCordobas,
    };
  });

  const missingCost = items
    .filter((it) => unitCost.get(it.id) === null && !it.archivedAt && (it.status !== 'sold' || inRange(day(it.soldAt), period)))
    .map((it) => ({ id: String(it.id), ref: it.ref, title: it.title, status: it.status }));

  const totals = summarize(soldInPeriod, period);
  const spent = invested(period);
  return {
    period,
    totals: { ...totals, invested: spent, cashFlowCordobas: totals.revenueCordobas - spent.totalCordobas },
    inventory: {
      unsoldCount: unsold.length,
      valueCordobas: unsold.reduce((s, it) => s + it.effectivePriceCordobas, 0),
      costCordobas: round(unsoldKnown.reduce((s, it) => s + unitCost.get(it.id), 0)),
      potentialProfitCordobas: round(unsoldKnown.reduce((s, it) => s + it.effectivePriceCordobas - unitCost.get(it.id), 0)),
      withoutCost: unsold.length - unsoldKnown.length,
    },
    months,
    byCategory: groupBy((it) => it.category, categoryLabel),
    bySize: groupBy((it) => it.size),
    byChannel: groupBy((it) => it.saleChannel),
    byBrand: groupBy((it) => it.brand).slice(0, 8),
    bales: bales.sort((a, b) => (a.purchasedOn < b.purchasedOn ? 1 : -1)),
    missingCost: { count: missingCost.length, items: missingCost.slice(0, 30) },
  };
}

// --- Loading one store's rows ---------------------------------------------

export async function loadFinanceData(storeId) {
  const [items, purchases, expenses, outside] = await Promise.all([
    db().query(
      `SELECT i.id, i.ref, i.garment, i.brand, i.size, i.category_key, i.price_cordobas, i.cost_cordobas, i.purchase_id,
              i.status, i.sale_channel, i.sold_at, i.sold_price_cordobas, i.created_at, i.archived_at,
              ${EFFECTIVE_PRICE} AS effective_price
         FROM items i
        WHERE i.store_id = $1`,
      [storeId],
    ),
    db().query(
      `SELECT id, name, supplier, to_char(purchased_on, 'YYYY-MM-DD') AS purchased_on, cost_cordobas, piece_count, created_at
         FROM purchases WHERE store_id = $1`,
      [storeId],
    ),
    db().query(
      `SELECT id, purchase_id, kind, note, amount_cordobas, to_char(spent_on, 'YYYY-MM-DD') AS spent_on, created_at
         FROM expenses WHERE store_id = $1`,
      [storeId],
    ),
    db().query(
      `SELECT id, description, amount_cordobas, cost_cordobas, to_char(sold_on, 'YYYY-MM-DD') AS sold_on, created_at
         FROM outside_sales WHERE store_id = $1`,
      [storeId],
    ),
  ]);
  return {
    items: items.rows.map((r) => ({
      id: r.id,
      ref: r.ref,
      title: [r.garment, r.brand].filter(Boolean).join(' '),
      brand: r.brand,
      size: r.size,
      category: r.category_key,
      priceCordobas: r.price_cordobas,
      effectivePriceCordobas: r.effective_price,
      costCordobas: r.cost_cordobas ?? null,
      purchaseId: r.purchase_id ?? null,
      status: r.status,
      saleChannel: r.sale_channel,
      soldAt: r.sold_at,
      soldPriceCordobas: r.sold_price_cordobas ?? null,
      createdAt: r.created_at,
      archivedAt: r.archived_at,
    })),
    purchases: purchases.rows.map((r) => ({
      id: r.id,
      name: r.name,
      supplier: r.supplier,
      purchasedOn: r.purchased_on,
      costCordobas: r.cost_cordobas,
      pieceCount: r.piece_count ?? null,
      createdAt: r.created_at,
    })),
    expenses: expenses.rows.map((r) => ({
      id: r.id,
      purchaseId: r.purchase_id ?? null,
      kind: r.kind,
      note: r.note,
      amountCordobas: r.amount_cordobas,
      spentOn: r.spent_on,
      createdAt: r.created_at,
    })),
    outsideSales: outside.rows.map((r) => ({
      id: r.id,
      description: r.description,
      amountCordobas: r.amount_cordobas,
      costCordobas: r.cost_cordobas ?? null,
      soldOn: r.sold_on,
      createdAt: r.created_at,
    })),
  };
}

export async function loadFinance(storeId, period) {
  return computeFinance(await loadFinanceData(storeId), period);
}
