// Security tests (OWASP API Top 10). Rate limits are ON in this file.
// Each test is an attack that must fail. See docs/security/SECURITY.md.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { readFileSync } from 'node:fs';
import request from 'supertest';

process.env.CORS_ORIGINS = 'https://avari-partner.example';
const { setup, helpers, db } = await import('./helpers.js');
const Users = await import('../src/repos/users.js');

let app;
let tokenA;
let tokenB;
let itemA;
let orderIdA;
let baleA;
let expenseA;
let outsideSaleA;
let capitalMoveA;
let storeB;
let h;

before(async () => {
  ({ app, token: tokenA } = await setup());
  h = helpers(app, tokenA);
  itemA = (await h.createItem()).body.item;
  const second = (await h.createItem({ garment: 'Polo' })).body.item;
  await h.reserve(second.ref);
  orderIdA = (await h.admin('get', '/api/admin/orders')).body.orders[0].id;
  baleA = (await h.admin('post', '/api/admin/purchases').send({ name: 'Paca de A', costCordobas: 5000 })).body.purchase;
  expenseA = (await h.admin('post', '/api/admin/expenses').send({ kind: 'transporte', amountCordobas: 300, purchaseId: baleA.id })).body.expense;
  outsideSaleA = (await h.admin('post', '/api/admin/outside-sales').send({ description: 'Venta de A', amountCordobas: 900 })).body.sale;
  await h.admin('post', '/api/admin/capital/moves').send({ kind: 'start', amountCordobas: 5000 });
  capitalMoveA = (await h.admin('post', '/api/admin/capital/moves').send({ kind: 'in', amountCordobas: 100 })).body.movements[0];
  await h.admin('patch', `/api/admin/items/${itemA.id}/finance`).send({ purchaseId: baleA.id, costCordobas: 123 });

  // A second store with its own owner: the attacker in the BOLA tests.
  const { rows } = await db().query("INSERT INTO stores (slug, name) VALUES ('otra', 'Otra tienda') RETURNING id");
  storeB = rows[0].id;
  await Users.create({ storeId: rows[0].id, email: 'intruder@otra.test', password: 'intruder-pass' });
  tokenB = (await request(app).post('/api/auth/login').send({ email: 'intruder@otra.test', password: 'intruder-pass', client: 'mobile' }))
    .body.token;
});
after(() => db().close());

