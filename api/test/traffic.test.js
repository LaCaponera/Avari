// Website counters and the "Sitio web" card of the finance panel.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import request from 'supertest';

process.env.RATE_LIMITS = 'off';
const { setup, helpers, db } = await import('./helpers.js');
const { localDay } = await import('../src/services/finance.js');

let app;
let h;
before(async () => {
  let token;
  ({ app, token } = await setup());
  h = helpers(app, token);
});
after(() => db().close());

const BROWSER = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';
const send = (body, ua = BROWSER) => request(app).post('/api/events').set('User-Agent', ua).send(body);
const today = localDay(Date.now());

describe('website counters', () => {
  test('counts visits, views, WhatsApp and Instagram taps; stores nothing about the visitor', async () => {
    const item = (await h.createItem({ garment: 'Chaqueta', brand: "Levi's" })).body.item;
    for (const body of [{ kind: 'visit' }, { kind: 'visit' }, { kind: 'view' }, { kind: 'view', ref: item.ref }, { kind: 'view', ref: item.ref.toLowerCase() }, { kind: 'whatsapp', ref: item.ref }, { kind: 'instagram' }]) {
      assert.equal((await send(body)).status, 204);
    }
    const cols = (await db().query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'site_stats' ORDER BY ordinal_position`)).rows.map((r) => r.column_name);
    assert.deepEqual(cols, ['store_id', 'day', 'kind', 'ref', 'hits']); // no IP, no user agent, no session
    const res = await h.admin('get', `/api/admin/traffic?from=${today}&to=${today}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.visits, 2);
    assert.equal(res.body.pageViews, 3);
    assert.equal(res.body.whatsapp, 1);
    assert.equal(res.body.instagram, 1);
    assert.equal(res.body.rates.whatsappPerVisitPct, 50);
    assert.deepEqual(res.body.topItems, [{ ref: item.ref, title: "Chaqueta Levi's", status: 'available', views: 2, whatsapp: 1 }]);
    assert.deepEqual(res.body.byDay, [{ day: today, visits: 2, whatsapp: 1 }]);
  });

  test('bots, link previews, uptime checks and junk are ignored (still 204)', async () => {
    const before = (await h.admin('get', `/api/admin/traffic?from=${today}&to=${today}`)).body.visits;
    for (const ua of ['Googlebot/2.1', 'facebookexternalhit/1.1', 'WhatsApp/2.23', 'cron-job.org', '']) {
      assert.equal((await send({ kind: 'visit' }, ua)).status, 204);
    }
    assert.equal((await send({ kind: 'drop table' })).status, 204);
    assert.equal((await send({ kind: 'view', ref: "'; DROP TABLE items; --" })).status, 204);
    const after = await h.admin('get', `/api/admin/traffic?from=${today}&to=${today}`);
    assert.equal(after.body.visits, before);
    assert.equal(after.body.topItems.some((t) => t.ref.includes('DROP')), false);
  });

  test('reservations of the period: created, confirmed, expired, released', async () => {
    const a = (await h.createItem({ garment: 'Camisa' })).body.item;
    const b = (await h.createItem({ garment: 'Blusa' })).body.item;
    const c = (await h.createItem({ garment: 'Falda' })).body.item;
    const oa = (await h.reserve(a.ref)).body.order;
    await h.reserve(b.ref);
    const oc = (await h.reserve(c.ref)).body.order;
    const ids = (await db().query('SELECT id, code FROM orders')).rows;
    const id = (code) => ids.find((r) => r.code === code).id;
    await h.admin('post', `/api/admin/orders/${id(oa.code)}/confirm`).send({});
    await db().query(`UPDATE orders SET status = 'cancelled', cancel_reason = 'expired', cancelled_at = now() WHERE id = $1`, [id(oc.code)]);
    const r = (await h.admin('get', `/api/admin/traffic?from=${today}&to=${today}`)).body;
    assert.deepEqual(r.reservations, { created: 3, confirmed: 1, pending: 1, expired: 1, released: 0 });
    assert.equal(r.rates.confirmedPct, 33.3);
    assert.equal(r.rates.reservationsPerVisitPct, 150); // 3 reservations, 2 visits today
  });

  test('only the owner sees it', async () => {
    assert.equal((await request(app).get('/api/admin/traffic')).status, 401);
  });
});
