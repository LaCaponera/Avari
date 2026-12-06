// End-to-end API tests against an in-memory PostgreSQL (PGlite) migrated with
// the production SQL. Run: npm test (inside api/)
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import request from 'supertest';

process.env.RATE_LIMITS = 'off'; // functional tests; limits are tested in security.test.js
const { setup, resetData, helpers, db, config } = await import('./helpers.js');

let app;
let token;
let admin;
let createItem;
let reserve;

before(async () => {
  ({ app, token } = await setup());
  ({ admin, createItem, reserve } = helpers(app, token));
});
after(() => db().close());
beforeEach(resetData);

const pendingOrderId = async () => (await admin('get', '/api/admin/orders?status=pending')).body.orders[0].id;

describe('auth', () => {
  test('wrong password is rejected without saying which part was wrong', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'owner@avari.test', password: 'nope' });
    assert.equal(res.status, 401);
    assert.equal(res.body.error, 'Correo o contraseña incorrectos.');
    const unknown = await request(app).post('/api/auth/login').send({ email: 'x@y.z', password: 'nope' });
    assert.equal(unknown.body.error, res.body.error);
  });

  test('the web gets an HttpOnly, Secure, SameSite=Strict cookie and never sees the token', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('X-Forwarded-Proto', 'https')
      .send({ email: 'owner@avari.test', password: 'test-password' });
    assert.equal(res.status, 200);
    assert.equal(res.body.token, undefined);
    const cookie = res.headers['set-cookie'][0];
    assert.match(cookie, /^avari_session=/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /Secure/);
    assert.match(cookie, /SameSite=Strict/);
    assert.match(cookie, /Path=\/api/);

    const me = await request(app).get('/api/auth/me').set('Cookie', cookie.split(';')[0]);
    assert.equal(me.body.user.email, 'owner@avari.test');

    const out = await request(app).post('/api/auth/logout');
    assert.match(out.headers['set-cookie'][0], /avari_session=;/);
  });

  test('the phone app gets a bearer token for its keychain', async () => {
    const me = await admin('get', '/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.user.role, 'owner');
  });

  test('passwords are stored as bcrypt hashes', async () => {
    const { rows } = await db().query('SELECT password_hash FROM users');
    assert.match(rows[0].password_hash, /^\$2[aby]\$12\$/);
    assert.ok(!rows[0].password_hash.includes('test-password'));
  });

  test('owner routes need a session', async () => {
    assert.equal((await request(app).get('/api/admin/items')).status, 401);
    assert.equal((await admin('get', '/api/admin/items', 'not-a-token')).status, 401);
  });
});

describe('publishing a garment', () => {
  test('creates an item with a short reference visible in the public catalog', async () => {
    const res = await createItem();
    assert.equal(res.status, 201);
    const { item } = res.body;
    assert.equal(item.ref, 'AV-001');
    assert.equal(item.status, 'available');
    assert.equal(item.title, 'Camisa Adidas');
    assert.equal(item.priceLabel, 'C$350');
    assert.match(item.caption, new RegExp(`Ref\\. ${item.ref}`));
    assert.match(item.whatsappUrl, /^https:\/\/wa\.me\/50588880000\?text=/);

    const list = await request(app).get('/api/items?category=deportiva');
    assert.equal(list.body.items.length, 1);
    assert.equal(list.body.items[0].ref, item.ref);
    assert.equal(list.body.items[0].caption, undefined, 'admin fields are not public');

    const detail = await request(app).get(`/api/items/${item.ref.toLowerCase()}`);
    assert.equal(detail.status, 200);
  });

  test('a retried upload with the same clientRequestId does not duplicate the item', async () => {
    const first = await createItem({}, { clientRequestId: 'draft-123' });
    const second = await createItem({}, { clientRequestId: 'draft-123' });
    assert.equal(first.status, 201);
    assert.equal(second.status, 200);
    assert.equal(second.body.duplicate, true);
    assert.equal(second.body.item.ref, first.body.item.ref);
    const { rows } = await db().query('SELECT count(*)::int AS n FROM items');
    assert.equal(rows[0].n, 1);
  });

  test('validates required fields and the photo', async () => {
    const res = await createItem({ size: '', priceCordobas: '0', category: 'otra' });
    assert.equal(res.status, 400);
    assert.deepEqual(res.body.fields.sort(), ['category', 'priceCordobas', 'size']);
    const noPhoto = await admin('post', '/api/admin/items').send({ garment: 'Camisa', size: 'M', category: 'casual', priceCordobas: 300 });
    assert.equal(noPhoto.status, 400);
  });

  test('editing keeps untouched fields; archiving hides the garment', async () => {
    const { item } = (await createItem()).body;
    const edited = await admin('patch', `/api/admin/items/${item.id}`).send({ priceCordobas: 400 });
    assert.equal(edited.body.item.priceCordobas, 400);
    assert.equal(edited.body.item.brand, 'Adidas');
    assert.equal((await admin('delete', `/api/admin/items/${item.id}`)).status, 204);
    assert.equal((await request(app).get(`/api/items/${item.ref}`)).status, 404);
  });
});