describe('API1 Broken Object Level Authorization (BOLA / IDOR)', () => {
  test("another store's owner cannot read, edit, sell or delete our garments", async () => {
    const as = (method, url) => h.admin(method, url, tokenB);
    assert.equal((await as('get', `/api/admin/items/${itemA.id}`)).status, 404);
    assert.equal((await as('patch', `/api/admin/items/${itemA.id}`).send({ priceCordobas: 1 })).status, 404);
    assert.equal((await as('post', `/api/admin/items/${itemA.id}/sell`).send({ channel: 'other' })).status, 404);
    assert.equal((await as('delete', `/api/admin/items/${itemA.id}`)).status, 404);
    assert.equal((await as('get', '/api/admin/items')).body.items.length, 0);
    const mine = await h.admin('get', `/api/admin/items/${itemA.id}`);
    assert.equal(mine.body.item.priceCordobas, 350, 'unchanged');
    assert.equal(mine.body.item.status, 'available');
  });

  test("another store's owner cannot confirm or cancel our orders, nor list them", async () => {
    const as = (method, url) => h.admin(method, url, tokenB);
    assert.equal((await as('post', `/api/admin/orders/${orderIdA}/confirm`)).status, 404);
    assert.equal((await as('post', `/api/admin/orders/${orderIdA}/cancel`)).status, 404);
    assert.equal((await as('get', '/api/admin/orders')).body.orders.length, 0);
  });

  test("another store's owner cannot see our money: costs, bales, expenses or the finance report", async () => {
    const as = (method, url) => h.admin(method, url, tokenB);
    assert.equal((await as('get', '/api/admin/purchases')).body.purchases.length, 0);
    assert.equal((await as('get', '/api/admin/expenses')).body.expenses.length, 0);
    const report = (await as('get', '/api/admin/finance?from=2026-01-01&to=2026-12-31')).body;
    assert.equal(report.bales.length, 0);
    assert.equal(report.inventory.unsoldCount, 0);
    assert.equal(report.totals.invested.totalCordobas, 0);
  });

  test("another store cannot attach its garments or expenses to our bale", async () => {
    const hB = helpers(app, tokenB);
    const itemB = (await hB.createItem()).body.item;
    const link = await hB.admin('patch', `/api/admin/items/${itemB.id}/finance`).send({ purchaseId: baleA.id });
    assert.equal(link.status, 400);
    const create = await hB.createItem({}, { purchaseId: baleA.id });
    assert.equal(create.status, 400);
    const exp = await hB.admin('post', '/api/admin/expenses').send({ kind: 'otro', amountCordobas: 1, purchaseId: baleA.id });
    assert.equal(exp.status, 400);
  });

  test('the DATABASE refuses cross-store links even if the code forgot to check (composite foreign key)', async () => {
    await assert.rejects(
      db().query('INSERT INTO expenses (store_id, purchase_id, kind, amount_cordobas) VALUES ($1, $2, $3, 1)', [storeB, Number(baleA.id), 'otro']),
      { code: '23503' },
    );
  });

  test('owner money never appears in public answers', async () => {
    const all = JSON.stringify((await request(app).get('/api/items')).body) + JSON.stringify((await request(app).get(`/api/items/${itemA.ref}`)).body);
    assert.doesNotMatch(all, /costCordobas|purchase|soldPrice|offerSettings|Paca de A/);
  });

  test('EVERY owner route with an {id} in docs/openapi.json refuses another store (404)', async () => {
    // Driven by the contract, so a new route that forgets the ownership
    // middleware fails here without anyone writing a new test.
    const spec = JSON.parse(readFileSync(new URL('../../docs/openapi.json', import.meta.url), 'utf8'));
    const victim = { items: itemA.id, orders: orderIdA, purchases: baleA.id, expenses: expenseA.id, 'outside-sales': outsideSaleA.id, capital: capitalMoveA.moveId };
    let checked = 0;
    for (const [path, ops] of Object.entries(spec.paths)) {
      if (!path.startsWith('/api/admin/') || !path.includes('{id}')) continue;
      const resource = path.split('/')[3];
      assert.ok(victim[resource], `no victim row for /${resource}: add one so this route is really attacked`);
      const url = path.replace('{id}', victim[resource]).replace('{photoId}', '1');
      for (const method of Object.keys(ops)) {
        const res = await h.admin(method, url, tokenB).send({ channel: 'other', priceCordobas: 1 });
        assert.equal(res.status, 404, `${method.toUpperCase()} ${path} answered ${res.status} to another store`);
        checked += 1;
      }
    }
    assert.ok(checked >= 15, `only ${checked} routes checked`);
    const mine = await h.admin('get', `/api/admin/items/${itemA.id}`);
    assert.equal(mine.body.item.status, 'available', 'nothing changed');
  });

  test('ids are validated before reaching the database', async () => {
    for (const bad of ['1 OR 1=1', '0', '-1', '1;DROP TABLE items', '99999999999']) {
      const res = await h.admin('get', `/api/admin/items/${encodeURIComponent(bad)}`);
      assert.equal(res.status, 404, bad);
    }
  });
});

describe('API2 Broken Authentication', () => {
  test('forged and expired-looking tokens are refused', async () => {
    const forged = 'eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIiwic3RvcmUiOjEsInJvbGUiOiJvd25lciJ9.';
    assert.equal((await h.admin('get', '/api/admin/items', forged)).status, 401);
    assert.equal((await h.admin('get', '/api/admin/items', `${tokenA}x`)).status, 401);
  });

  test('a deleted account loses access immediately', async () => {
    const u = await Users.create({ storeId: 1, email: 'temp@avari.test', password: 'temp-pass' });
    const t = (await request(app).post('/api/auth/login').send({ email: 'temp@avari.test', password: 'temp-pass', client: 'mobile' })).body
      .token;
    assert.equal((await h.admin('get', '/api/admin/items', t)).status, 200);
    await db().query('DELETE FROM users WHERE id = $1', [u.id]);
    assert.equal((await h.admin('get', '/api/admin/items', t)).status, 401);
  });
});

describe('API3 Property-level authorization (mass assignment)', () => {
  test('a PATCH cannot change status, ref, store or sale fields', async () => {
    const res = await h
      .admin('patch', `/api/admin/items/${itemA.id}`)
      .send({ status: 'sold', ref: 'AV-999', storeId: 2, store_id: 2, saleChannel: 'web', brand: 'Nike' });
    assert.equal(res.status, 200);
    assert.equal(res.body.item.status, 'available');
    assert.equal(res.body.item.ref, itemA.ref);
    assert.equal(res.body.item.brand, 'Nike');
    const { rows } = await db().query('SELECT store_id FROM items WHERE id = $1', [itemA.id]);
    assert.equal(rows[0].store_id, 1);
  });

  test('public answers never include phone numbers or owner fields', async () => {
    const res = await request(app).get('/api/items');
    const text = JSON.stringify(res.body);
    assert.ok(!text.includes('50588881234'));
    assert.ok(!text.includes('caption'));
    assert.ok(!text.includes('storeId'));
  });
});

