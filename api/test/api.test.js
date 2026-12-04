// End-to-end API tests against an in-memory MongoDB.
// Run: npm test   (inside api/)
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.ADMIN_PASSWORD = 'test-password';
process.env.JWT_SECRET = 'test-secret';
process.env.WHATSAPP_NUMBER = '505 8888 0000';
process.env.CLOUDINARY_URL = '';

const { createApp } = await import('../src/app.js');
const { config } = await import('../src/config.js');
const { Item } = await import('../src/models/Item.js');
const { Order } = await import('../src/models/Order.js');

let mongo;
let app;
let token;

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0xff, 0xd9]);

function createItem(fields = {}, extra = {}) {
  const req = request(app).post('/api/admin/items').set('Authorization', `Bearer ${token}`);
  const data = { garment: 'Camisa', brand: 'Adidas', size: 'M', color: 'azul', category: 'deportiva', priceCordobas: '350', ...fields };
  Object.entries({ ...data, ...extra }).forEach(([k, v]) => req.field(k, v));
  return req.attach('photo', JPEG, { filename: 'camisa.jpg', contentType: 'image/jpeg' });
}

function reserve(ref, overrides = {}) {
  return request(app)
    .post('/api/orders')
    .send({ itemRef: ref, customerName: 'Ana', customerPhone: '8888 1234', paymentMethod: 'transfer', ...overrides });
}

const admin = (method, url) => request(app)[method](url).set('Authorization', `Bearer ${token}`);

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  app = createApp();
  const res = await request(app).post('/api/auth/login').send({ password: 'test-password' });
  token = res.body.token;
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([Item.deleteMany({}), Order.deleteMany({})]);
});

describe('auth', () => {
  test('rejects a wrong password and protects admin routes', async () => {
    const bad = await request(app).post('/api/auth/login').send({ password: 'nope' });
    assert.equal(bad.status, 401);
    const noToken = await request(app).get('/api/admin/items');
    assert.equal(noToken.status, 401);
    assert.ok(token);
  });
});

describe('publishing a garment', () => {
  test('creates an item with a short reference visible in the public catalog', async () => {
    const res = await createItem();
    assert.equal(res.status, 201);
    const { item } = res.body;
    assert.match(item.ref, /^AV-\d{3}$/);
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
    assert.equal(await Item.countDocuments(), 1);
  });

  test('validates required fields and the photo', async () => {
    const res = await createItem({ size: '', priceCordobas: '0', category: 'otra' });
    assert.equal(res.status, 400);
    assert.deepEqual(res.body.fields.sort(), ['category', 'priceCordobas', 'size']);

    const noPhoto = await admin('post', '/api/admin/items').field('garment', 'Camisa').field('size', 'M').field('category', 'casual').field('priceCordobas', '100');
    assert.equal(noPhoto.status, 400);
  });
});

describe('reservations', () => {
  test('only one of many simultaneous reservations wins', async () => {
    const { item } = (await createItem()).body;
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => reserve(item.ref, { customerName: `Cliente ${i}` })));
    const statuses = results.map((r) => r.status).sort();
    assert.equal(statuses.filter((s) => s === 201).length, 1, `statuses: ${statuses}`);
    assert.equal(statuses.filter((s) => s === 409).length, 11);
    assert.equal(await Order.countDocuments(), 1);
    const stored = await Item.findOne({ ref: item.ref });
    assert.equal(stored.status, 'reserved');
  });

  test('the order exists right away and includes payment instructions and the WhatsApp notice', async () => {
    const { item } = (await createItem()).body;
    const res = await reserve(item.ref);
    assert.equal(res.status, 201);
    const { order } = res.body;
    assert.match(order.code, /^[A-Z2-9]{6}$/);
    assert.equal(order.status, 'pending');
    assert.equal(order.payment.method, 'transfer');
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
    const { order } = (await reserve(item.ref, { paymentMethod: 'cash' })).body;
    const [stored] = await Order.find({ code: order.code });

    const ok = await admin('post', `/api/admin/orders/${stored._id}/confirm`);
    assert.equal(ok.status, 200);
    assert.equal(ok.body.order.status, 'confirmed');
    const sold = await Item.findOne({ ref: item.ref });
    assert.equal(sold.status, 'sold');
    assert.equal(sold.saleChannel, 'web');
    assert.equal(sold.activeOrder, null);

    const again = await admin('post', `/api/admin/orders/${stored._id}/cancel`);
    assert.equal(again.status, 409);

    const catalog = await request(app).get('/api/items');
    assert.equal(catalog.body.items.length, 0, 'sold items leave the catalog');
    const page = await request(app).get(`/api/items/${item.ref}`);
    assert.equal(page.body.item.status, 'sold', 'but their page still says Vendida');
  });

  test('releasing a reservation puts the item back in the catalog', async () => {
    const { item } = (await createItem()).body;
    await reserve(item.ref);
    const [stored] = await Order.find();
    const res = await admin('post', `/api/admin/orders/${stored._id}/cancel`);
    assert.equal(res.body.order.status, 'cancelled');
    assert.equal((await Item.findOne({ ref: item.ref })).status, 'available');
    assert.equal((await reserve(item.ref)).status, 201, 'can be reserved again');
  });

  test('rejects invalid customer data', async () => {
    const { item } = (await createItem()).body;
    const res = await reserve(item.ref, { customerName: '', customerPhone: '12', paymentMethod: 'card' });
    assert.equal(res.status, 400);
    assert.equal((await Item.findOne({ ref: item.ref })).status, 'available');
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
    assert.equal(list.body.items.some((i) => i.ref === a.ref), false);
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
    return Item.create({
      ref: 'AV-900', garment: 'Camisa', size: 'M', category: 'casual', priceCordobas: 300,
      photo: { provider: 'local', key: 'x.jpg', url: 'https://example.com/x.jpg' },
    });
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
    const res = await admin('post', `/api/admin/items/${item._id}/instagram`);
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

    const res = await admin('post', `/api/admin/items/${item._id}/instagram`);
    assert.equal(res.body.item.instagram.status, 'published');
    assert.equal(res.body.item.instagram.mediaId, 'M1');

    const before = calls.length;
    const retry = await admin('post', `/api/admin/items/${item._id}/instagram`);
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
    const failed = await admin('post', `/api/admin/items/${item._id}/instagram`);
    assert.equal(failed.body.item.instagram.status, 'failed');
    assert.match(failed.body.item.instagram.lastError, /network timeout/);

    // Meta actually published it. The retry must notice and not publish again.
    const calls = fakeGraph({
      'GET C2': () => ({ status_code: 'PUBLISHED' }),
      'GET IG1/media': () => ({ data: [{ id: 'M2', caption: 'Camisa · Ref. AV-900', permalink: 'https://instagram.com/p/xyz' }] }),
    });
    const retry = await admin('post', `/api/admin/items/${item._id}/instagram`);
    assert.equal(retry.body.item.instagram.status, 'published');
    assert.equal(retry.body.item.instagram.mediaId, 'M2');
    assert.ok(!calls.includes('POST IG1/media_publish'));
    assert.ok(!calls.includes('POST IG1/media'));
  });
});
