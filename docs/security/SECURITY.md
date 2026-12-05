# Avari — Security

How the API, the website and the owner app are protected, why each control
exists, and where the proof is. Mapped to the **OWASP API Security Top 10
(2023)**.

Proof comes from three places:

- `api/test/security.test.js`: automated attack tests that run on every `npm test`.
- `npm run redteam` (`api/scripts/redteam.mjs`): real attacks over HTTP, logged to `docs/security/redteam/`.
- `npm audit`: dependency vulnerabilities (0 at the time of writing; see `docs/rfcs/`).

## 1. What we protect, and from whom

| Asset | Why it matters |
|---|---|
| Owner account | Whoever has it can sell, delete or change prices of every garment |
| Customer data (name, WhatsApp number) | Personal data; must never be public |
| Inventory and orders | A garment is unique: if two people reserve it, one is let down |
| Store reputation | A defaced or hijacked site costs sales |

**Attackers considered:** an anonymous visitor (scripts, bots), a malicious
website the owner visits while logged in (CSRF), the owner of *another* store on
the same platform (BOLA), and someone who gets the phone or the app bundle.

## 2. Trust boundaries

```
Customer browser ─┐                  ┌─ PostgreSQL (Neon, TLS)
Owner browser ────┼─ HTTPS ─ API ────┤
Owner phone app ──┘   (Express 5)    └─ Photo bucket (Neon Object Storage, S3 API), Instagram Graph API
```

Everything that crosses into the API is untrusted, including requests from our own website and app.

## 3. Controls by OWASP category

| OWASP API 2023 | Control | Where | Evidence |
|---|---|---|---|
| **API1 BOLA** | Every owner query is scoped by `store_id = req.user.storeId`; lookups are `(store_id, id)` and a miss returns **404** (no "exists but not yours") | `repos/*.js`, `routes/admin.js` | security.test API1 × 3; redteam #1–4 |
| **API1 BOLA (money)** | Bales and expenses have their own ownership middleware (`ownsPurchase`, `ownsExpense`); the finance report loads only the user's store; a **composite foreign key** `(purchase_id, store_id)` makes PostgreSQL reject linking a garment or expense to another store's bale | `middleware/ownership.js`, `003_finance_and_offers.sql`, `services/finance.js` | security.test (4 finance tests incl. direct DB insert → 23503); redteam #5–6 |
| **API2 Broken authentication** | bcrypt cost 12; JWT HS256 with a fixed algorithm list; the user is re-loaded on every request (a deleted user loses access at once); the same answer for an unknown email and a wrong password, with bcrypt run against a dummy hash | `middleware/auth.js`, `repos/users.js` | security.test API2; redteam #7–10, #23 |
| | **Web session:** `avari_session` cookie, `HttpOnly; SameSite=Strict; Path=/api; Secure` (in production); the token is never sent in the body to the web | `routes/admin.js` (`cookieOptions`) | redteam #10; `/admin` E2E check: `document.cookie` cannot see it |
| | **Mobile session:** token in the body only when `client: "mobile"`; stored in the Keychain/Keystore (expo-secure-store) | `mobile/src/lib/auth.js` | `docs/security/MOBILE.md` |
| | Brute force: `loginByIp` 10/10 min plus `loginByEmail` 8/10 min | `middleware/security.js` | redteam #23 |
| **API3 Property-level** | Inputs pass through whitelists (`parseItemFields`, `parseOrderFields`, `parseItemFinance`, `parseOffer`); status changes only through dedicated endpoints; public mappers never include phones, store ids, hashes, **costs, bales or final prices** (`publicItem` vs `adminItem`) | `routes/validate.js`, `repos/*` | security.test API3; redteam #11–12 |
| **API4 Resource consumption** | JSON limit 100 kB, one photo of up to 15 MB, image types only; every photo is **decoded and re-encoded** on the server (fake images refused, EXIF/GPS stripped, sharp limited to one job at a time); global 300 req/min per IP; reserve 10/10 min; order lookup 30/min; order codes have 10 random characters (~10^15 combinations) | `app.js`, `middleware/security.js` | redteam #21–22 |
| **API5 Function-level** | `adminRouter.use(requireOwner, requireSameOrigin)`: no owner route exists outside it | `routes/admin.js` | redteam #13 |
| **API6 Business flows** | Reserving is atomic: a conditional `UPDATE … WHERE status='available'` in a transaction **plus** a partial UNIQUE index (one pending order per item) enforced by PostgreSQL; holds expire after 24 h | `services/inventory.js`, `001_schema.sql` | api.test (concurrency); redteam #14 (8 simultaneous → 1 winner) |
| **API7 SSRF** | The API never fetches a URL supplied by a user. Instagram publishing sends Meta only the public URL of a photo the API itself stored | `services/instagram.js` | code review |
| **API8 Injection** | 100 % parameterized queries (`$1, $2…`); the only dynamic SQL is constant strings chosen in code; ids/refs/codes are parsed with regexes before reaching the DB; objects are rejected where strings are expected | `repos/*`, `routes/validate.js` | security.test API8; redteam #15–16 |
| **API8 Misconfiguration** | Security headers (CSP `default-src 'self'`, HSTS, nosniff, `X-Frame-Options: DENY`, Referrer-Policy, `Cache-Control: no-store` on /api); `x-powered-by` off; CORS allowlist (never `*`); `requireSameOrigin` against CSRF; errors mapped to generic messages (no SQL or stack traces) | `middleware/security.js`, `middleware/errors.js`, `app.js` | redteam #17–20 |
| **API9 Inventory** | `docs/openapi.json` describes every route; a contract test fails if code and spec drift apart | `test/contract.test.js` | `npm test` |
| **API10 Unsafe consumption** | Responses from Instagram are validated; failures are stored as a status, never shown raw to customers | `services/instagram.js` | code review |

## 4. Secrets

- Secrets live only in environment variables (Render dashboard / local `.env`, which git ignores). `api/.env.example` lists the names, never the values.
- The server refuses to start without `DATABASE_URL`, and in production also without a `JWT_SECRET` of at least 32 characters (`src/server.js`).
- The mobile app contains **no** secrets: it only knows the public API URL. Instagram tokens, photo-storage keys and the DB password stay on the server.

## 5. Running the red team

```bash
cd api
npm run redteam                                  # local throwaway API, 23 attacks
npm run redteam -- --target https://avari.onrender.com   # deployed API, attacks that need no account
```

The script exits 1 if any attack succeeds. `redteam/2026-12-04-defenses-removed-demo.md` shows a run
where two defenses were removed on purpose: the script found the three
resulting exploits (BOLA read, BOLA write, CSRF).

## 6. Known limits (honest list)

- Rate limits live in memory: they reset on restart and do not add up across several API instances. That is fine for one Render instance; with more instances they would move to PostgreSQL or Redis (see RFC 0004).
- There is a single role (owner). If staff accounts are added, the API needs per-role checks (API5).
- `style-src 'unsafe-inline'` remains in the CSP because of inline styles that React sets for animations; scripts are still `'self'` only.