describe('API8 Injection', () => {
  test('SQL injection in path, query and body is inert', async () => {
    assert.equal((await request(app).get("/api/items/AV-001'%20OR%20'1'='1")).status, 404);
    const q = await request(app).get('/api/items').query({ category: "' OR 1=1 --" });
    assert.equal(q.status, 200);
    assert.equal(q.body.items.length, 0, 'treated as a category name, not SQL');
    const body = await h.reserve("AV-001'; DROP TABLE items; --");
    assert.equal(body.status, 400);
    const { rows } = await db().query("SELECT to_regclass('public.items') AS t");
    assert.equal(rows[0].t, 'items', 'table still exists');
  });

  test('operator/object injection in JSON bodies is rejected', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: { $ne: null }, password: { $gt: '' } });
    assert.equal(res.status, 400);
    const order = await request(app)
      .post('/api/orders')
      .send({ itemRef: { $gt: '' }, customerName: 'Ana', customerPhone: '88881234', paymentMethod: 'cash' });
    assert.equal(order.status, 400);
  });
});

describe('API4 Unrestricted resource consumption', () => {
  test('order codes cannot be enumerated', async () => {
    const statuses = [];
    for (let i = 0; i < 35; i++) statuses.push((await request(app).get(`/api/orders/ABCDEFGH${String(i).padStart(2, '2')}`)).status);
    assert.ok(statuses.includes(429), `statuses: ${statuses.slice(-5)}`);
  });

  test('large bodies are refused', async () => {
    const res = await request(app)
      .post('/api/orders')
      .send({ customerNote: 'x'.repeat(200 * 1024) });
    assert.equal(res.status, 413);
  });
});

describe('API7/API8 Security misconfiguration: headers, CORS, CSRF', () => {
  test('security headers are set and the framework is not advertised', async () => {
    const res = await request(app).get('/api/health').set('X-Forwarded-Proto', 'https');
    assert.match(res.headers['content-security-policy'], /default-src 'self'/);
    assert.match(res.headers['content-security-policy'], /frame-ancestors 'none'/);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-frame-options'], 'DENY');
    assert.match(res.headers['strict-transport-security'], /max-age=31536000/);
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.equal(res.headers['x-powered-by'], undefined);
  });

  test('CORS answers only listed origins, never "*"', async () => {
    const evil = await request(app).get('/api/items').set('Origin', 'https://evil.example');
    assert.equal(evil.headers['access-control-allow-origin'], undefined);
    const partner = await request(app).get('/api/items').set('Origin', 'https://avari-partner.example');
    assert.equal(partner.headers['access-control-allow-origin'], 'https://avari-partner.example');
    assert.equal(partner.headers['access-control-allow-credentials'], 'true');
    const preflight = await request(app)
      .options('/api/admin/items')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'DELETE');
    assert.equal(preflight.headers['access-control-allow-origin'], undefined);
  });

  test('a cookie session cannot be used from another site (CSRF)', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: 'owner@avari.test', password: 'test-password' });
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    const res = await request(app)
      .post(`/api/admin/items/${itemA.id}/sell`)
      .set('Cookie', cookie)
      .set('Origin', 'https://evil.example')
      .send({ channel: 'other' });
    assert.equal(res.status, 403);
    const same = await request(app).get('/api/admin/items').set('Cookie', cookie);
    assert.equal(same.status, 200);
  });

  test('errors never leak SQL or stack traces', async () => {
    const res = await h.admin('patch', `/api/admin/items/${itemA.id}`).send({ priceCordobas: 'abc' });
    assert.equal(res.status, 400);
    const text = JSON.stringify(res.body);
    assert.ok(!/select|insert|update|postgres|stack|at /i.test(text), text);
  });
});

// Last: it uses up the login attempts for this IP.
describe('API2 Brute force', () => {
  test('password guessing is rate limited', async () => {
    const statuses = [];
    for (let i = 0; i < 12; i++) {
      statuses.push(
        (
          await request(app)
            .post('/api/auth/login')
            .send({ email: 'owner@avari.test', password: `guess-${i}` })
        ).status,
      );
    }
    assert.ok(statuses.includes(429), `statuses: ${statuses}`);
  });
});
