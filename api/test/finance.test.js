// Finances and offers: the math (pure unit tests) and the API flows.
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import request from 'supertest';

process.env.RATE_LIMITS = 'off';
const { setup, helpers, resetData, db } = await import('./helpers.js');
const { computeFinance, localDay } = await import('../src/services/finance.js');

// ---------------------------------------------------------------- the math
const item = (o) => ({
  id: o.id,
  ref: `AV-${o.id}`,
  title: 'Prenda',
  brand: o.brand ?? 'Nike',
  size: o.size ?? 'M',
  category: o.category ?? 'casual',
  priceCordobas: o.price,
  effectivePriceCordobas: o.effective ?? o.price,
  costCordobas: o.cost ?? null,
  purchaseId: o.purchaseId ?? null,
  status: o.status ?? 'available',
  saleChannel: o.status === 'sold' ? (o.channel ?? 'in_person') : null,
  soldAt: o.soldAt ?? (o.status === 'sold' ? '2026-03-15T18:00:00Z' : null),
  soldPriceCordobas: o.final ?? null,
  createdAt: o.createdAt ?? '2026-03-01T18:00:00Z',
  archivedAt: o.archivedAt ?? null,
});
const MARCH = { from: '2026-03-01', to: '2026-03-31' };

describe('finance math', () => {
  test('by the piece: profit = what was paid − its cost', () => {
    const r = computeFinance({ items: [item({ id: 1, price: 400, cost: 150, status: 'sold', final: 350 })], purchases: [], expenses: [] }, MARCH);
    assert.equal(r.totals.revenueCordobas, 350); // haggled down from 400
    assert.equal(r.totals.costOfSalesCordobas, 150);
    assert.equal(r.totals.profitCordobas, 200);
    assert.equal(r.totals.discountsCordobas, 50);
    assert.equal(r.totals.marginPct, 57.1);
  });

  test('a bale is shared in proportion to price, and its expenses are part of its cost', () => {
    const purchases = [{ id: 9, name: 'Paca', supplier: '', purchasedOn: '2026-03-01', costCordobas: 900 }];
    const expenses = [{ id: 1, purchaseId: 9, amountCordobas: 100, spentOn: '2026-03-02' }];
    const items = [
      item({ id: 1, price: 600, purchaseId: 9, status: 'sold' }), // 600/1000 of C$1000 → C$600
      item({ id: 2, price: 300, purchaseId: 9 }), // C$300
      item({ id: 3, price: 100, purchaseId: 9 }), // C$100
    ];
    const r = computeFinance({ items, purchases, expenses }, MARCH);
    assert.equal(r.totals.costOfSalesCordobas, 600);
    assert.equal(r.totals.profitCordobas, 0);
    assert.equal(r.inventory.costCordobas, 400);
    const bale = r.bales[0];
    assert.equal(bale.totalCostCordobas, 1000);
    assert.equal(bale.recoveredPct, 60);
    assert.equal(bale.profitCordobas, -400); // still C$400 to recover
    assert.equal(bale.projectedProfitCordobas, 0); // selling the rest at list price breaks even
    assert.equal(r.totals.invested.totalCordobas, 1000); // bale + its transport, both in March
  });

  test('a garment with its own cost inside a bale keeps it; the rest of the bale is shared', () => {
    const purchases = [{ id: 9, name: 'Paca', supplier: '', purchasedOn: '2026-03-01', costCordobas: 1000 }];
    const items = [item({ id: 1, price: 500, purchaseId: 9, cost: 400, status: 'sold' }), item({ id: 2, price: 500, purchaseId: 9, status: 'sold' })];
    const r = computeFinance({ items, purchases, expenses: [] }, MARCH);
    assert.equal(r.totals.costOfSalesCordobas, 1000); // 400 own + 600 remainder
  });

  test('general expenses reduce the profit of the period in which they were paid', () => {
    const expenses = [
      { id: 1, purchaseId: null, amountCordobas: 120, spentOn: '2026-03-20' },
      { id: 2, purchaseId: null, amountCordobas: 999, spentOn: '2026-04-01' },
    ];
    const r = computeFinance({ items: [item({ id: 1, price: 500, cost: 100, status: 'sold' })], purchases: [], expenses }, MARCH);
    assert.equal(r.totals.generalExpensesCordobas, 120);
    assert.equal(r.totals.profitCordobas, 280);
  });

  test('days are the store’s local days (UTC−6): 03:00 UTC on Apr 1 is still March 31', () => {
    assert.equal(localDay('2026-04-01T03:00:00Z'), '2026-03-31');
    const r = computeFinance({ items: [item({ id: 1, price: 500, cost: 100, status: 'sold', soldAt: '2026-04-01T03:00:00Z' })], purchases: [], expenses: [] }, MARCH);
    assert.equal(r.totals.soldCount, 1);
  });

  test('sales without a known cost are counted and listed so the owner can fix them', () => {
    const r = computeFinance({ items: [item({ id: 1, price: 500, status: 'sold' }), item({ id: 2, price: 300 })], purchases: [], expenses: [] }, MARCH);
    assert.equal(r.totals.soldWithoutCost, 1);
    assert.equal(r.inventory.withoutCost, 1);
    assert.equal(r.missingCost.count, 2);
  });

  test('12 months of history ending in the period, and groups by category, size and channel', () => {
    const items = [
      item({ id: 1, price: 500, cost: 100, status: 'sold', category: 'deportiva', size: 'L', channel: 'whatsapp' }),
      item({ id: 2, price: 300, cost: 100, status: 'sold', category: 'casual', size: 'M', soldAt: '2026-02-10T18:00:00Z' }),
    ];
    const r = computeFinance({ items, purchases: [], expenses: [] }, MARCH);
    assert.equal(r.months.length, 12);
    assert.equal(r.months.at(-1).month, '2026-03');
    assert.equal(r.months.at(-2).revenueCordobas, 300);
    assert.deepEqual(r.byCategory.map((g) => g.key), ['deportiva']);
    assert.equal(r.byChannel[0].key, 'whatsapp');
  });
});