describe('reservations', () => {
  test('only one of many simultaneous reservations wins', async () => {
    const { item } = (await createItem()).body;
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        reserve(item.ref, { customerName: `Cliente ${i}`, customerPhone: `8888 00${String(i).padStart(2, '0')}` }),
      ),
    );
    const statuses = results.map((r) => r.status).sort();
    assert.equal(statuses.filter((s) => s === 201).length, 1, `statuses: ${statuses}`);
    assert.equal(statuses.filter((s) => s === 409).length, 11);
    const { rows } = await db().query("SELECT count(*)::int AS n FROM orders WHERE status = 'pending'");
    assert.equal(rows[0].n, 1);
    const stored = await request(app).get(`/api/items/${item.ref}`);
    assert.equal(stored.body.item.status, 'reserved');
  });

  test('the order exists right away and includes payment instructions and the WhatsApp notice', async () => {
    const { item } = (await createItem()).body;
    const res = await reserve(item.ref);
    assert.equal(res.status, 201);
    const { order } = res.body;
    assert.match(order.code, /^[A-Z2-9]{10}$/);
    assert.equal(order.status, 'pending');
    assert.equal(order.payment.method, 'transfer');
    assert.ok(new Date(order.expiresAt) - new Date(order.createdAt) >= 24 * 3600 * 1000 - 1000, 'held for 24 hours');
    const text = decodeURIComponent(order.notifyWhatsappUrl.split('text=')[1]);
    assert.match(text, /^Hola, Avari\. Acabo de apartar la prenda AV-\d{3}/);
    assert.ok(text.includes(order.code));

    const lookup = await request(app).get(`/api/orders/${order.code}`);
    assert.equal(lookup.body.order.status, 'pending');
    assert.equal(lookup.body.order.customerPhone, undefined, 'phone is not exposed publicly');

    const pending = await admin('get', '/api/admin/orders?status=pending');
    assert.equal(pending.body.orders.length, 1);
    assert.equal(pending.body.orders[0].customerPhone, '50588881234');
  });

  test('confirming payment sells the item; confirming twice fails', async () => {
    const { item } = (await createItem()).body;
    await reserve(item.ref, { paymentMethod: 'cash' });
    const id = await pendingOrderId();

    const ok = await admin('post', `/api/admin/orders/${id}/confirm`);
    assert.equal(ok.status, 200);
    assert.equal(ok.body.order.status, 'confirmed');
    const sold = (await admin('get', `/api/admin/items/${item.id}`)).body.item;
    assert.equal(sold.status, 'sold');
    assert.equal(sold.saleChannel, 'web');
    assert.equal(sold.activeOrder, null);

    const again = await admin('post', `/api/admin/orders/${id}/cancel`);
    assert.equal(again.status, 409);

    const catalog = await request(app).get('/api/items');
    assert.equal(catalog.body.items.length, 0, 'sold items leave the catalog');
    const page = await request(app).get(`/api/items/${item.ref}`);
    assert.equal(page.body.item.status, 'sold', 'but their page still says Vendida');
  });

  test('releasing a reservation puts the item back in the catalog', async () => {
    const { item } = (await createItem()).body;
    await reserve(item.ref);
    const res = await admin('post', `/api/admin/orders/${await pendingOrderId()}/cancel`);
    assert.equal(res.body.order.status, 'cancelled');
    assert.equal((await request(app).get(`/api/items/${item.ref}`)).body.item.status, 'available');
    assert.equal((await reserve(item.ref)).status, 201, 'can be reserved again');
  });

  test('a reservation not paid within 24 hours expires and frees the garment', async () => {
    const { item } = (await createItem()).body;
    await reserve(item.ref);
    await db().query("UPDATE orders SET expires_at = now() - interval '1 minute'");
    const orders = await admin('get', '/api/admin/orders');
    assert.equal(orders.body.orders[0].status, 'cancelled');
    assert.equal(orders.body.orders[0].cancelReason, 'expired');
    assert.equal((await request(app).get(`/api/items/${item.ref}`)).body.item.status, 'available');
  });

  test('rejects invalid customer data', async () => {
    const { item } = (await createItem()).body;
    const res = await reserve(item.ref, { customerName: '', customerPhone: '12', paymentMethod: 'card' });
    assert.equal(res.status, 400);
    assert.equal((await request(app).get(`/api/items/${item.ref}`)).body.item.status, 'available');
  });

  test('the database itself refuses a second pending order for the same garment', async () => {
    const { item } = (await createItem()).body;
    await reserve(item.ref);
    await assert.rejects(
      db().query(
        `INSERT INTO orders (store_id, code, item_id, customer_id, payment_method, price_cordobas, expires_at)
         SELECT store_id, 'ZZZZZZZZZZ', item_id, customer_id, payment_method, price_cordobas, expires_at FROM orders LIMIT 1`,
      ),
      /orders_one_pending_per_item/,
    );
  });
});

