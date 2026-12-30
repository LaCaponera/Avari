// Sales outside Avari and the owner's capital (cash and savings).
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import request from 'supertest';

process.env.RATE_LIMITS = 'off';
const { setup, helpers, resetData, db } = await import('./helpers.js');
const { computeCapital } = await import('../src/services/capital.js');
const { localDay } = await import('../src/services/finance.js');

let app;
let h;
before(async () => {
  let token;
  ({ app, token } = await setup());
  h = helpers(app, token);
});
beforeEach(async () => {
  await resetData();
  await db().exec('TRUNCATE outside_sales, capital_moves RESTART IDENTITY');
});
after(() => db().close());

const today = localDay(Date.now());
const year = today.slice(0, 4);
const capital = async () => (await h.admin('get', '/api/admin/capital')).body;
const move = (body) => h.admin('post', '/api/admin/capital/moves').send(body);

describe('sales outside Avari', () => {
  test('a past period summed up counts as sales, cost and profit in the report', async () => {
    const res = await h.admin('post', '/api/admin/outside-sales').send({ description: 'Camisas de diciembre', amountCordobas: 8000, costCordobas: 5000, soldOn: `${year}-01-15` });
    assert.equal(res.status, 201);
    assert.equal(res.body.sale.grossProfitCordobas, 3000);
    const r = (await h.admin('get', `/api/admin/finance?from=${year}-01-01&to=${year}-01-31`)).body;
    assert.equal(r.totals.revenueCordobas, 8000);
    assert.equal(r.totals.costOfSalesCordobas, 5000);
    assert.equal(r.totals.profitCordobas, 3000);
    assert.equal(r.totals.outsideSalesCordobas, 8000);
    assert.equal(r.totals.outsideCount, 1);
    assert.equal(r.months.find((m) => m.month === `${year}-01`).revenueCordobas, 8000);
    const list = (await h.admin('get', `/api/admin/outside-sales?from=${year}-01-01&to=${year}-01-31`)).body.sales;
    assert.equal(list.length, 1);
    assert.equal((await h.admin('delete', `/api/admin/outside-sales/${list[0].id}`)).status, 204);
    assert.equal((await h.admin('delete', `/api/admin/outside-sales/${list[0].id}`)).status, 404);
  });

  test('retries with the same clientRequestId do not duplicate; bad input is refused', async () => {
    const body = { description: 'Venta en el mercado', amountCordobas: 500, clientRequestId: 'abc-123456' };
    assert.equal((await h.admin('post', '/api/admin/outside-sales').send(body)).status, 201);
    assert.equal((await h.admin('post', '/api/admin/outside-sales').send(body)).status, 200);
    assert.equal((await h.admin('get', '/api/admin/outside-sales')).body.sales.length, 1);
    assert.equal((await h.admin('post', '/api/admin/outside-sales').send({ description: '', amountCordobas: 5 })).status, 400);
    assert.equal((await h.admin('post', '/api/admin/outside-sales').send({ description: 'x', amountCordobas: 0 })).status, 400);
    assert.equal((await request(app).get('/api/admin/outside-sales')).status, 401);
  });
});