// ---------------------------------------------------------------- the API
let app;
let h;
before(async () => {
  let token;
  ({ app, token } = await setup());
  h = helpers(app, token);
});
beforeEach(() => resetData());
after(() => db().close());

describe('offers', () => {
  test('an offer changes the public price, shows the discount, and is what the order keeps', async () => {
    const it = (await h.createItem({ priceCordobas: '500' })).body.item;
    const set = await h.admin('put', `/api/admin/items/${it.id}/offer`).send({ percentOff: 20 });
    assert.equal(set.status, 200);
    assert.equal(set.body.item.offerSettings.priceCordobas, 400);
    assert.equal(set.body.item.listPriceCordobas, 500);

    const pub = (await request(app).get(`/api/items/${it.ref}`)).body.item;
    assert.equal(pub.priceCordobas, 400);
    assert.deepEqual({ ...pub.offer, endsAt: undefined }, { originalPriceCordobas: 500, originalPriceLabel: 'C$500', percentOff: 20, endsAt: undefined });
    assert.ok(!('costCordobas' in pub) && !('offerSettings' in pub), 'owner numbers never reach the public');

    const offers = (await request(app).get('/api/items?offers=1')).body.items;
    assert.deepEqual(offers.map((i) => i.ref), [it.ref]);

    const order = await h.reserve(it.ref);
    assert.equal(order.body.order.priceLabel, 'C$400');
  });

  test('an offer ends by itself after its last day', async () => {
    const it = (await h.createItem({ priceCordobas: '500' })).body.item;
    await h.admin('put', `/api/admin/items/${it.id}/offer`).send({ priceCordobas: 350, endsOn: '2099-01-01' });
    assert.equal((await request(app).get(`/api/items/${it.ref}`)).body.item.priceCordobas, 350);
    await db().query("UPDATE items SET offer_ends_at = now() - interval '1 minute' WHERE id = $1", [Number(it.id)]);
    const pub = (await request(app).get(`/api/items/${it.ref}`)).body.item;
    assert.equal(pub.priceCordobas, 500);
    assert.equal(pub.offer, null);
    assert.equal((await request(app).get('/api/items?offers=1')).body.items.length, 0);
  });

  test('invalid offers are refused with a clear message', async () => {
    const it = (await h.createItem({ priceCordobas: '500' })).body.item;
    const url = `/api/admin/items/${it.id}/offer`;
    assert.equal((await h.admin('put', url).send({ priceCordobas: 500 })).status, 400);
    assert.equal((await h.admin('put', url).send({ percentOff: 95 })).status, 400);
    assert.equal((await h.admin('put', url).send({ priceCordobas: 300, endsOn: '2020-01-01' })).status, 400);
    assert.equal((await h.admin('put', url).send({ priceCordobas: { $gt: 0 } })).status, 400);
    await h.admin('put', url).send({ priceCordobas: 300 });
    const tooLow = await h.admin('patch', `/api/admin/items/${it.id}`).send({ priceCordobas: 250 });
    assert.equal(tooLow.status, 400);
    assert.match(tooLow.body.error, /mayor que la oferta/);
  });

  test('the database itself refuses an "offer" that is not a discount', async () => {
    const it = (await h.createItem({ priceCordobas: '500' })).body.item;
    await assert.rejects(db().query('UPDATE items SET offer_price_cordobas = 600 WHERE id = $1', [Number(it.id)]), { code: '23514' });
  });
});