describe('direct sales', () => {
  test('sells from available, blocks reserved items, and can be undone', async () => {
    const a = (await createItem()).body.item;
    const sold = await admin('post', `/api/admin/items/${a.id}/sell`).send({ channel: 'instagram' });
    assert.equal(sold.body.item.status, 'sold');
    assert.equal(sold.body.item.saleChannel, 'instagram');

    const undo = await admin('post', `/api/admin/items/${a.id}/available`);
    assert.equal(undo.body.item.status, 'available');

    const b = (await createItem()).body.item;
    await reserve(b.ref);
    const blocked = await admin('post', `/api/admin/items/${b.id}/sell`).send({ channel: 'in_person' });
    assert.equal(blocked.status, 409);
  });

  test('sold pieces leave the catalog and appear in the recently sold list', async () => {
    const a = (await createItem()).body.item;
    await admin('post', `/api/admin/items/${a.id}/sell`).send({ channel: 'in_person' });
    const list = await request(app).get('/api/items');
    assert.equal(
      list.body.items.some((i) => i.ref === a.ref),
      false,
    );
    const sold = await request(app).get('/api/items/sold?limit=4');
    assert.equal(sold.status, 200);
    assert.equal(sold.body.items[0].ref, a.ref);
    assert.equal(sold.body.items[0].status, 'sold');
    assert.equal(sold.body.items[0].caption, undefined, 'admin fields are not public');
  });
});

