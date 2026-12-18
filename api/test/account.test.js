// The owner's session and password: staying logged in, changing the password,
// and emptying the store before going live (scripts/reset-store.mjs).
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import request from 'supertest';

process.env.RATE_LIMITS = 'off';
const { setup, helpers, db, JPEG } = await import('./helpers.js');
const { resetStore, countStore } = await import('../src/services/resetStore.js');
const { publicStoreId } = await import('../src/repos/reference.js');

let app;
let h;
let token;
before(async () => {
  ({ app, token } = await setup());
  h = helpers(app, token);
});
after(() => db().close());

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const login = (password, client = 'mobile') => request(app).post('/api/auth/login').send({ email: 'owner@avari.test', password, client });

describe('staying logged in', () => {
  test('the app renews its session: a new token for the same owner', async () => {
    const res = await h.admin('post', '/api/auth/refresh');
    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, 'owner@avari.test');
    assert.ok(res.body.token && res.body.token !== '');
    assert.equal((await h.admin('get', '/api/auth/me', res.body.token)).status, 200);
  });

  test('the web panel renews its cookie instead (no token in the body)', async () => {
    const web = await login('test-password', 'web');
    const cookie = web.headers['set-cookie'][0].split(';')[0];
    const res = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.token, undefined);
    assert.match(res.headers['set-cookie'][0], /avari_session=.+HttpOnly/i);
  });

  test('a session lasts 30 days', async () => {
    const { token: t } = (await login('test-password')).body;
    const payload = JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString());
    assert.equal(payload.exp - payload.iat, 30 * 24 * 60 * 60);
  });

  test('no session, no renewal', async () => {
    assert.equal((await request(app).post('/api/auth/refresh')).status, 401);
  });
});

describe('changing the password', () => {
  test('a wrong current password is a 400 (the app must not log out on a typo)', async () => {
    const res = await h.admin('post', '/api/auth/password').send({ currentPassword: 'nope', newPassword: 'otra-clave-1' });
    assert.equal(res.status, 400);
    assert.deepEqual(res.body.fields, ['currentPassword']);
  });

  test('too short, too long or the same one is refused', async () => {
    for (const newPassword of ['corta', 'x'.repeat(73), 'test-password']) {
      const res = await h.admin('post', '/api/auth/password').send({ currentPassword: 'test-password', newPassword });
      assert.equal(res.status, 400, newPassword.slice(0, 10));
    }
  });

  test('after a change: the new password works, the old one and older sessions do not', async () => {
    const other = (await login('test-password')).body.token; // e.g. the brother's second phone
    await wait(1100); // sessions are stamped to the second
    const res = await h.admin('post', '/api/auth/password').send({ currentPassword: 'test-password', newPassword: 'clave-nueva-2026' });
    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    // This phone keeps working with the token it just got.
    assert.equal((await h.admin('get', '/api/auth/me', res.body.token)).status, 200);
    // Every session opened before the change is over.
    assert.equal((await h.admin('get', '/api/auth/me', other)).status, 401);
    assert.equal((await h.admin('get', '/api/auth/me', token)).status, 401);
    assert.equal((await login('test-password')).status, 401);
    const fresh = await login('clave-nueva-2026');
    assert.equal(fresh.status, 200);
    token = fresh.body.token;
    h = helpers(app, token);
  });
});

describe('emptying the store before going live', () => {
  test('deletes garments, photos, orders, customers, bales and expenses; keeps the owner', async () => {
    const bale = (await h.admin('post', '/api/admin/purchases').send({ name: 'Paca de prueba', costCordobas: 1000 })).body.purchase;
    await h.admin('post', '/api/admin/expenses').send({ kind: 'transporte', amountCordobas: 100, purchaseId: bale.id });
    const a = (await h.createItem({ garment: 'Camisa' }).attach('photos', JPEG, { filename: 'b.jpg', contentType: 'image/jpeg' })).body.item;
    await h.createItem({ garment: 'Blusa' });
    assert.equal((await h.reserve(a.ref)).status, 201);

    const result = await resetStore(publicStoreId());
    assert.equal(result.deleted.items, 2);
    assert.equal(result.photos, 3); // two covers + one extra photo
    assert.deepEqual(await countStore(publicStoreId()), { items: 0, orders: 0, customers: 0, purchases: 0, expenses: 0 });
    assert.equal((await db().query('SELECT count(*)::int AS n FROM photos')).rows[0].n, 0);
    assert.deepEqual((await request(app).get('/api/items')).body.items, []);

    // The owner still logs in, and numbering starts again.
    assert.equal((await h.admin('get', '/api/auth/me')).status, 200);
    const next = (await h.createItem({ garment: 'Cartera', size: 'Única' })).body.item;
    assert.equal(next.ref, 'AV-001');
  });
});
