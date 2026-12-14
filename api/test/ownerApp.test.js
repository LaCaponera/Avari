// Serving the owner app's web build at /app (Safari / home-screen app).
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import request from 'supertest';

// A tiny fake `expo export -p web` output.
const dist = mkdtempSync(join(tmpdir(), 'avari-app-'));
mkdirSync(join(dist, '_expo', 'static', 'js', 'web'), { recursive: true });
writeFileSync(join(dist, 'index.html'), '<!doctype html><html><head><title>Avari</title></head><body><div id="root"></div></body></html>');
writeFileSync(join(dist, '_expo', 'static', 'js', 'web', 'entry-abc.js'), 'console.log("app");');
writeFileSync(join(dist, 'sw.js'), 'self.addEventListener("fetch", () => {});');
writeFileSync(join(dist, 'manifest.webmanifest'), '{"name":"Avari"}');
process.env.OWNER_APP_DIST = dist;
process.env.RATE_LIMITS = 'off';

const { setup, db } = await import('./helpers.js');
let app;
before(async () => {
  ({ app } = await setup());
});
after(() => db().close());

describe('owner app at /app', () => {
  test('/app redirects to /app/ and serves the app shell, not the store', async () => {
    const redirect = await request(app).get('/app');
    assert.equal(redirect.status, 301);
    assert.equal(redirect.headers.location, '/app/');
    const res = await request(app).get('/app/');
    assert.equal(res.status, 200);
    assert.match(res.text, /<div id="root">/);
    assert.equal(res.headers['cache-control'], 'no-cache');
  });

  test('client routes (a garment, an order list) get the shell too', async () => {
    for (const p of ['/app/item/12', '/app/orders', '/app/purchase/new']) {
      const res = await request(app).get(p);
      assert.equal(res.status, 200, p);
      assert.match(res.text, /<title>Avari<\/title>/, p);
    }
  });

  test('hashed bundles are cached for a year; a missing bundle is a 404', async () => {
    const js = await request(app).get('/app/_expo/static/js/web/entry-abc.js');
    assert.equal(js.status, 200);
    assert.match(js.headers['cache-control'], /max-age=31536000, immutable/);
    const missing = await request(app).get('/app/_expo/static/js/web/nope.js');
    assert.equal(missing.status, 404);
  });

  test('the service worker is always revalidated and scoped to /app/', async () => {
    const res = await request(app).get('/app/sw.js');
    assert.equal(res.status, 200);
    assert.equal(res.headers['cache-control'], 'no-cache');
    assert.equal(res.headers['service-worker-allowed'], '/app/');
  });

  test('the app may use the camera and blob: photos; the store may not', async () => {
    const appRes = await request(app).get('/app/');
    assert.match(appRes.headers['permissions-policy'], /camera=\(self\)/);
    assert.match(appRes.headers['content-security-policy'], /img-src 'self' data: blob:/);
    assert.match(appRes.headers['content-security-policy'], /script-src 'self'(;|$)/);
    assert.equal(appRes.headers['x-robots-tag'], 'noindex');
    const api = await request(app).get('/api/health');
    assert.match(api.headers['permissions-policy'], /camera=\(\)/);
  });

  test('the API keeps answering under /api', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { ok: true });
  });
});