describe('instagram publishing', () => {
  const realFetch = globalThis.fetch;
  after(() => {
    globalThis.fetch = realFetch;
    config.instagram.userId = '';
    config.instagram.accessToken = '';
  });

  async function itemWithPublicPhoto() {
    const { rows: ph } = await db().query(
      `INSERT INTO photos (provider, key, url) VALUES ('local', 'x.jpg', 'https://example.com/x.jpg') RETURNING id`,
    );
    const { rows } = await db().query(
      `INSERT INTO items (store_id, ref, garment, size, category_key, price_cordobas, photo_id)
       VALUES (1, 'AV-900', 'Camisa', 'M', 'casual', 300, $1) RETURNING id`,
      [ph[0].id],
    );
    return rows[0];
  }

  function fakeGraph(handlers) {
    const calls = [];
    globalThis.fetch = async (url, opts = {}) => {
      const u = new URL(url);
      const key = `${opts.method || 'GET'} ${u.pathname.split('/').slice(2).join('/')}`;
      calls.push(key);
      const handler = handlers[key];
      if (!handler) throw new Error(`unexpected call ${key}`);
      const body = await handler(opts.body ? new URLSearchParams(opts.body) : u.searchParams);
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    return calls;
  }

  test('explains when the API is not configured', async () => {
    const item = await itemWithPublicPhoto();
    const res = await admin('post', `/api/admin/items/${item.id}/instagram`);
    assert.equal(res.status, 409);
    assert.match(res.body.error, /Compartir en Instagram/);
  });

  test('publishes once and a retry does not post again', async () => {
    config.instagram.userId = 'IG1';
    config.instagram.accessToken = 'tok';
    const item = await itemWithPublicPhoto();
    const calls = fakeGraph({
      'POST IG1/media': (p) => {
        assert.equal(p.get('image_url'), 'https://example.com/x.jpg');
        assert.match(p.get('caption'), /Ref\. AV-900/);
        return { id: 'C1' };
      },
      'GET C1': () => ({ status_code: 'FINISHED' }),
      'POST IG1/media_publish': () => ({ id: 'M1' }),
      'GET M1': () => ({ permalink: 'https://instagram.com/p/abc' }),
    });

    const res = await admin('post', `/api/admin/items/${item.id}/instagram`);
    assert.equal(res.body.item.instagram.status, 'published');
    assert.equal(res.body.item.instagram.mediaId, 'M1');

    const before = calls.length;
    const retry = await admin('post', `/api/admin/items/${item.id}/instagram`);
    assert.equal(retry.body.item.instagram.mediaId, 'M1');
    assert.equal(calls.length, before, 'no Graph calls on retry after success');
  });

  test('after a lost response, a retry recovers the post instead of duplicating it', async () => {
    config.instagram.userId = 'IG1';
    config.instagram.accessToken = 'tok';
    const item = await itemWithPublicPhoto();

    fakeGraph({
      'POST IG1/media': () => ({ id: 'C2' }),
      'GET C2': () => ({ status_code: 'FINISHED' }),
      'POST IG1/media_publish': () => {
        throw new Error('network timeout');
      },
    });
    const failed = await admin('post', `/api/admin/items/${item.id}/instagram`);
    assert.equal(failed.body.item.instagram.status, 'failed');
    assert.match(failed.body.item.instagram.lastError, /network timeout/);

    // Meta actually published it. The retry must notice and not publish again.
    const calls = fakeGraph({
      'GET C2': () => ({ status_code: 'PUBLISHED' }),
      'GET IG1/media': () => ({ data: [{ id: 'M2', caption: 'Camisa · Ref. AV-900', permalink: 'https://instagram.com/p/xyz' }] }),
    });
    const retry = await admin('post', `/api/admin/items/${item.id}/instagram`);
    assert.equal(retry.body.item.instagram.status, 'published');
    assert.equal(retry.body.item.instagram.mediaId, 'M2');
    assert.ok(!calls.includes('POST IG1/media_publish'));
    assert.ok(!calls.includes('POST IG1/media'));
  });

  test('a garment with several photos is published as one carousel, cover first', async () => {
    config.instagram.userId = 'IG1';
    config.instagram.accessToken = 'tok';
    const photo = async (key) =>
      (await db().query(`INSERT INTO photos (provider, key, url) VALUES ('local', $1, $2) RETURNING id`, [key, `https://example.com/${key}`])).rows[0].id;
    const cover = await photo('front.jpg');
    const { rows } = await db().query(
      `INSERT INTO items (store_id, ref, garment, size, category_key, price_cordobas, photo_id)
       VALUES (1, 'AV-901', 'Camisa', 'M', 'casual', 300, $1) RETURNING id`,
      [cover],
    );
    const id = rows[0].id;
    await db().query(`INSERT INTO item_photos (item_id, photo_id, position, label) VALUES ($1, $2, 1, 'espalda'), ($1, $3, 2, 'etiqueta')`, [
      id,
      await photo('back.jpg'),
      await photo('tag.jpg'),
    ]);

    const children = [];
    let carousel = null;
    const calls = fakeGraph({
      'POST IG1/media': (p) => {
        if (p.get('media_type') === 'CAROUSEL') {
          carousel = p;
          return { id: 'CAR' };
        }
        assert.equal(p.get('is_carousel_item'), 'true');
        assert.equal(p.get('caption'), null, 'children carry no caption');
        children.push(p.get('image_url'));
        return { id: `K${children.length}` };
      },
      'GET K1': () => ({ status_code: 'FINISHED' }),
      'GET K2': () => ({ status_code: 'FINISHED' }),
      'GET K3': () => ({ status_code: 'FINISHED' }),
      'GET CAR': () => ({ status_code: 'FINISHED' }),
      'POST IG1/media_publish': (p) => {
        assert.equal(p.get('creation_id'), 'CAR');
        return { id: 'M3' };
      },
      'GET M3': () => ({ permalink: 'https://instagram.com/p/car' }),
    });

    const res = await admin('post', `/api/admin/items/${id}/instagram`);
    assert.equal(res.body.item.instagram.status, 'published');
    assert.deepEqual(children, ['https://example.com/front.jpg', 'https://example.com/back.jpg', 'https://example.com/tag.jpg']);
    assert.equal(carousel.get('children'), 'K1,K2,K3');
    assert.match(carousel.get('caption'), /Ref\. AV-901/);
    assert.equal(calls.filter((c) => c === 'POST IG1/media_publish').length, 1);
  });
});
