// Red-team run: real attacks over HTTP against a running Avari API.
//
//   npm run redteam                       boots a throwaway API (in-memory PostgreSQL)
//                                         with two stores and attacks it
//   npm run redteam -- --target <url>     attacks a deployed API (only the attacks
//                                         that need no account: no BOLA, no CSRF)
//
// Every attack is something a real attacker would try. It "passes" when the
// API refuses it. The run writes a log to docs/security/redteam/ and exits 1
// if any attack succeeded, so it can also run in CI.
import { createHmac } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const targetArg = process.argv.indexOf('--target');
const REMOTE = targetArg > -1 ? process.argv[targetArg + 1]?.replace(/\/$/, '') : null;
const EVIL_ORIGIN = 'https://evil.example';

// ---------------------------------------------------------------- target
let BASE = REMOTE;
let server;
let owner = null; // { token, cookie } of the store's real owner
let intruder = null; // { token } of an owner in ANOTHER store
let seed = {}; // { item, order } belonging to the real owner

if (!REMOTE) {
  process.env.ADMIN_EMAIL = 'owner@avari.redteam';
  process.env.ADMIN_PASSWORD = 'owner-pass-redteam';
  process.env.JWT_SECRET = 'redteam-' + Math.random().toString(36).slice(2);
  process.env.CORS_ORIGINS = 'https://avari.example';
  process.env.STORAGE_BUCKET = ''; // photos on local disk
  delete process.env.RATE_LIMITS; // limits ON: they are part of the defense
  const { connectMemory, db } = await import('../src/db/index.js');
  const { boot } = await import('../src/boot.js');
  const { createApp } = await import('../src/app.js');
  const Users = await import('../src/repos/users.js');
  await connectMemory();
  await boot({ log: () => {} });
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  BASE = `http://127.0.0.1:${server.address().port}`;

  // The attacker is a legitimate owner of ANOTHER store on the same platform.
  const { rows } = await db().query("INSERT INTO stores (slug, name) VALUES ('otra', 'Otra tienda') RETURNING id");
  await Users.create({ storeId: rows[0].id, email: 'intruder@otra.redteam', password: 'intruder-pass' });

  owner = { token: (await login('owner@avari.redteam', 'owner-pass-redteam', 'mobile')).body.token };
  owner.cookie = (await login('owner@avari.redteam', 'owner-pass-redteam', 'web')).cookie;
  intruder = { token: (await login('intruder@otra.redteam', 'intruder-pass', 'mobile')).body.token };

  // The victim's data: one garment for sale, one reserved by a customer.
  seed.item = await createItem('Camisa');
  const reserved = await createItem('Polo');
  await call('POST', '/api/orders', { body: { itemRef: reserved.ref, customerName: 'Ana', customerPhone: '8888 1234', paymentMethod: 'cash' } });
  seed.order = (await call('GET', '/api/admin/orders?status=pending', { token: owner.token })).body.orders[0];
  seed.race = await createItem('Chaqueta');
  seed.bale = (await call('POST', '/api/admin/purchases', { token: owner.token, body: { name: 'Paca secreta', costCordobas: 8000 } })).body.purchase;
  await call('PATCH', `/api/admin/items/${seed.item.id}/finance`, { token: owner.token, body: { purchaseId: seed.bale.id, costCordobas: 150 } });
}