describe('final price (haggling)', () => {
  test('selling directly records what the customer paid; undoing the sale clears it', async () => {
    const it = (await h.createItem({ priceCordobas: '500' })).body.item;
    const sold = await h.admin('post', `/api/admin/items/${it.id}/sell`).send({ channel: 'whatsapp', finalPriceCordobas: 420 });
    assert.equal(sold.body.item.soldPriceCordobas, 420);
    const again = await h.admin('post', `/api/admin/items/${it.id}/available`);
    assert.equal(again.body.item.soldPriceCordobas, null);
  });

  test('without a final price, the sale keeps the current price (offer included)', async () => {
    const it = (await h.createItem({ priceCordobas: '500' })).body.item;
    await h.admin('put', `/api/admin/items/${it.id}/offer`).send({ priceCordobas: 380 });
    const sold = await h.admin('post', `/api/admin/items/${it.id}/sell`).send({ channel: 'in_person' });
    assert.equal(sold.body.item.soldPriceCordobas, 380);
  });

  test('confirming a web order can record a haggled amount', async () => {
    const it = (await h.createItem({ priceCordobas: '500' })).body.item;
    await h.reserve(it.ref);
    const orderId = (await h.admin('get', '/api/admin/orders?status=pending')).body.orders[0].id;
    await h.admin('post', `/api/admin/orders/${orderId}/confirm`).send({ finalPriceCordobas: 470 });
    assert.equal((await h.admin('get', `/api/admin/items/${it.id}`)).body.item.soldPriceCordobas, 470);
  });

  test('the final price can be corrected later, but only on a sold garment', async () => {
    const it = (await h.createItem({ priceCordobas: '500' })).body.item;
    const url = `/api/admin/items/${it.id}/finance`;
    assert.equal((await h.admin('patch', url).send({ soldPriceCordobas: 400 })).status, 409);
    await h.admin('post', `/api/admin/items/${it.id}/sell`).send({ channel: 'other' });
    assert.equal((await h.admin('patch', url).send({ soldPriceCordobas: 400 })).body.item.soldPriceCordobas, 400);
  });
});

