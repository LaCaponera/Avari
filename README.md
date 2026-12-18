# Avari

**Live:** https://avari-e1ot.onrender.com (website) · https://avari-e1ot.onrender.com/admin (owner panel). Free tier on Render: the first visit after 15 minutes idle can take about 30 seconds to wake up.

Avari is a real second-hand clothing store in Nicaragua that sells through
Instagram. This project gives the owner one place to publish each
garment **once** and reuse that data everywhere:

- **Mobile app (Expo, for the owner):** take a photo, type brand, size, color,
  price and category, tap *Publicar*. The garment gets a short reference
  (`AV-024`) and appears on the website immediately. The Instagram caption is
  generated from the same data and published directly (official API) or
  through the phone's share sheet. The owner also manages inventory, reviews
  reservations and records sales closed by DM or in person, **also without
  signal** (encrypted offline cache + outbox that syncs on reconnect).
  The **Finanzas** tab shows sales, cost, profit and margin per period, how
  much of each bale (paca) was recovered, expenses, and what sells best;
  garments can be put **on offer** with an end date.
- **Website (React, for customers):** browse by category, open a garment,
  *Consultar por WhatsApp* with a prepared message, or *Apartar*
  (reserve) with transfer or cash, and then *Avisar a Avari por WhatsApp*.
- **Owner panel on the web (`/admin`):** orders and inventory from a computer,
  with an HttpOnly cookie session.
- **API (Node/Express + PostgreSQL):** the single source of truth for inventory,
  availability and orders, described by an OpenAPI contract (`docs/openapi.json`).

The same project is the final for **Web Development II** (API, database,
website, security) and **Cross-Platform Mobile Development** (owner app). See
[docs/RUBRIC.md](docs/RUBRIC.md) for how each requirement is met, and
[docs/DECISIONS.md](docs/DECISIONS.md) for why.

User-facing text is Spanish. Code and documentation are English.

## Repository layout

```
api/      Express REST API: PostgreSQL migrations, repositories, services, middleware, tests, red team
web/      React (Vite) customer website + owner panel (/admin)
mobile/   Expo (Expo Router) owner app: MVVM, offline-first, encrypted local store
docs/     openapi.json (contract), RUBRIC, DECISIONS, DEFENSE, security/, rfcs/
CLAUDE.md          System constitution (rules for humans and AI agents)
mobile/CLAUDE.md   Mobile constitution
.github/workflows/ci.yml   Tests, contract, red team, audit, bundle secrets scan
render.yaml        One-click deploy (API + built website as one service)
```

## Architecture

```
 Phone (Expo Go)                       Browser
  Nueva prenda / Inventario / Pedidos   Catálogo / Ficha / Apartar / Pedido / Panel (/admin)
  encrypted SQLite cache + outbox       │  public JSON · owner: HttpOnly cookie
        │  Bearer JWT (Keychain)        │
        └──────────────┬────────────────┘
                 Express API  ── serves web/dist in production
                 │        │         │
          PostgreSQL     Photo bucket  Instagram Graph API (optional)
          (Neon)         photos +    POST /media → /media_publish
          3NF schema     4:5 JPEG
```

### Data model

PostgreSQL in third normal form: `stores`, `users`, `categories`, `photos`,
`items`, `instagram_posts`, `customers`, `orders`, with explicit foreign keys,
CHECK constraints and a partial unique index (one pending order per item).
Schema: `api/db/migrations/001_schema.sql`; rationale: `docs/DECISIONS.md` §B.
Migrations run automatically on start (`npm run migrate` to run them by hand);
each file is applied in one transaction.

### Availability and payments

```
available ──reserve (web)──▶ reserved ──owner confirms payment──▶ sold
    │                           ├──owner releases──▶ available
    │                           └──24 h without payment──▶ available (automatic)
    └──sold by DM / in person──▶ sold ──undo──▶ available
```

