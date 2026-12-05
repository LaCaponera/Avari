// Photo pipeline with an S3-compatible bucket (a fake client stands in for
// Neon Object Storage / R2 / S3, so no network and no credentials are needed).
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import request from 'supertest';

process.env.RATE_LIMITS = 'off';
process.env.STORAGE_BUCKET = 'avari-fotos';
process.env.STORAGE_ENDPOINT = 'https://storage.example.test';
process.env.STORAGE_ACCESS_KEY_ID = 'test';
process.env.STORAGE_SECRET_ACCESS_KEY = 'test';
const { setup, helpers, resetData, db, JPEG } = await import('./helpers.js');
const { setStorageClient, VARIANTS } = await import('../src/services/photos.js');
const { default: sharp } = await import('sharp');

// Records what the API sends to the bucket; can be told to fail.
const bucket = {
  objects: new Map(),
  failAfter: Infinity,
  async send(cmd) {
    const name = cmd.constructor.name;
    if (name === 'PutObjectCommand') {
      if (this.objects.size >= this.failAfter) throw Object.assign(new Error('boom'), { name: 'ServiceUnavailable' });
      this.objects.set(cmd.input.Key, cmd.input);
      return {};
    }
    if (name === 'DeleteObjectsCommand') {
      for (const { Key } of cmd.input.Delete.Objects) this.objects.delete(Key);
      return {};
    }
    throw new Error(`unexpected ${name}`);
  },
};

let app;
let h;
before(async () => {
  setStorageClient(bucket);
  let token;
  ({ app, token } = await setup());
  h = helpers(app, token);
});
beforeEach(async () => {
  await resetData();
  bucket.objects.clear();
  bucket.failAfter = Infinity;
});
after(() => db().close());

describe('photos in an S3-compatible bucket', () => {
  test('one upload → four JPEG sizes, public URLs, long cache', async () => {
    const res = await h.createItem();
    assert.equal(res.status, 201);
    const keys = [...bucket.objects.keys()].sort();
    assert.equal(keys.length, Object.keys(VARIANTS).length);
    assert.ok(keys.every((k) => /^items\/[0-9a-f-]{36}\/(card|large|instagram|original)\.jpg$/.test(k)), keys.join());

    for (const obj of bucket.objects.values()) {
      assert.equal(obj.ContentType, 'image/jpeg');
      assert.match(obj.CacheControl, /immutable/);
      assert.equal(obj.Bucket, 'avari-fotos');
    }
    const card = [...bucket.objects.entries()].find(([k]) => k.endsWith('/card.jpg'))[1];
    const meta = await sharp(card.Body).metadata();
    assert.deepEqual([meta.format, meta.width, meta.height], ['jpeg', 600, 750]); // 4:5
    const ig = [...bucket.objects.entries()].find(([k]) => k.endsWith('/instagram.jpg'))[1];
    const igMeta = await sharp(ig.Body).metadata();
    assert.deepEqual([igMeta.width, igMeta.height], [1080, 1350]);

    const pub = (await request(app).get(`/api/items/${res.body.item.ref}`)).body.item;
    assert.match(pub.photo.card, /^https:\/\/storage\.example\.test\/avari-fotos\/items\/.+\/card\.jpg$/);
  });

  test('location and camera data in the photo never reach the bucket', async () => {
    const withGps = await sharp({ create: { width: 300, height: 400, channels: 3, background: '#888' } })
      .jpeg()
      .withExif({ IFD0: { Make: 'Apple', Model: 'iPhone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '11/1 51/1 0/1' } })
      .toBuffer();
    assert.ok((await sharp(withGps).metadata()).exif, 'the test photo really has EXIF');
    const res = await h.admin('post', '/api/admin/items').field({ garment: 'Camisa', size: 'M', category: 'casual', priceCordobas: '300' }).attach('photo', withGps, 'gps.jpg');
    assert.equal(res.status, 201);
    for (const obj of bucket.objects.values()) assert.equal((await sharp(obj.Body).metadata()).exif, undefined);
  });

  test('a file that is not a real image is refused and nothing is stored', async () => {
    const fake = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0xff, 0xd9]);
    const res = await h.admin('post', '/api/admin/items').field({ garment: 'Camisa', size: 'M', category: 'casual', priceCordobas: '300' }).attach('photo', fake, { filename: 'x.jpg', contentType: 'image/jpeg' });
    assert.equal(res.status, 400);
    assert.deepEqual(res.body.fields, ['photo']);
    assert.equal(bucket.objects.size, 0);
    assert.equal((await h.admin('get', '/api/admin/items')).body.items.length, 0);
  });

  test('if the bucket fails half-way, the files already written are removed and no garment is created', async () => {
    bucket.failAfter = 2;
    const res = await h.createItem();
    assert.equal(res.status, 502);
    assert.equal(bucket.objects.size, 0);
    assert.equal((await h.admin('get', '/api/admin/items')).body.items.length, 0);
  });

  test('a retried upload of the same draft leaves no orphan files', async () => {
    const extra = { clientRequestId: 'draft-photo-1' };
    await h.createItem({}, extra);
    const again = await h.createItem({}, extra);
    assert.equal(again.status, 200);
    assert.equal(bucket.objects.size, Object.keys(VARIANTS).length);
  });

  test('the CSP lets the website show images from the bucket, and only from it', async () => {
    const csp = (await request(app).get('/api/health')).headers['content-security-policy'];
    assert.match(csp, /img-src 'self' data: https:\/\/storage\.example\.test(;|$)/);
  });
});

test('the test JPEG helper is a real image', async () => {
  assert.equal((await sharp(JPEG).metadata()).format, 'jpeg');
});