describe('bales, expenses and the report', () => {
  test('end to end: a bale, its garments, an expense, a haggled sale → the report adds up', async () => {
    const bale = (await h.admin('post', '/api/admin/purchases').send({ name: 'Paca americana', costCordobas: 2000 })).body.purchase;
    const a = (await h.createItem({ priceCordobas: '600' }, { purchaseId: bale.id })).body.item;
    await h.createItem({ priceCordobas: '400' }, { purchaseId: bale.id });
    const single = (await h.createItem({ priceCordobas: '300' }, { costCordobas: '80' })).body.item;
    await h.admin('post', '/api/admin/expenses').send({ kind: 'transporte', amountCordobas: 500, purchaseId: bale.id });
    await h.admin('post', '/api/admin/expenses').send({ kind: 'empaque', amountCordobas: 50 });
    await h.admin('post', `/api/admin/items/${a.id}/sell`).send({ channel: 'instagram', finalPriceCordobas: 550 });
    await h.admin('post', `/api/admin/items/${single.id}/sell`).send({ channel: 'in_person' });

    const r = (await h.admin('get', '/api/admin/finance')).body; // this month
    assert.equal(r.totals.revenueCordobas, 850); // 550 + 300
    assert.equal(r.totals.costOfSalesCordobas, 1580); // 600/1000 of (2000 + 500) = 1500, + 80
    assert.equal(r.totals.generalExpensesCordobas, 50);
    assert.equal(r.totals.profitCordobas, 850 - 1580 - 50);
    assert.equal(r.totals.invested.totalCordobas, 2000 + 80 + 500 + 50);
    assert.equal(r.bales[0].recoveredPct, 22); // 550 of 2500
    assert.equal(r.inventory.costCordobas, 1000); // the C$400 garment carries 400/1000 of 2500

    const list = (await h.admin('get', '/api/admin/purchases')).body.purchases;
    assert.equal(list[0].stats.soldCount, 1);
    const detail = (await h.admin('get', `/api/admin/purchases/${bale.id}`)).body;
    assert.equal(detail.items.length, 2);
    assert.equal(detail.expenses.length, 1);
  });

  test('an expense or bale without a date is dated today in Nicaragua, not in UTC', async () => {
    // Between 6 p.m. and midnight in Nicaragua the server's UTC date is already
    // tomorrow; the report would miss what was spent tonight.
    const today = localDay(Date.now());
    const exp = (await h.admin('post', '/api/admin/expenses').send({ kind: 'otro', amountCordobas: 10 })).body.expense;
    assert.equal(exp.spentOn, today);
    const bale = (await h.admin('post', '/api/admin/purchases').send({ name: 'Paca de hoy', costCordobas: 10 })).body.purchase;
    assert.equal(bale.purchasedOn, today);
  });

  test('a garment can move into a bale, change cost, or leave it (null clears)', async () => {
    const bale = (await h.admin('post', '/api/admin/purchases').send({ name: 'Paca', costCordobas: 1000 })).body.purchase;
    const it = (await h.createItem()).body.item;
    const url = `/api/admin/items/${it.id}/finance`;
    assert.equal((await h.admin('patch', url).send({ purchaseId: bale.id })).body.item.purchase.name, 'Paca');
    assert.equal((await h.admin('patch', url).send({ costCordobas: 90 })).body.item.costCordobas, 90);
    const cleared = (await h.admin('patch', url).send({ purchaseId: null, costCordobas: null })).body.item;
    assert.equal(cleared.purchase, null);
    assert.equal(cleared.costCordobas, null);
  });

  test('retrying the same offline action does not create duplicates', async () => {
    const body = { name: 'Paca', costCordobas: 1000, clientRequestId: 'draft-abc123' };
    assert.equal((await h.admin('post', '/api/admin/purchases').send(body)).status, 201);
    const again = await h.admin('post', '/api/admin/purchases').send(body);
    assert.equal(again.status, 200);
    assert.equal(again.body.duplicate, true);
    const exp = { kind: 'lavado', amountCordobas: 80, clientRequestId: 'exp-xyz789' };
    await h.admin('post', '/api/admin/expenses').send(exp);
    await h.admin('post', '/api/admin/expenses').send(exp);
    assert.equal((await h.admin('get', '/api/admin/expenses')).body.expenses.length, 1);
  });

  test('a bale with garments cannot be deleted; an empty one can', async () => {
    const full = (await h.admin('post', '/api/admin/purchases').send({ name: 'Llena', costCordobas: 1 })).body.purchase;
    await h.createItem({}, { purchaseId: full.id });
    assert.equal((await h.admin('delete', `/api/admin/purchases/${full.id}`)).status, 409);
    const empty = (await h.admin('post', '/api/admin/purchases').send({ name: 'Vacía', costCordobas: 1 })).body.purchase;
    assert.equal((await h.admin('delete', `/api/admin/purchases/${empty.id}`)).status, 204);
  });

  test('bad input is refused: negative cost, impossible date, unknown expense type, huge period', async () => {
    assert.equal((await h.admin('post', '/api/admin/purchases').send({ name: 'X', costCordobas: -5 })).status, 400);
    assert.equal((await h.admin('post', '/api/admin/purchases').send({ name: 'X', costCordobas: 5, purchasedOn: '2026-02-30' })).status, 400);
    assert.equal((await h.admin('post', '/api/admin/expenses').send({ kind: 'fiesta', amountCordobas: 5 })).status, 400);
    assert.equal((await h.admin('get', '/api/admin/finance?from=2000-01-01&to=2026-01-01')).status, 400);
    assert.equal((await h.admin('get', '/api/admin/finance?from=2026-05-01&to=2026-01-01')).status, 400);
  });
});

describe('bales with pieces not registered yet', () => {
  test('missing pieces count at the average price, so the first uploads do not absorb the whole bale', () => {
    const purchases = [{ id: 9, name: 'Paca', supplier: '', purchasedOn: '2026-03-01', costCordobas: 2000, pieceCount: 20 }];
    // 2 of 20 pieces registered, prices 300 and 100 → average 200; 18 missing ≈ 3600; total weight 4000.
    const items = [item({ id: 1, price: 300, purchaseId: 9, status: 'sold' }), item({ id: 2, price: 100, purchaseId: 9 })];
    const r = computeFinance({ items, purchases, expenses: [] }, MARCH);
    assert.equal(r.totals.costOfSalesCordobas, 150); // 2000 × 300 / 4000
    assert.equal(r.inventory.costCordobas, 50);
    assert.equal(r.bales[0].pieceCount, 20);
    assert.equal(r.bales[0].profitCordobas, 300 - 2000); // cash view of the bale is unchanged
    assert.equal(r.bales[0].unregisteredCount, 18);
    assert.equal(r.bales[0].leftValueCordobas, 100 + 18 * 200);
  });

  test('once every piece is registered, the split is exact', () => {
    const purchases = [{ id: 9, name: 'Paca', supplier: '', purchasedOn: '2026-03-01', costCordobas: 400, pieceCount: 2 }];
    const items = [item({ id: 1, price: 300, purchaseId: 9, status: 'sold' }), item({ id: 2, price: 100, purchaseId: 9 })];
    assert.equal(computeFinance({ items, purchases, expenses: [] }, MARCH).totals.costOfSalesCordobas, 300);
  });
});