// ---------------------------------------------------------------- helpers
async function call(method, path, { body, raw, token, cookie, headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (cookie) h.Cookie = cookie;
  let payload = raw;
  if (body !== undefined) {
    h['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(BASE + path, { method, headers: h, body: payload, redirect: 'manual' });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, headers: res.headers, text, body: json };
}
async function login(email, password, client) {
  const res = await call('POST', '/api/auth/login', { body: { email, password, client } });
  const set = res.headers.get('set-cookie') || '';
  return { ...res, setCookie: set, cookie: set.split(';')[0] };
}
async function createItem(garment) {
  const fd = new FormData();
  const fields = { garment, brand: 'Adidas', size: 'M', color: 'azul', category: 'deportiva', priceCordobas: '350' };
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  const jpeg = await sharp({ create: { width: 200, height: 250, channels: 3, background: '#335577' } }).jpeg().toBuffer();
  fd.append('photo', new Blob([jpeg], { type: 'image/jpeg' }), 'x.jpg');
  const res = await fetch(BASE + '/api/admin/items', { method: 'POST', headers: { Authorization: `Bearer ${owner.token}` }, body: fd });
  return (await res.json()).item;
}
const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function forgeJwt(payload, secret) {
  const head = b64url({ alg: 'HS256', typ: 'JWT' });
  const body = b64url(payload);
  const sig = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}
const leaksInternals = (text) => /select |insert |update |postgres|syntax error|at .*\.js:\d+|stack/i.test(text);

// ---------------------------------------------------------------- attacks
// Each attack: OWASP API Top 10 (2023) id, what the attacker tries, the
// defense that should stop it, and run() -> { blocked, evidence }.
const attacks = [
  {
    owasp: 'API1 BOLA',
    name: "Read another store's garment by id (IDOR)",
    defense: 'requireOwner + every query filtered by req.user.storeId',
    needs: 'accounts',
    async run() {
      const r = await call('GET', `/api/admin/items/${seed.item.id}`, { token: intruder.token });
      return { blocked: r.status === 404, evidence: `GET /api/admin/items/${seed.item.id} as intruder → ${r.status}` };
    },
  },
  {
    owasp: 'API1 BOLA',
    name: "Change the price of another store's garment",
    defense: 'UPDATE ... WHERE id = $1 AND store_id = $2',
    needs: 'accounts',
    async run() {
      const r = await call('PATCH', `/api/admin/items/${seed.item.id}`, { token: intruder.token, body: { priceCordobas: 1 } });
      const after = await call('GET', `/api/admin/items/${seed.item.id}`, { token: owner.token });
      return {
        blocked: r.status === 404 && after.body.item.priceCordobas === 350,
        evidence: `PATCH → ${r.status}; real price still C$${after.body.item.priceCordobas}`,
      };
    },
  },
  {
    owasp: 'API1 BOLA',
    name: "Confirm (or cancel) another store's order",
    defense: 'orders looked up by (store_id, id)',
    needs: 'accounts',
    async run() {
      const a = await call('POST', `/api/admin/orders/${seed.order.id}/confirm`, { token: intruder.token });
      const b = await call('POST', `/api/admin/orders/${seed.order.id}/cancel`, { token: intruder.token });
      return { blocked: a.status === 404 && b.status === 404, evidence: `confirm → ${a.status}, cancel → ${b.status}` };
    },
  },
  {
    owasp: 'API1 BOLA',
    name: "List another store's inventory and orders",
    defense: 'list queries filtered by store',
    needs: 'accounts',
    async run() {
      const i = await call('GET', '/api/admin/items', { token: intruder.token });
      const o = await call('GET', '/api/admin/orders', { token: intruder.token });
      return { blocked: i.body.items.length === 0 && o.body.orders.length === 0, evidence: `items: ${i.body.items.length}, orders: ${o.body.orders.length}` };
    },
  },
  {
    owasp: 'API1 BOLA',
    name: "Read another store's costs, bales and profit",
    defense: 'ownsPurchase middleware + every finance query filtered by store_id',
    needs: 'accounts',
    async run() {
      const bale = await call('GET', `/api/admin/purchases/${seed.bale.id}`, { token: intruder.token });
      const report = await call('GET', '/api/admin/finance', { token: intruder.token });
      const leaked = /Paca secreta|8000/.test(report.text);
      return { blocked: bale.status === 404 && report.status === 200 && !leaked, evidence: `bale → ${bale.status}; report mentions our bale: ${leaked}` };
    },
  },
  {
    owasp: 'API1 BOLA',
    name: "Attach own expenses to another store's bale (to corrupt its profit)",
    defense: 'assertOwnPurchase + composite foreign key (purchase_id, store_id) in PostgreSQL',
    needs: 'accounts',
    async run() {
      const r = await call('POST', '/api/admin/expenses', { token: intruder.token, body: { kind: 'otro', amountCordobas: 99999, purchaseId: seed.bale.id } });
      const after = await call('GET', `/api/admin/purchases/${seed.bale.id}`, { token: owner.token });
      return { blocked: r.status === 400 && after.body.expenses.length === 0, evidence: `POST → ${r.status}; our bale's expenses: ${after.body.expenses.length}` };
    },
  },
  {
    owasp: 'API2 Broken auth',
    name: 'Token with alg "none" (unsigned)',
    defense: "jwt.verify(..., { algorithms: ['HS256'] })",
    async run() {
      const t = `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({ sub: '1', store: 1, role: 'owner' })}.`;
      const r = await call('GET', '/api/admin/items', { token: t });
      return { blocked: r.status === 401, evidence: `→ ${r.status}` };
    },
  },
  {
    owasp: 'API2 Broken auth',
    name: 'Token signed with a guessed secret ("secret", "avari", "changeme")',
    defense: 'long random JWT_SECRET from the environment',
    async run() {
      const codes = [];
      for (const s of ['secret', 'avari', 'changeme', 'jwt-secret']) {
        codes.push((await call('GET', '/api/admin/items', { token: forgeJwt({ sub: '1', store: 1, role: 'owner' }, s) })).status);
      }
      return { blocked: codes.every((c) => c === 401), evidence: `→ ${codes.join(', ')}` };
    },
  },
  {
    owasp: 'API2 Broken auth',
    name: 'Find out which emails have an account (user enumeration)',
    defense: 'same answer for unknown email and wrong password; bcrypt runs against a dummy hash',
    async run() {
      const a = await login('nobody@nowhere.test', 'x', 'mobile');
      const b = await login('owner@avari.redteam', 'wrong-password', 'mobile');
      return { blocked: a.status === b.status && a.text === b.text, evidence: `unknown: ${a.status} ${a.text} | wrong pw: ${b.status} ${b.text}` };
    },
  },
  {
    owasp: 'API2 Broken auth',
    name: 'Steal the web session with JavaScript (XSS) or reuse it over HTTP',
    defense: 'cookie HttpOnly; SameSite=Strict; Secure in production; Path=/api',
    needs: 'accounts',
    async run() {
      const r = await login('owner@avari.redteam', 'owner-pass-redteam', 'web');
      const c = r.setCookie;
      const ok = /HttpOnly/i.test(c) && /SameSite=Strict/i.test(c) && !r.body?.token;
      return { blocked: ok, evidence: `Set-Cookie: ${c.replace(/=[^;]+/, '=<redacted>')}; token in body: ${Boolean(r.body?.token)}` };
    },
  },
  {
    owasp: 'API3 Property-level auth',
    name: 'Mass assignment: PATCH status, ref, storeId, soldAt',
    defense: 'parseItemFields() whitelist; status changes only through /sell and /available',
    needs: 'accounts',
    async run() {
      const r = await call('PATCH', `/api/admin/items/${seed.item.id}`, {
        token: owner.token,
        body: { status: 'sold', ref: 'AV-999', storeId: 2, store_id: 2, soldAt: '2020-01-01', saleChannel: 'web' },
      });
      const after = (await call('GET', `/api/admin/items/${seed.item.id}`, { token: owner.token })).body.item;
      return {
        blocked: after.status === 'available' && after.ref === seed.item.ref && !after.soldAt,
        evidence: `PATCH → ${r.status}; status ${after.status}, ref ${after.ref}`,
      };
    },
  },
  {
    owasp: 'API3 Property-level auth',
    name: 'Read customer phones, costs or internal fields from the public catalog',
    defense: 'public mappers return only catalog fields',
    async run() {
      const r = await call('GET', '/api/items');
      const leaked = /customerPhone|customer_phone|storeId|store_id|passwordHash|password_hash|costCordobas|soldPrice|purchase/.test(r.text);
      return { blocked: r.status === 200 && !leaked, evidence: `GET /api/items → ${r.status}, sensitive keys present: ${leaked}` };
    },
  },
  {
    owasp: 'API5 Function-level auth',
    name: 'Call owner endpoints without logging in',
    defense: 'adminRouter.use(requireOwner)',
    async run() {
      const codes = [];
      for (const [m, p] of [
        ['GET', '/api/admin/items'],
        ['GET', '/api/admin/orders'],
        ['POST', '/api/admin/orders/1/confirm'],
        ['DELETE', '/api/admin/items/1'],
      ])
        codes.push((await call(m, p)).status);
      return { blocked: codes.every((c) => c === 401), evidence: `→ ${codes.join(', ')}` };
    },
  },
  {
    owasp: 'API6 Business flows',
    name: 'Reserve the same garment 8 times at once (race condition)',
    defense: 'conditional UPDATE in a transaction + partial UNIQUE index on pending orders',
    needs: 'accounts',
    async run() {
      const tries = await Promise.all(
        Array.from({ length: 8 }, (_, i) =>
          call('POST', '/api/orders', {
            body: { itemRef: seed.race.ref, customerName: `C${i}`, customerPhone: `8888 10${String(i).padStart(2, '0')}`, paymentMethod: 'cash' },
          }),
        ),
      );
      const won = tries.filter((t) => t.status === 201).length;
      return { blocked: won === 1, evidence: `statuses: ${tries.map((t) => t.status).join(', ')} → winners: ${won}` };
    },
  },
  {
    owasp: 'API8 Injection',
    name: 'SQL injection in the URL, the query string and the login',
    defense: 'parameterized queries ($1, $2) + input parsers',
    async run() {
      const a = await call('GET', `/api/items/${encodeURIComponent("AV-001' OR '1'='1")}`);
      const b = await call('GET', `/api/items?category=${encodeURIComponent("casual' OR 1=1--")}`);
      const c = await login("' OR 1=1 --", "' OR '1'='1", 'mobile');
      const leaked = [a, b, c].some((r) => leaksInternals(r.text));
      return {
        blocked: a.status === 404 && b.status < 500 && c.status === 401 && !leaked,
        evidence: `path → ${a.status}, query → ${b.status}, login → ${c.status}, SQL in answers: ${leaked}`,
      };
    },
  },
  {
    owasp: 'API8 Injection',
    name: 'Operator injection: { "email": { "$ne": null } }',
    defense: 'scalar() rejects objects where a string is expected',
    async run() {
      const r = await call('POST', '/api/auth/login', { body: { email: { $ne: null }, password: { $ne: null }, client: 'mobile' } });
      return { blocked: r.status === 400 || r.status === 401, evidence: `→ ${r.status} ${r.text}` };
    },
  },
  {
    owasp: 'API8 Misconfiguration',
    name: 'Make an error reveal SQL or a stack trace',
    defense: 'errorHandler maps PG errors to 400/409 with generic messages',
    async run() {
      const a = await call('POST', '/api/orders', { raw: '{"itemRef": "AV-1",', headers: { 'Content-Type': 'application/json' } });
      const b = await call('POST', '/api/orders', { body: { itemRef: 'AV-001', customerName: 'x'.repeat(5000), customerPhone: '1', paymentMethod: 'cash' } });
      const leaked = leaksInternals(a.text) || leaksInternals(b.text);
      return { blocked: !leaked && a.status === 400 && b.status < 500, evidence: `malformed JSON → ${a.status}, huge name → ${b.status}, leaks: ${leaked}` };
    },
  },
  {
    owasp: 'API8 Misconfiguration',
    name: 'Missing security headers / framework fingerprint',
    defense: 'securityHeaders middleware; x-powered-by disabled',
    async run() {
      const r = await call('GET', '/api/config');
      const need = ['content-security-policy', 'x-content-type-options', 'x-frame-options', 'referrer-policy'];
      const missing = need.filter((h) => !r.headers.get(h));
      const fp = r.headers.get('x-powered-by');
      return { blocked: missing.length === 0 && !fp, evidence: `missing: [${missing.join(', ')}], x-powered-by: ${fp || 'none'}` };
    },
  },
  {
    owasp: 'API8 Misconfiguration',
    name: 'Read the API from a malicious website (CORS)',
    defense: 'CORS allowlist from CORS_ORIGINS, never "*"',
    async run() {
      const r = await call('GET', '/api/config', { headers: { Origin: EVIL_ORIGIN } });
      const p = await call('OPTIONS', '/api/admin/items', { headers: { Origin: EVIL_ORIGIN, 'Access-Control-Request-Method': 'DELETE' } });
      const acao = r.headers.get('access-control-allow-origin') || p.headers.get('access-control-allow-origin');
      return { blocked: !acao, evidence: `Access-Control-Allow-Origin for ${EVIL_ORIGIN}: ${acao || 'none'}` };
    },
  },
  {
    owasp: 'API8 Misconfiguration',
    name: "Cross-site request with the owner's cookie (CSRF)",
    defense: 'SameSite=Strict + requireSameOrigin on unsafe methods',
    needs: 'accounts',
    async run() {
      const r = await call('POST', `/api/admin/items/${seed.item.id}/sell`, { cookie: owner.cookie, headers: { Origin: EVIL_ORIGIN }, body: { channel: 'other' } });
      const after = (await call('GET', `/api/admin/items/${seed.item.id}`, { token: owner.token })).body.item;
      return { blocked: r.status === 403 && after.status === 'available', evidence: `POST from ${EVIL_ORIGIN} → ${r.status}; garment still ${after.status}` };
    },
  },
  {
    owasp: 'API4 Resource consumption',
    name: 'Send a 2 MB JSON body',
    defense: 'express.json({ limit: "100kb" })',
    async run() {
      const r = await call('POST', '/api/orders', { raw: JSON.stringify({ x: 'a'.repeat(2_000_000) }), headers: { 'Content-Type': 'application/json' } });
      return { blocked: r.status === 413, evidence: `→ ${r.status}` };
    },
  },
  {
    owasp: 'API4 Resource consumption',
    name: 'Guess order codes to see other customers’ orders',
    defense: '10-char random codes (~10^15) + limits.orderLookup 30/min per IP',
    async run() {
      const codes = [];
      for (let i = 0; i < 40; i++) {
        const s = (await call('GET', `/api/orders/AAAAAAAA${String(i).padStart(2, '0')}`)).status;
        codes.push(s);
        if (s === 429) break;
      }
      const at = codes.indexOf(429);
      return { blocked: at > -1 && !codes.includes(200), evidence: `blocked with 429 after ${at} guesses, none found` };
    },
  },
  {
    owasp: 'API2 Broken auth',
    name: 'Brute-force the owner password',
    defense: 'limits.loginByIp 10/10 min + loginByEmail 8/10 min; bcrypt cost 12',
    async run() {
      const codes = [];
      for (let i = 0; i < 15; i++) {
        const s = (await login('owner@avari.redteam', `guess-${i}`, 'mobile')).status;
        codes.push(s);
        if (s === 429) break;
      }
      const at = codes.indexOf(429);
      return { blocked: at > -1 && !codes.includes(200), evidence: `locked out (429) after ${at} wrong guesses` };
    },
  },
];

// ---------------------------------------------------------------- run
const results = [];
for (const a of attacks) {
  if (a.needs === 'accounts' && REMOTE) {
    results.push({ ...a, outcome: 'SKIPPED', evidence: 'needs two accounts; run locally' });
    continue;
  }
  try {
    const r = await a.run();
    results.push({ ...a, outcome: r.blocked ? 'BLOCKED' : 'EXPLOITED', evidence: r.evidence });
  } catch (err) {
    results.push({ ...a, outcome: 'ERROR', evidence: String(err?.message || err) });
  }
  const last = results.at(-1);
  const mark = { BLOCKED: '✔', EXPLOITED: '✘', SKIPPED: '–', ERROR: '!' }[last.outcome];
  console.log(`${mark} ${last.outcome.padEnd(9)} ${a.owasp.padEnd(26)} ${a.name}`);
}
server?.close();

const exploited = results.filter((r) => r.outcome === 'EXPLOITED' || r.outcome === 'ERROR');
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
const md = [
  `# Red-team run ${stamp}`,
  '',
  `Target: ${REMOTE || 'local throwaway API (in-memory PostgreSQL, two stores, rate limits ON)'}  `,
  `Result: **${results.filter((r) => r.outcome === 'BLOCKED').length} blocked, ${exploited.length} exploited, ${results.filter((r) => r.outcome === 'SKIPPED').length} skipped** of ${results.length} attacks.`,
  '',
  'Generated by `npm run redteam` (api/scripts/redteam.mjs). An attack is BLOCKED when the API refuses it.',
  '',
  '| # | OWASP API 2023 | Attack | Outcome | Evidence | Defense |',
  '|---|---|---|---|---|---|',
  ...results.map(
    (r, i) => `| ${i + 1} | ${r.owasp} | ${r.name} | ${r.outcome} | ${String(r.evidence).replace(/\|/g, '\\|').slice(0, 220)} | ${r.defense.replace(/\|/g, '\\|')} |`,
  ),
  '',
].join('\n');
const dir = join(here, '..', '..', 'docs', 'security', 'redteam');
mkdirSync(dir, { recursive: true });
const file = join(dir, `${stamp}${REMOTE ? '-remote' : ''}.md`);
writeFileSync(file, md);
console.log(`\n${results.length - exploited.length}/${results.length} attacks stopped. Log: ${file}`);
process.exit(exploited.length ? 1 : 0);
