// Several photos per garment, and its condition.
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import request from 'supertest';

process.env.RATE_LIMITS = 'off';
const { setup, helpers, resetData, db, JPEG } = await import('./helpers.js');

let app;
let h;
before(async () => {
  let token;
  ({ app, token } = await setup());
  h = helpers(app, token);
});
beforeEach(() => resetData());
after(() => db().close());

const fields = { garment: 'Camisa', brand: 'Nike', size: 'M', category: 'casual', priceCordobas: '400' };
function createWith(extraCount, labels = '') {
  const req = h.admin('post', '/api/admin/items');
  Object.entries(fields).forEach(([k, v]) => req.field(k, v));
  if (labels) req.field('photoLabels', labels);
  req.attach('photo', JPEG, 'cover.jpg');
  for (let i = 0; i < extraCount; i++) req.attach('photos', JPEG, `extra-${i}.jpg`);
  return req;
}

describe('gallery', () => {
  test('a garment is published with its cover and extra photos, in order and labeled', async () => {
    const res = await createWith(3, 'espalda,etiqueta,uso');
    assert.equal(res.status, 201);
    const photos = res.body.item.photos;
    assert.equal(photos.length, 4);
    assert.deepEqual(
      photos.map((p) => p.label),
      [null, 'espalda', 'etiqueta', 'uso'],
    );
    assert.equal(photos[2].labelText, 'Etiqueta');
    assert.equal(new URL(res.body.item.photo.card).pathname, new URL(photos[0].card).pathname, 'the cover is the first photo');
    const pub = (await request(app).get(`/api/items/${res.body.item.ref}`)).body.item;
    assert.equal(pub.photos.length, 4);
  });

  test('more than 6 photos in total is refused', async () => {
    const res = await createWith(6);
    assert.equal(res.status, 400);
    assert.equal((await h.admin('get', '/api/admin/items')).body.items.length, 0);
  });

  test('photos can be added up to the limit, then the API answers 409', async () => {
    const item = (await createWith(4)).body.item;
    const url = `/api/admin/items/${item.id}/photos`;
    assert.equal((await h.admin('post', url).attach('photo', JPEG, 'x.jpg')).status, 201);
    const full = await h.admin('post', url).attach('photo', JPEG, 'y.jpg');
    assert.equal(full.status, 409);
    assert.match(full.body.error, /hasta 6 fotos/);
  });

  test('each photo can be downloaded as a 1080×1350 JPEG from the API origin (Instagram carousel)', async () => {
    const item = (await createWith(2, 'espalda,etiqueta')).body.item;
    for (const p of item.photos) {
      const res = await h.admin('get', `/api/admin/items/${item.id}/photos/${p.id}/file`).buffer(true).parse((r, cb) => {
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
      assert.equal(res.status, 200);
      assert.equal(res.headers['content-type'], 'image/jpeg');
      assert.equal(res.body[0], 0xff, 'a JPEG');
      assert.equal(res.body[1], 0xd8);
    }
    assert.equal((await h.admin('get', `/api/admin/items/${item.id}/photos/999999/file`)).status, 404);
    assert.equal((await request(app).get(`/api/admin/items/${item.id}/photos/${item.photos[0].id}/file`)).status, 401);
  });

  test('making a photo the cover swaps it with the old cover', async () => {
    const item = (await createWith(2, 'espalda,etiqueta')).body.item;
    const [cover, back] = item.photos;
    const res = await h.admin('post', `/api/admin/items/${item.id}/photos/${back.id}/cover`);
    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.item.photos.map((p) => p.id),
      [back.id, cover.id, item.photos[2].id],
    );
    const path = (u) => new URL(u).pathname; // each test request runs on its own port
    assert.equal(path(res.body.item.photo.card), path(back.card));
  });

  test('removing a photo renumbers the rest; removing the cover promotes the next; the last one stays', async () => {
    const item = (await createWith(2)).body.item;
    const [cover, a, b] = item.photos;
    let res = await h.admin('delete', `/api/admin/items/${item.id}/photos/${a.id}`);
    assert.deepEqual(
      res.body.item.photos.map((p) => p.id),
      [cover.id, b.id],
    );
    res = await h.admin('delete', `/api/admin/items/${item.id}/photos/${cover.id}`);
    assert.deepEqual(
      res.body.item.photos.map((p) => p.id),
      [b.id],
    );
    const last = await h.admin('delete', `/api/admin/items/${item.id}/photos/${b.id}`);
    assert.equal(last.status, 409);
    const { rows } = await db().query('SELECT count(*)::int AS n FROM photos');
    assert.equal(rows[0].n, 1, 'removed photos are deleted from the database');
  });

  test("a photo of another garment cannot be removed or made cover through this one", async () => {
    const one = (await createWith(1)).body.item;
    const two = (await createWith(1)).body.item;
    assert.equal((await h.admin('delete', `/api/admin/items/${one.id}/photos/${two.photos[1].id}`)).status, 404);
    assert.equal((await h.admin('post', `/api/admin/items/${one.id}/photos/${two.photos[1].id}/cover`)).status, 404);
    assert.equal((await h.admin('get', `/api/admin/items/${two.id}`)).body.item.photos.length, 2);
  });
});

describe('condition', () => {
  test('is optional, shown to customers with its label, editable and clearable', async () => {
    const plain = (await h.createItem()).body.item;
    assert.equal(plain.condition, null);
    const item = (await h.createItem({ condition: 'muy_buena' })).body.item;
    const pub = (await request(app).get(`/api/items/${item.ref}`)).body.item;
    assert.equal(pub.conditionLabel, 'Muy buena');
    const edited = await h.admin('patch', `/api/admin/items/${item.id}`).send({ condition: 'nueva_etiqueta' });
    assert.equal(edited.body.item.conditionLabel, 'Nueva con etiqueta');
    const cleared = await h.admin('patch', `/api/admin/items/${item.id}`).send({ condition: '' });
    assert.equal(cleared.body.item.condition, null);
  });

  test('unknown values are refused by the API and by the database', async () => {
    const res = await h.createItem({ condition: 'excelente' });
    assert.equal(res.status, 400);
    assert.deepEqual(res.body.fields, ['condition']);
    const item = (await h.createItem()).body.item;
    await assert.rejects(db().query("UPDATE items SET condition = 'perfecta' WHERE id = $1", [Number(item.id)]), { code: '23514' });
  });
});
