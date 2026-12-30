// Contract-first: docs/openapi.json is the source of truth.
//   1. The spec itself is a valid OpenAPI 3.1 document.
//   2. Every route in the code exists in the spec, and every spec path exists
//      in the code (same method, same path).
//   3. Real responses match the response schemas of the spec.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, test } from 'node:test';
import SwaggerParser from '@apidevtools/swagger-parser';
import request from 'supertest';

process.env.RATE_LIMITS = 'off';
const { setup, helpers, db } = await import('./helpers.js');

const here = path.dirname(fileURLToPath(import.meta.url));
const SPEC_PATH = path.resolve(here, '../../docs/openapi.json');

let spec; // dereferenced
let app;
let h;

before(async () => {
  spec = await SwaggerParser.dereference(JSON.parse(await readFile(SPEC_PATH, 'utf8')));
  let token;
  ({ app, token } = await setup());
  h = helpers(app, token);
});
after(() => db().close());

// Minimal JSON Schema checker for the keywords our spec uses.
function check(schema, value, at = '$') {
  const errors = [];
  if (schema.allOf) schema.allOf.forEach((s) => errors.push(...check(s, value, at)));
  if (schema.anyOf) {
    const results = schema.anyOf.map((s) => check(s, value, at));
    if (!results.some((r) => r.length === 0)) return [`${at}: matches none of anyOf (${results.map((r) => r[0]).join(' / ')})`];
  }
  const types = schema.type ? [].concat(schema.type) : null;
  if (types) {
    const actual = value === null ? 'null' : Array.isArray(value) ? 'array' : Number.isInteger(value) ? 'integer' : typeof value;
    const ok = types.some((t) => t === actual || (t === 'number' && actual === 'integer'));
    if (!ok) return [`${at}: expected ${types.join('|')}, got ${actual}`];
  }
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${at}: ${JSON.stringify(value)} not in enum`);
  if (schema.pattern && typeof value === 'string' && !new RegExp(schema.pattern).test(value))
    errors.push(`${at}: does not match ${schema.pattern}`);
  if (schema.minimum != null && typeof value === 'number' && value < schema.minimum) errors.push(`${at}: below minimum`);
  if (value && typeof value === 'object' && !Array.isArray(value) && schema.properties) {
    for (const r of schema.required || []) if (!(r in value)) errors.push(`${at}: missing ${r}`);
    for (const [k, v] of Object.entries(value)) {
      if (schema.properties[k]) errors.push(...check(schema.properties[k], v, `${at}.${k}`));
      else if (schema.additionalProperties === false) errors.push(`${at}: unexpected property ${k}`);
    }
  }
  if (Array.isArray(value) && schema.items) value.forEach((v, i) => errors.push(...check(schema.items, v, `${at}[${i}]`)));
  return errors;
}

const exercised = new Set();
function expectContract(method, specPath, res) {
  exercised.add(`${method} ${specPath}`);
  const op = spec.paths[specPath]?.[method];
  assert.ok(op, `${method.toUpperCase()} ${specPath} is not in the contract`);
  const documented = op.responses[String(res.status)];
  assert.ok(documented, `${method.toUpperCase()} ${specPath} answered ${res.status}, which the contract does not document`);
  const schema = documented.content?.['application/json']?.schema;
  if (schema) {
    const errors = check(schema, res.body);
    assert.deepEqual(errors, [], `${method.toUpperCase()} ${specPath} ${res.status}`);
  }
}

// Routes declared in the code, read from the source files.
async function routesInCode() {
  const src = path.resolve(here, '../src');
  const mounts = { publicRouter: '/api', authRouter: '/api/auth', adminRouter: '/api/admin' };
  const files = { publicRouter: 'routes/public.js', authRouter: 'routes/admin.js', adminRouter: 'routes/admin.js' };
  const routes = new Set();
  for (const [router, file] of Object.entries(files)) {
    const text = await readFile(path.join(src, file), 'utf8');
    for (const m of text.matchAll(new RegExp(`${router}\\.(get|post|patch|delete|put)\\('([^']+)'`, 'g'))) {
      routes.add(`${m[1]} ${mounts[router]}${m[2]}`.replace(/:(\w+)/g, '{$1}'));
    }
  }
  const app = await readFile(path.join(src, 'app.js'), 'utf8');
  for (const m of app.matchAll(/app\.(get|post)\('(\/api\/[^']+)'/g)) routes.add(`${m[1]} ${m[2]}`);
  return routes;
}