- **Every transition is a conditional UPDATE inside a transaction** ("set
  reserved only if it is still available"), backed by a partial unique index.
  When two customers tap *Apartar* at the same moment, exactly one wins and the
  other gets HTTP 409 "Alguien acaba de apartar esta prenda". The test suite
  fires 12 simultaneous reservations and checks that only one succeeds.
- A reservation holds the garment for **24 hours**; then it is released automatically.
- The order is saved **when the customer confirms on the website**, before
  WhatsApp opens. Closing WhatsApp without sending the message doesn't lose
  the reservation.
- A **reservation is not a payment**, and neither is a receipt sent by
  WhatsApp. Only the owner confirms, after seeing the deposit or receiving the
  cash. Confirming marks the item sold.

### Instagram

| Problem | Approach |
|---|---|
| Create a post | **Assisted sharing** (always available): caption copied + 4:5 photo opened in the iOS share sheet. **Direct API** when `IG_USER_ID`/`IG_ACCESS_TOKEN` are set (see `docs/instagram-spike.md`). |
| Mark "Vendida" in the caption | Not possible: the official API cannot edit captions. Avari is the source of truth. The caption points customers to the website. |
| Detect a DM sale | The owner taps *Marcar como vendida* (one tap, with sale channel). |

**Retry safety:** the item is saved before Instagram is contacted, so a failure
never loses the product page. The app shows "La web está bien, pero Instagram
falló" with *Reintentar* and *Compartir en Instagram*. The container id is
stored before publishing and a stored `mediaId` blocks re-publishing. If a
response was lost after Meta published, the retry finds the post by its
`Ref. AV-###` instead of posting again. Uploads carry a `clientRequestId`, so
a retried upload never creates a second item.

## API overview

The full contract is [`docs/openapi.json`](docs/openapi.json) (OpenAPI 3.1,
validated in the tests). Summary:

Public:

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/config` | Store name, categories, WhatsApp link |
| GET | `/api/items?category=&offers=1` | Catalog (available + reserved); `offers=1` only garments on offer |
| GET | `/api/items/sold` | Recently sold (social proof) |
| GET | `/api/items/:ref` | Garment page (also works once sold) |
| POST | `/api/orders` | Reserve (atomic) → order code + payment instructions |
| GET | `/api/orders/:code` | Customer's order status |

Auth: `POST /api/auth/login {email, password, client}` → the web gets an
HttpOnly cookie; the app (`client: "mobile"`) gets a token for the Keychain.
`GET /api/auth/me`, `POST /api/auth/logout`.

Owner (cookie or Bearer token; every `:id` route checks the row belongs to your store):

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/admin/summary` | Counts, pending orders, categories, Instagram configured? |
| GET/POST | `/api/admin/items` | List / create (multipart `photo` + fields, `clientRequestId`) |
| GET/PATCH/DELETE | `/api/admin/items/:id` | Detail / edit / archive |
| POST | `/api/admin/items/:id/sell` | Direct sale `{channel}` |
| POST | `/api/admin/items/:id/available` | Undo a direct sale |
| POST | `/api/admin/items/:id/instagram` | Publish or retry (idempotent) |
| POST | `/api/admin/items/:id/instagram/manual` | Mark as shared manually |
| PATCH | `/api/admin/items/:id/finance` | Cost, bale, final price (owner only) |
| PUT/DELETE | `/api/admin/items/:id/offer` | Put on offer (price or %, optional last day) / remove |
| GET/POST | `/api/admin/purchases` | Bales (pacas) with results / register one |
| GET/PATCH/DELETE | `/api/admin/purchases/:id` | One bale with its garments and expenses |
| GET/POST | `/api/admin/expenses` | Expenses (transport, washing…) |
| DELETE | `/api/admin/expenses/:id` | Remove an expense |
| GET | `/api/admin/finance?from=&to=` | Finance report for a period |
| GET | `/api/admin/orders?status=` | Orders |
| POST | `/api/admin/orders/:id/confirm` | Payment verified → sold (`finalPriceCordobas` if haggled) |
| POST | `/api/admin/orders/:id/cancel` | Release → available |

## Running locally (Windows)

Requirements: Node 22+ and the **Expo Go** app on the phone.

1. **Install everything** (also after pulling new mobile dependencies):

   ```powershell
   npm run install:all
   ```

2. **Fastest way to try it (no database to set up):**

   ```powershell
   npm run build:web
   npm run dev:memory --prefix api
   ```

   Opens the API + website at http://localhost:4000 with an in-memory
   PostgreSQL (PGlite), sample garments marked "Muestra", and the owner
   `demo@avari.local` / `demo` (panel at http://localhost:4000/admin).
   Data is erased when it stops.

3. **With a real database:** create a free PostgreSQL on Neon, copy
   `api/.env.example` to `api/.env` and fill in `DATABASE_URL`, `JWT_SECRET`
   (32+ random characters), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `WHATSAPP_NUMBER`,
   `BANK_DETAILS` and `CORS_ORIGINS`. The `STORAGE_*` photo bucket is optional locally
   (without it photos go to `api/uploads`). Then `npm run dev:api`
   (migrations run on start) and `npm run dev:web` (http://localhost:5173,
   proxies `/api`).

4. **Mobile app**
   - Find your PC's LAN IP with `ipconfig` (IPv4, e.g. 192.168.1.20).
   - Copy `mobile/.env.example` to `mobile/.env` and set
     `EXPO_PUBLIC_API_URL=http://192.168.1.20:4000` (or the Render URL).
   - `npm run dev:mobile` and scan the QR code. Log in with the owner email and password.
   - Phone and PC must be on the same Wi-Fi; allow Node.js through Windows
     Defender Firewall (private networks), or use `npm run start:tunnel --prefix mobile`.

5. **Tests and security checks**

   ```powershell
   npm test --prefix api            # API, OWASP security and OpenAPI contract tests (real PostgreSQL via PGlite)
   npm run redteam --prefix api     # 23 attacks over HTTP → docs/security/redteam/
   npm test --prefix mobile         # offline core, encryption, sync, deep links, MVVM rules
   ```

   The API suite runs on PGlite by default. To run it against a real
   PostgreSQL server through the production driver, set
   `TEST_DATABASE_URL` to a **throwaway** database (its schema is dropped).

6. **Empty the store before real use** (deletes every garment, photo,
   reservation, bale and expense; keeps the owner account). With the
   production `DATABASE_URL` and `STORAGE_*` in `api/.env`:

   ```powershell
   npm run reset:store --prefix api            # shows what would be deleted
   npm run reset:store --prefix api -- --yes   # deletes it (cannot be undone)
   ```

7. **After deploying**, check the live site (read-only, changes nothing):

   ```powershell
   npm run smoke --prefix api -- https://avari-xxxx.onrender.com
   ```

Everything the mobile app uses (camera, photo library, SQLite, secure
storage, crypto, network status, share sheet, clipboard) is included in
Expo Go. No custom build is needed.

### Website traffic ("Sitio web" in Finanzas)

The site counts visits, pages, and taps on WhatsApp and Instagram, without
cookies and without storing anything about the visitor (no IP, no device):
only daily totals (`site_stats`, migration 007). Robots, link previews, uptime
checks, the owner's own pages and browsers with Do Not Track / Global Privacy
Control are not counted. The app's Finanzas tab shows them next to the
website's reservations (confirmed, expired), for the same period, to decide
later whether online payment is worth adding.

### The owner app on an iPhone without the App Store (`/app`)

The same Expo app is also built for the browser (`npm run build:app`, done
by Render on every deploy) and served at **https://avari-e1ot.onrender.com/app**.
On the iPhone: open that address in **Safari** → *Compartir* → *Agregar a
pantalla de inicio*. It opens full screen with the Avari icon and has every
screen of the app, the guided camera and the offline outbox. Differences
and the reasons: [docs/rfcs/0110-react-native-web.md](docs/rfcs/0110-react-native-web.md).

To try it locally: `npm run build:app`, then `npm run dev:memory --prefix api`
and open http://localhost:4000/app.

## Website: home page and brand

The design system is documented in [DESIGN.md](DESIGN.md). What to change, and where:

| To change | Where |
|---|---|
| Campaign photo, headline, button text, photo credit | `web/src/content/home.js` (`campaign`) and the files in `web/public/campaign/` |
| Pieces of the next drop | `web/src/content/home.js` → `drop.refs`, e.g. `['AV-031', 'AV-028']`. Empty = the last batch of uploads automatically |
| Logo | `web/public/brand/avari-wordmark.png` (red) and `avari-wordmark-cream.png` (on red). Keep the 700:206 ratio or update `aspect-ratio` in `web/src/index.css` |
| Brand colors | the variables at the top of `web/src/index.css` (`--paper`, `--red`, `--ink`) |
| 3D hanger | `web/src/three/hanger.js` (parametric source). Re-export the GLB and the static image with `node web/tools/export-hanger.mjs` while `npx vite` runs in `web/` |

The campaign photo is Unsplash photo `sWx6O6f8S3E` by Peter Chirkov (Unsplash
License). It is campaign imagery only: the coat and bag in it are not inventory,
and the site says so next to the photo and in the footer. Replace it with
AVARI's own photography when available.

## Deploying (free tier)

1. Push the repository to GitHub.
2. Render → *New → Blueprint* → select the repo (uses `render.yaml`).
3. Create a free PostgreSQL database on Neon and paste its connection string
   as `DATABASE_URL`. Fill in the other secret variables (`ADMIN_EMAIL`,
   `ADMIN_PASSWORD`, …). `JWT_SECRET` is generated by Render. Set `PUBLIC_URL`
   and `CORS_ORIGINS` to the Render URL.
4. Set `EXPO_PUBLIC_API_URL` in `mobile/.env` to the Render URL and restart Expo.
5. The owner app is at `<Render URL>/app` (see above).

The free Render instance sleeps after inactivity, and the first request can take
about a minute. Open the site a few minutes before a demo.

## Demo script

1. In the app: **Nueva prenda** → *Tomar foto* of a real shirt → *Deportiva*,
   *Camisa*, *M*, Adidas, azul, 350 → **Publicar**.
2. The app shows "¡Publicada! AV-0xx ya está en la web". Share it on
   Instagram (direct API or *Compartir en Instagram* → Feed → paste).
3. On a laptop: open the website → *Deportiva* → *Apartar* with transfer →
   order code and bank details → *Avisar a Avari por WhatsApp*.
4. From a second browser tap *Apartar* on the same shirt → "Alguien acaba de apartar esta prenda".
5. In the app: **Pedidos** shows a badge → *Confirmar pago* → the shirt
   becomes *Vendida* and leaves the catalog. (Or do it from `/admin` on the web.)
6. **Finanzas:** register a bale ("+ Paca"), upload a garment choosing that
   bale, sell it with a haggled price → the bale shows how much was recovered,
   and the month shows sales, profit and margin. Put another garment on offer
   (−20%, 1 semana) → the website shows the red ribbon and the "En oferta" section.
7. **Offline drop:** airplane mode → confirm another order and mark a garment
   sold → force-quit and reopen → airplane mode off → the changes sync.
   Full script: [docs/DEFENSE.md](docs/DEFENSE.md).

## Course deliverables

| Document | What it is |
|---|---|
| [docs/RUBRIC.md](docs/RUBRIC.md) | Combined rubric of both courses with evidence per requirement |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Every architecture decision and why |
| [docs/DEFENSE.md](docs/DEFENSE.md) | Live defense: middleware drills (Web II) and offline drop demo (Mobile) |
| [docs/security/SECURITY.md](docs/security/SECURITY.md) | API threat model, OWASP API Top 10 controls |
| [docs/security/MOBILE.md](docs/security/MOBILE.md) | Mobile binary/storage/deep-link audit |
| [docs/security/redteam/](docs/security/redteam/) | Red-team logs |
| [docs/rfcs/](docs/rfcs/) | Dependency RFCs with `npm audit` |
| [CLAUDE.md](CLAUDE.md), [mobile/CLAUDE.md](mobile/CLAUDE.md) | Constitutions |

## Next

Weekly sales summary, comment "✅ Vendida" on the Instagram post via API,
multiple photos (carousel), customer upload of the transfer receipt, push
notifications, staff accounts with roles, biometric confirmation of payments.

## When paying would be worth it

Everything runs on free plans today. Every provider is replaceable: data lives
in PostgreSQL (portable with `pg_dump`/`pg_restore`), photos are referenced
as `{provider, key, url}`, and the server is plain Node with no host-specific code.

| Limitation that would justify paying | Option to consider |
|---|---|
| Customers wait while the free server wakes up | A paid always-on instance on Render (same `render.yaml`, change `plan`) or another Node host |
| Neon free tier storage or compute limits | Upgrade the same Neon project in place, or move with `pg_dump` to any PostgreSQL host |
| Neon Object Storage free 5 GB runs out | Neon paid plan, or move the bucket to Cloudflare R2 (change the `STORAGE_*` variables) with a script that copies files and rewrites `photo.*` |
| The owner misses reservations when the app is closed | Push notifications with `expo-notifications` and a development build. Requires an Apple Developer account |
| Customers want to pay online | A payment gateway or payment link that operates in Nicaragua. A webhook would confirm the order automatically (`paymentMethod: 'card'`) |
| The Instagram token expires every 60 days | Scheduled job that refreshes the token (small, no cost) |
