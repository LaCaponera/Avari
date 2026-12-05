// Serving the website: link previews, precompressed assets, caching, 404s.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliCompressSync, brotliDecompressSync } from 'node:zlib';
import { after, before, describe, test } from 'node:test';
import request from 'supertest';

// A tiny fake build of the website.
const dist = mkdtempSync(join(tmpdir(), 'avari-dist-'));
mkdirSync(join(dist, 'assets'));
writeFileSync(
  join(dist, 'index.html'),
  `<!doctype html><html><head><title>AVARI · Tienda</title>
<meta name="description" content="Ropa de segunda mano." />
<meta property="og:title" content="AVARI" />
<meta property="og:image" content="/campaign/hero.jpg" />
</head><body><div id="root"></div></body></html>`,
);
const js = 'console.log("avari");'.repeat(200);
writeFileSync(join(dist, 'assets', 'index-abc123.js'), js);
writeFileSync(join(dist, 'assets', 'index-abc123.js.br'), brotliCompressSync(js));
process.env.WEB_DIST = dist;
process.env.RATE_LIMITS = 'off';
process.env.PUBLIC_URL = 'https://avari.example';

const { setup, helpers, db } = await import('./helpers.js');
let app;
let h;
before(async () => {
  let token;
  ({ app, token } = await setup());
  h = helpers(app, token);
});
after(() => db().close());

describe('link previews (WhatsApp / Instagram / Facebook)', () => {
  test('a garment page carries its own title, price, size, condition, photo and product data', async () => {
    const item = (await h.createItem({ garment: 'Chaqueta', brand: "Levi's", size: 'L', priceCordobas: '900', condition: 'como_nueva' })).body.item;
    const res = await request(app).get(`/p/${item.ref}`);
    assert.equal(res.status, 200);
    assert.match(res.text, /<title>Chaqueta Levi&#39;s, talla L · C\$900 · AVARI<\/title>/);
    assert.match(res.text, /<meta property="og:description" content="C\$900 · Talla L · Estado: Como nueva\./);
    assert.match(res.text, /<meta property="og:image" content="https:\/\/avari\.example\/uploads\/.+\/instagram\.jpg"/);
    assert.match(res.text, /<meta property="og:url" content="https:\/\/avari\.example\/p\/AV-\d+"/);
    assert.match(res.text, /<meta property="og:type" content="product"/);
    assert.match(res.text, /"@type":"Product".*"priceCurrency":"NIO","price":900/);
    assert.equal(res.headers['cache-control'], 'no-cache');
  });

  test('offers and sold garments say so in the preview', async () => {
    const item = (await h.createItem({ priceCordobas: '500' })).body.item;
    await h.admin('put', `/api/admin/items/${item.id}/offer`).send({ priceCordobas: 400 });
    assert.match((await request(app).get(`/p/${item.ref}`)).text, /C\$400 \(antes C\$500\)/);
    await h.admin('post', `/api/admin/items/${item.id}/sell`).send({ channel: 'other' });
    assert.match((await request(app).get(`/p/${item.ref}`)).text, /<title>[^<]*· Vendida · AVARI<\/title>/);
  });

  test('typed text cannot inject HTML into the page head', async () => {
    const item = (await h.createItem({ garment: 'Camisa"><script>alert(1)</script>', brand: '' })).body.item;
    const res = await request(app).get(`/p/${item.ref}`);
    assert.doesNotMatch(res.text, /<script>alert\(1\)<\/script>/);
    assert.match(res.text, /&lt;script&gt;/);
  });

  test('other pages keep the store preview, with an absolute image URL', async () => {
    const res = await request(app).get('/catalogo');
    assert.equal(res.status, 200);
    assert.match(res.text, /<meta property="og:image" content="https:\/\/avari\.example\/campaign\/hero\.jpg"/);
    assert.equal((await request(app).get('/p/AV-999')).status, 200, 'unknown garment: the app shows "no encontrada"');
    assert.equal((await request(app).get('/no-existe')).status, 404);
  });
});

describe('static files', () => {
  test('hashed assets are sent brotli-compressed when accepted, and cached for a year', async () => {
    const res = await request(app)
      .get('/assets/index-abc123.js')
      .set('Accept-Encoding', 'gzip, br')
      .buffer(true)
      .parse((r, cb) => {
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    assert.equal(res.headers['content-encoding'], 'br');
    assert.match(res.headers['content-type'], /javascript/);
    assert.equal(res.headers['cache-control'], 'public, max-age=31536000, immutable');
    // The HTTP client may already have decoded it; either way the content is the same file.
    const body = res.body.toString() === js ? res.body : brotliDecompressSync(res.body);
    assert.equal(body.toString(), js);
  });

  test('without brotli support the plain file is sent', async () => {
    const res = await request(app).get('/assets/index-abc123.js').set('Accept-Encoding', 'identity');
    assert.equal(res.headers['content-encoding'], undefined);
    assert.equal(res.text, js);
  });

  test('no path traversal through the asset handler', async () => {
    const res = await request(app).get('/assets/..%2f..%2f..%2fetc%2fpasswd').set('Accept-Encoding', 'br');
    assert.notEqual(res.headers['content-encoding'], 'br');
    assert.doesNotMatch(res.text, /root:/);
  });
});