describe('contract', () => {
  test('docs/openapi.json is a valid OpenAPI 3.1 document', async () => {
    const api = await SwaggerParser.validate(JSON.parse(await readFile(SPEC_PATH, 'utf8')));
    assert.equal(api.openapi, '3.1.0');
  });

  test('every route in the code is in the contract, and vice versa', async () => {
    const code = await routesInCode();
    const contract = new Set();
    for (const [p, ops] of Object.entries(spec.paths)) for (const m of Object.keys(ops)) contract.add(`${m} ${p}`);
    const missingInSpec = [...code].filter((r) => !contract.has(r));
    const missingInCode = [...contract].filter((r) => !code.has(r));
    assert.deepEqual(missingInSpec, [], 'routes without a contract');
    assert.deepEqual(missingInCode, [], 'contract paths without a route');
  });

  test('public responses match their schemas', async () => {
    const { item } = (await h.createItem()).body;
    expectContract('get', '/api/health', await request(app).get('/api/health'));
    expectContract('get', '/api/config', await request(app).get('/api/config'));
    expectContract('get', '/api/items', await request(app).get('/api/items'));
    expectContract('get', '/api/items/{ref}', await request(app).get(`/api/items/${item.ref}`));
    expectContract('get', '/api/items/{ref}', await request(app).get('/api/items/AV-999'));
    const reserved = await h.reserve(item.ref);
    expectContract('post', '/api/orders', reserved);
    expectContract('post', '/api/orders', await h.reserve(item.ref));
    expectContract('post', '/api/orders', await h.reserve(item.ref, { customerName: '' }));
    expectContract('get', '/api/orders/{code}', await request(app).get(`/api/orders/${reserved.body.order.code}`));
    expectContract('get', '/api/items/sold', await request(app).get('/api/items/sold'));
    expectContract('post', '/api/events', await request(app).post('/api/events').set('User-Agent', 'Mozilla/5.0').send({ kind: 'view', ref: item.ref }));
  });

  test('owner responses match their schemas', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'owner@avari.test', password: 'test-password', client: 'mobile' });
    expectContract('post', '/api/auth/login', login);
    expectContract(
      'post',
      '/api/auth/login',
      await request(app).post('/api/auth/login').send({ email: 'owner@avari.test', password: 'x' }),
    );
    expectContract('get', '/api/auth/me', await h.admin('get', '/api/auth/me'));
    expectContract('post', '/api/auth/refresh', await h.admin('post', '/api/auth/refresh'));
    expectContract('get', '/api/admin/traffic', await h.admin('get', '/api/admin/traffic'));
    expectContract('post', '/api/auth/password', await h.admin('post', '/api/auth/password').send({ currentPassword: 'wrong', newPassword: 'new-password-1' }));
    expectContract('get', '/api/admin/summary', await h.admin('get', '/api/admin/summary'));
    const created = await h.createItem({ garment: 'Polo' });
    expectContract('post', '/api/admin/items', created);
    const id = created.body.item.id;
    expectContract('get', '/api/admin/items', await h.admin('get', '/api/admin/items'));
    expectContract('get', '/api/admin/items/{id}', await h.admin('get', `/api/admin/items/${id}`));
    expectContract('patch', '/api/admin/items/{id}', await h.admin('patch', `/api/admin/items/${id}`).send({ color: 'rojo' }));
    expectContract(
      'post',
      '/api/admin/items/{id}/sell',
      await h.admin('post', `/api/admin/items/${id}/sell`).send({ channel: 'whatsapp' }),
    );
    expectContract('post', '/api/admin/items/{id}/available', await h.admin('post', `/api/admin/items/${id}/available`));
    expectContract('post', '/api/admin/items/{id}/instagram', await h.admin('post', `/api/admin/items/${id}/instagram`));
    expectContract('post', '/api/admin/items/{id}/instagram/manual', await h.admin('post', `/api/admin/items/${id}/instagram/manual`));
    await h.reserve(created.body.item.ref);
    const orders = await h.admin('get', '/api/admin/orders?status=pending');
    expectContract('get', '/api/admin/orders', orders);
    const orderId = orders.body.orders[0].id;
    expectContract('post', '/api/admin/orders/{id}/confirm', await h.admin('post', `/api/admin/orders/${orderId}/confirm`));
    expectContract('post', '/api/admin/orders/{id}/cancel', await h.admin('post', `/api/admin/orders/${orderId}/cancel`));
    expectContract('delete', '/api/admin/items/{id}', await h.admin('delete', `/api/admin/items/${id}`));
    expectContract('get', '/api/admin/items/{id}', await h.admin('get', '/api/admin/items/999'));
    expectContract('post', '/api/auth/logout', await request(app).post('/api/auth/logout'));
  });

  test('finance and offer responses match their schemas', async () => {
    const bale = await h.admin('post', '/api/admin/purchases').send({ name: 'Paca enero', costCordobas: 3000, purchasedOn: '2026-01-10' });
    expectContract('post', '/api/admin/purchases', bale);
    const baleId = bale.body.purchase.id;
    expectContract('post', '/api/admin/purchases', await h.admin('post', '/api/admin/purchases').send({ name: '' }));
    const item = (await h.createItem({ priceCordobas: '500' }, { purchaseId: baleId })).body.item;
    expectContract('patch', '/api/admin/items/{id}/finance', await h.admin('patch', `/api/admin/items/${item.id}/finance`).send({ costCordobas: 120 }));
    expectContract('put', '/api/admin/items/{id}/offer', await h.admin('put', `/api/admin/items/${item.id}/offer`).send({ percentOff: 20 }));
    expectContract('put', '/api/admin/items/{id}/offer', await h.admin('put', `/api/admin/items/${item.id}/offer`).send({ priceCordobas: 9000 }));
    expectContract('get', '/api/items', await request(app).get('/api/items?offers=1'));
    expectContract('delete', '/api/admin/items/{id}/offer', await h.admin('delete', `/api/admin/items/${item.id}/offer`));
    const exp = await h.admin('post', '/api/admin/expenses').send({ kind: 'transporte', amountCordobas: 200, purchaseId: baleId });
    expectContract('post', '/api/admin/expenses', exp);
    expectContract('get', '/api/admin/expenses', await h.admin('get', '/api/admin/expenses'));
    await h.admin('post', `/api/admin/items/${item.id}/sell`).send({ channel: 'in_person', finalPriceCordobas: 450 });
    expectContract('get', '/api/admin/purchases', await h.admin('get', '/api/admin/purchases'));
    expectContract('get', '/api/admin/purchases/{id}', await h.admin('get', `/api/admin/purchases/${baleId}`));
    expectContract('patch', '/api/admin/purchases/{id}', await h.admin('patch', `/api/admin/purchases/${baleId}`).send({ supplier: 'Mercado' }));
    expectContract('delete', '/api/admin/purchases/{id}', await h.admin('delete', `/api/admin/purchases/${baleId}`));
    expectContract('get', '/api/admin/finance', await h.admin('get', '/api/admin/finance?from=2026-01-01&to=2026-12-31'));
    expectContract('get', '/api/admin/finance', await h.admin('get', '/api/admin/finance?from=2026-02-30'));
    expectContract('delete', '/api/admin/expenses/{id}', await h.admin('delete', `/api/admin/expenses/${exp.body.expense.id}`));
  });

  test('outside sales and capital responses match their schemas', async () => {
    expectContract('get', '/api/admin/capital', await h.admin('get', '/api/admin/capital'));
    expectContract('post', '/api/admin/capital/moves', await h.admin('post', '/api/admin/capital/moves').send({ kind: 'in', amountCordobas: 5 }));
    expectContract('post', '/api/admin/capital/moves', await h.admin('post', '/api/admin/capital/moves').send({ kind: 'start', amountCordobas: 1000, savedCordobas: 100 }));
    const sale = await h.admin('post', '/api/admin/outside-sales').send({ description: 'Mercado', amountCordobas: 300, costCordobas: 100 });
    expectContract('post', '/api/admin/outside-sales', sale);
    expectContract('post', '/api/admin/outside-sales', await h.admin('post', '/api/admin/outside-sales').send({ description: '' }));
    expectContract('get', '/api/admin/outside-sales', await h.admin('get', '/api/admin/outside-sales'));
    const moved = await h.admin('post', '/api/admin/capital/moves').send({ kind: 'save', amountCordobas: 50, note: 'ahorro' });
    expectContract('post', '/api/admin/capital/moves', moved);
    expectContract('get', '/api/admin/capital', await h.admin('get', '/api/admin/capital'));
    expectContract('delete', '/api/admin/capital/moves/{id}', await h.admin('delete', `/api/admin/capital/moves/${moved.body.movements[0].moveId}`));
    expectContract('delete', '/api/admin/capital/moves/{id}', await h.admin('delete', '/api/admin/capital/moves/999999'));
    expectContract('delete', '/api/admin/outside-sales/{id}', await h.admin('delete', `/api/admin/outside-sales/${sale.body.sale.id}`));
    expectContract('delete', '/api/admin/outside-sales/{id}', await h.admin('delete', '/api/admin/outside-sales/999999'));
  });

  test('owner lists responses match their schemas', async () => {
    expectContract('get', '/api/admin/lists', await h.admin('get', '/api/admin/lists'));
    const added = await h.admin('post', '/api/admin/lists/brand').send({ label: 'Contract Brand' });
    expectContract('post', '/api/admin/lists/{list}', added);
    expectContract('post', '/api/admin/lists/{list}', await h.admin('post', '/api/admin/lists/brand').send({ label: '' }));
    expectContract('patch', '/api/admin/lists/{list}/{optionId}', await h.admin('patch', `/api/admin/lists/brand/${added.body.id}`).send({ isDefault: true }));
    expectContract('patch', '/api/admin/lists/{list}/{optionId}', await h.admin('patch', '/api/admin/lists/brand/999999').send({ archived: true }));
  });

  test('gallery responses match their schemas', async () => {
    const item = (await h.createItem({ condition: 'como_nueva' })).body.item;
    const added = await h.admin('post', `/api/admin/items/${item.id}/photos`).field('label', 'espalda').attach('photo', h.JPEG, 'b.jpg');
    expectContract('post', '/api/admin/items/{id}/photos', added);
    expectContract('post', '/api/admin/items/{id}/photos', await h.admin('post', `/api/admin/items/${item.id}/photos`));
    const extraId = added.body.item.photos[1].id;
    expectContract('post', '/api/admin/items/{id}/photos/{photoId}/cover', await h.admin('post', `/api/admin/items/${item.id}/photos/${extraId}/cover`));
    expectContract('get', '/api/admin/items/{id}/photos/{photoId}/file', await h.admin('get', `/api/admin/items/${item.id}/photos/${extraId}/file`));
    expectContract('delete', '/api/admin/items/{id}/photos/{photoId}', await h.admin('delete', `/api/admin/items/${item.id}/photos/${extraId}`));
    expectContract('delete', '/api/admin/items/{id}/photos/{photoId}', await h.admin('delete', `/api/admin/items/${item.id}/photos/999999`));
    expectContract('get', '/api/items/{ref}', await request(app).get(`/api/items/${item.ref}`));
  });

  // Runs last: a route added to the contract without a response check fails here.
  test('every operation in the contract is exercised by these tests', () => {
    const all = Object.entries(spec.paths).flatMap(([p, ops]) => Object.keys(ops).map((m) => `${m} ${p}`));
    assert.deepEqual(all.filter((op) => !exercised.has(op)), []);
  });
});