describe('capital', () => {
  test('before the start it asks for the starting amount', async () => {
    assert.deepEqual(await capital(), { started: false });
    assert.equal((await move({ kind: 'in', amountCordobas: 100 })).status, 409);
  });

  test('sales, outside sales, bales, garment costs and expenses move the cash by themselves', async () => {
    assert.equal((await move({ kind: 'start', amountCordobas: 10000, savedCordobas: 2000 })).status, 201);
    const item = (await h.createItem({ priceCordobas: '600', costCordobas: '200' })).body.item; // −200
    await h.admin('post', `/api/admin/items/${item.id}/sell`).send({ channel: 'in_person', finalPriceCordobas: 550 }); // +550
    await h.admin('post', '/api/admin/outside-sales').send({ description: 'Mercado', amountCordobas: 1000, costCordobas: 400 }); // +600
    await h.admin('post', '/api/admin/purchases').send({ name: 'Paca 1', costCordobas: 3000 }); // −3000
    await h.admin('post', '/api/admin/expenses').send({ kind: 'transporte', amountCordobas: 150 }); // −150
    const c = await capital();
    assert.equal(c.availableCordobas, 10000 - 200 + 550 + 600 - 3000 - 150);
    assert.equal(c.savedCordobas, 2000);
    assert.equal(c.totalCordobas, c.availableCordobas + 2000);
    assert.equal(c.movements[0].kind, 'expense');
    assert.equal(c.movements[0].balanceCordobas, c.availableCordobas);
    assert.equal(c.series.at(-1).availableCordobas, c.availableCordobas);
  });

  test('money in and out, savings, and "I counted the cash"', async () => {
    await move({ kind: 'start', amountCordobas: 5000 });
    await move({ kind: 'in', amountCordobas: 1000, note: 'De mi bolsa' });
    await move({ kind: 'out', amountCordobas: 500 });
    let c = (await move({ kind: 'save', amountCordobas: 2000 })).body;
    assert.equal(c.availableCordobas, 3500);
    assert.equal(c.savedCordobas, 2000);
    assert.equal((await move({ kind: 'unsave', amountCordobas: 2500 })).status, 400);
    c = (await move({ kind: 'unsave', amountCordobas: 500 })).body;
    assert.equal(c.availableCordobas, 4000);
    c = (await move({ kind: 'count', amountCordobas: 3900 })).body;
    assert.equal(c.availableCordobas, 3900);
    assert.equal(c.movements[0].kind, 'adjust');
    assert.equal(c.movements[0].amountCordobas, -100);
    const unchanged = await move({ kind: 'count', amountCordobas: 3900 });
    assert.equal(unchanged.status, 200);
    assert.equal(unchanged.body.unchanged, true);
    const undo = await h.admin('delete', `/api/admin/capital/moves/${c.movements[0].moveId}`);
    assert.equal(undo.body.availableCordobas, 4000);
    assert.equal(c.month.inCordobas, 1000);
  });

  test('what happened before the start is already in the starting amount', async () => {
    await h.admin('post', '/api/admin/outside-sales').send({ description: 'Ventas pasadas', amountCordobas: 8000, costCordobas: 5000, soldOn: `${Number(year) - 1}-12-15` });
    await h.admin('post', '/api/admin/expenses').send({ kind: 'lavado', amountCordobas: 100 }); // today, before the start
    await move({ kind: 'start', amountCordobas: 7000 });
    assert.equal((await capital()).availableCordobas, 7000);
  });

  test('a new start begins again', async () => {
    await move({ kind: 'start', amountCordobas: 1000 });
    await move({ kind: 'in', amountCordobas: 500 });
    await move({ kind: 'start', amountCordobas: 9000 });
    assert.equal((await capital()).availableCordobas, 9000);
  });

  test('computeCapital: the chart has one point per day since the start', () => {
    const at = (d) => `${d}T18:00:00Z`;
    const moves = [
      { id: '1', kind: 'start', amountCordobas: 100, savedCordobas: 0, movedOn: '2026-03-01', createdAt: at('2026-03-01'), note: '' },
      { id: '2', kind: 'in', amountCordobas: 50, movedOn: '2026-03-03', createdAt: at('2026-03-03'), note: '' },
    ];
    const c = computeCapital({ items: [], purchases: [], expenses: [], outsideSales: [] }, moves, { today: '2026-03-05' });
    assert.deepEqual(
      c.series.map((p) => [p.day, p.availableCordobas]),
      [
        ['2026-03-01', 100],
        ['2026-03-02', 100],
        ['2026-03-03', 150],
        ['2026-03-04', 150],
        ['2026-03-05', 150],
      ],
    );
  });

  test('bad moves are refused', async () => {
    assert.equal((await move({ kind: 'robar', amountCordobas: 5 })).status, 400);
    await move({ kind: 'start', amountCordobas: 5 });
    assert.equal((await move({ kind: 'in', amountCordobas: 0 })).status, 400);
    assert.equal((await h.admin('delete', '/api/admin/capital/moves/999999')).status, 404);
    assert.equal((await request(app).get('/api/admin/capital')).status, 401);
  });
});
