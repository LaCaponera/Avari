// Read-only check of a deployed Avari (website + API). Changes nothing.
//
//   npm run smoke -- https://avari-xxxx.onrender.com
//
// Render's free plan sleeps after 15 minutes: the first request can take ~1
// minute while it wakes up, so it is retried.
const base = (process.argv[2] || '').replace(/\/$/, '');
if (!/^https?:\/\//.test(base)) {
  console.error('Usage: npm run smoke -- https://your-avari-url');
  process.exit(2);
}

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function get(path, { tries = 1 } = {}) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(base + path, { redirect: 'manual', signal: AbortSignal.timeout(90_000) });
      return { res, text: await res.text() };
    } catch (error) {
      if (i >= tries) throw error;
      console.log(`  … waiting for the server to wake up (${i}/${tries})`);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

const health = await get('/api/health', { tries: 6 });
check('API is up (/api/health)', health.res.status === 200 && /"ok":true/.test(health.text), `HTTP ${health.res.status}`);

const home = await get('/');
check('Website is served (/)', home.res.status === 200 && /<div id="root">/.test(home.text), `HTTP ${home.res.status}`);
check('Owner panel route is served (/admin)', (await get('/admin')).res.status === 200);

const h = health.res.headers;
check('HTTPS enforced (HSTS)', Boolean(h.get('strict-transport-security')));
const csp = h.get('content-security-policy') || '';
check('Content-Security-Policy present', csp.includes("default-src 'self'"));
check('Photo bucket allowed for images in the CSP', /img-src 'self' data: https:\/\//.test(csp), csp.match(/img-src[^;]*/)?.[0] || 'no img-src');
check('No framework fingerprint (x-powered-by)', !h.get('x-powered-by'));

const config = await get('/api/config');
let cfg = {};
try {
  cfg = JSON.parse(config.text);
} catch {}
check('Store config loads', config.res.status === 200 && Array.isArray(cfg.categories), `${cfg.categories?.length ?? 0} categories`);
check('WhatsApp number configured', Boolean(cfg.whatsappUrl || cfg.whatsappNumber), cfg.whatsappUrl ? 'ok' : 'WHATSAPP_NUMBER missing');

const items = await get('/api/items');
let list = [];
try {
  list = JSON.parse(items.text).items || [];
} catch {}
check('Catalog answers', items.res.status === 200, `${list.length} garments`);
check('Catalog exposes no owner data', !/costCordobas|soldPrice|customerPhone|purchase/.test(items.text));

const real = list.find((i) => i.photo?.card && !i.photo.placeholder);
if (real) {
  const img = await fetch(real.photo.card, { signal: AbortSignal.timeout(30_000) }).catch(() => null);
  check('A garment photo loads from the bucket', img?.status === 200 && /image\/jpeg/.test(img.headers.get('content-type') || ''), real.photo.card);
} else {
  console.log('– No garment with a photo yet: upload one from the app, then run this again to check the bucket.');
}

check('Unknown API route answers 404 JSON', (await get('/api/does-not-exist')).res.status === 404);
check('Owner API requires login', (await get('/api/admin/items')).res.status === 401);

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
