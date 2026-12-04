# Avari

Avari is a real second-hand clothing store in Nicaragua that sells through
Instagram. This project gives the owner (Daniel) one place to publish each
garment **once** and reuse that data everywhere:

- **Mobile app (Expo, for Daniel):** take a photo, type brand, size, color,
  price and category, tap *Publicar*. The garment gets a short reference
  (`AV-024`) and appears on the website immediately. The Instagram caption is
  generated from the same data and published directly (official API) or
  through the phone's share sheet. Daniel also manages inventory, reviews
  reservations and records sales closed by DM or in person.
- **Website (React, for customers):** browse by category, open a garment,
  *Consultar por WhatsApp* with a prepared message, or *Apartar*
  (reserve) with transfer or cash, and then *Avisar a Avari por WhatsApp*.
- **API (Node/Express + MongoDB):** the single source of truth for inventory,
  availability and orders.

User-facing text is Spanish. Code and documentation are English.

## Repository layout

```
api/      Express REST API, MongoDB models, Instagram + photo services, tests
web/      React (Vite) customer website
mobile/   Expo (Expo Router) app for the store owner
docs/     Instagram API spike guide
render.yaml  One-click deploy (API + built website as one service)
```

## Architecture

```
 iPhone (Expo Go)                     Customer browser
  Nueva prenda / Inventario / Pedidos   Catálogo / Ficha / Apartar / Pedido
        │  JWT, multipart photo               │  public JSON
        └──────────────┬──────────────────────┘
                 Express API  ── serves web/dist in production
                 │        │         │
          MongoDB Atlas  Cloudinary  Instagram Graph API (optional)
         items, orders   photos +    POST /media → /media_publish
         counters        4:5 JPEG
```

### Data model

- **Item**: one physical garment (always a single unit). It holds `ref`,
  `garment`, `brand`, `size`, `color`, `category`, `priceCordobas`, `notes`,
  `photo {provider, key, url}`, `status` (available | reserved | sold),
  `activeOrder`, `saleChannel`, `soldAt`, `instagram {status, containerId,
  mediaId, permalink, lastError}`, `clientRequestId` and `archivedAt`.
- **Order**: a reservation request. It holds `code`, `item`, snapshot fields,
  customer name and phone, `paymentMethod` (transfer | cash) and `status`
  (pending | confirmed | cancelled).
- **Counter**: atomic sequence for `AV-###` references.

### Availability and payments

```
available ──reserve (web)──▶ reserved ──Daniel confirms payment──▶ sold
    │                           └──Daniel releases──▶ available
    └──sold by DM / in person──▶ sold ──undo──▶ available
```

- **Every transition is one conditional MongoDB update** ("set reserved only
  if it is still available"). MongoDB applies it atomically, so when two
  customers tap *Apartar* at the same moment, exactly one wins and the other
  gets HTTP 409 "Alguien acaba de apartar esta prenda". The test suite fires
  12 simultaneous reservations and checks that only one succeeds.
- The order is saved **when the customer confirms on the website**, before
  WhatsApp opens. Closing WhatsApp without sending the message doesn't lose
  the reservation.
- A **reservation is not a payment**, and neither is a receipt sent by
  WhatsApp. Only Daniel confirms, after he sees the deposit or receives the
  cash. Confirming marks the item sold.

### Instagram

| Problem | Approach |
|---|---|
| Create a post | **Assisted sharing** (always available): caption copied + 4:5 photo opened in the iOS share sheet. **Direct API** when `IG_USER_ID`/`IG_ACCESS_TOKEN` are set (see `docs/instagram-spike.md`). |
| Mark "Vendida" in the caption | Not possible: the official API cannot edit captions. Avari is the source of truth. The caption points customers to the website. |
| Detect a DM sale | Daniel taps *Marcar como vendida* (one tap, with sale channel). |

**Retry safety:** the item is saved before Instagram is contacted, so a failure
never loses the product page. The app shows "La web está bien, pero Instagram
falló" with *Reintentar* and *Compartir en Instagram*. The container id is
stored before publishing and a stored `mediaId` blocks re-publishing. If a
response was lost after Meta published, the retry finds the post by its
`Ref. AV-###` instead of posting again. Uploads carry a `clientRequestId`, so
a retried upload never creates a second item.

## API overview

Public:

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/config` | Store name, categories, WhatsApp link |
| GET | `/api/items?category=` | Catalog (available + reserved) |
| GET | `/api/items/:ref` | Garment page (also works once sold) |
| POST | `/api/orders` | Reserve (atomic) → order code + payment instructions |
| GET | `/api/orders/:code` | Customer's order status |

Owner (Bearer token from `POST /api/auth/login`):

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/admin/summary` | Counts, pending orders, Instagram configured? |
| GET/POST | `/api/admin/items` | List / create (multipart `photo` + fields) |
| GET/PATCH/DELETE | `/api/admin/items/:id` | Detail / edit / archive |
| POST | `/api/admin/items/:id/sell` | Direct sale `{channel}` |
| POST | `/api/admin/items/:id/available` | Undo a direct sale |
| POST | `/api/admin/items/:id/instagram` | Publish or retry (idempotent) |
| POST | `/api/admin/items/:id/instagram/manual` | Mark as shared manually |
| GET | `/api/admin/orders?status=` | Orders |
| POST | `/api/admin/orders/:id/confirm` | Payment verified → sold |
| POST | `/api/admin/orders/:id/cancel` | Release → available |

## Running locally (Windows)

Requirements: Node 22+ and the **Expo Go** app on the iPhone. You don't need a
local MongoDB. Use a free MongoDB Atlas cluster.

1. **Install everything**

   ```powershell
   npm run install:all
   ```

2. **Configure the API**: copy `api/.env.example` to `api/.env` and fill in
   `MONGODB_URI`, `ADMIN_PASSWORD`, `JWT_SECRET`, `WHATSAPP_NUMBER` and
   `BANK_DETAILS`. `CLOUDINARY_URL` is optional locally: without it photos go
   to `api/uploads`, but Instagram direct publishing needs Cloudinary.
   In Atlas, *Network Access* must allow your IP (or `0.0.0.0/0` for hosting).

3. **Start the API**: `npm run dev:api` (http://localhost:4000)

4. **Start the website**: `npm run dev:web` (http://localhost:5173). Vite
   proxies `/api` to the API.

5. **Start the mobile app**
   - Find your PC's LAN IP with `ipconfig` (IPv4, e.g. 192.168.1.20).
   - Copy `mobile/.env.example` to `mobile/.env` and set
     `EXPO_PUBLIC_API_URL=http://192.168.1.20:4000`.
   - `npm run dev:mobile` and scan the QR code with the iPhone camera.
   - The phone and PC must be on the same Wi-Fi. If the phone can't reach the
     API, allow Node.js through Windows Defender Firewall (private networks),
     or deploy the API and point `EXPO_PUBLIC_API_URL` to it. If the QR
     doesn't connect, try `npm run start:tunnel --prefix mobile`.

   **No Atlas yet?** `npm run dev:memory --prefix api` starts the API with a
   temporary in-memory database, eight sample garments (marked "Muestra", drawn
   as line illustrations because they have no real photo) and the owner password
   `demo`. Run `npm run build:web` first and the site is at
   http://localhost:4000. Data is erased when it stops.

6. **Run the tests**: `npm test`. These are API tests against an in-memory
   MongoDB. The first run downloads a MongoDB binary.

Everything used by the mobile app (camera, photo library, share sheet,
clipboard, secure storage) is included in Expo Go. No custom build is needed.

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
3. Fill in the secret environment variables. Set `PUBLIC_URL` to the Render URL.
4. Set `EXPO_PUBLIC_API_URL` in `mobile/.env` to the Render URL and restart Expo.

The free Render instance sleeps after inactivity, and the first request can take
about a minute. Open the site a few minutes before a demo.

## Demo script (Friday)

1. In the app: **Nueva prenda** → *Tomar foto* of a real shirt → *Deportiva*,
   *Camisa*, *M*, Adidas, azul, 350 → **Publicar**.
2. The app shows "¡Publicada! AV-0xx ya está en la web". Show the post on
   Instagram, or tap *Compartir en Instagram* → Feed → paste.
3. On a laptop: open the website → *Deportiva* → the shirt is there → *Apartar*
   with transfer → order code and bank details → *Avisar a Avari por WhatsApp*.
4. Optional: from a second browser tap *Apartar* on the same shirt and get
   "Alguien acaba de apartar esta prenda".
5. In the app: the **Pedidos** tab shows a badge → *Confirmar pago* → the shirt
   becomes *Vendida* and leaves the catalog.
6. Bonus: *Marcar como vendida → Instagram (DM)* on another garment.

Everything except step 2's direct Instagram post works without any Meta approval.

## Academic notes and assumptions

- **Assumed:** the courses allow a shared backend. The web project (Web
  Development II) is `web/` + `api/`. The mobile project (Cross-Platform
  Mobile Development) is `mobile/`, consuming the same documented REST API. If
  a course requires separate repositories, each folder is self-contained (its
  own `package.json`) and can be split without code changes.
- **If Mobile requires local storage (SQLite):** the planned addition is
  offline drafts with `expo-sqlite`, so garments are saved without signal and
  uploaded later. The `clientRequestId` mechanism already makes those delayed
  uploads safe.
- **If Web II requires an admin UI on the web:** the owner endpoints are
  ready. A small orders page can reuse them.

## Scope

**Version 1 (Friday):** publish with photo, automatic reference, generated
caption, Instagram (assisted, plus direct API if the spike works), inventory by
status, catalog by category, WhatsApp inquiry, atomic reservation with payment
instructions, "Avisar a Avari por WhatsApp", pending orders with confirm and
release, direct sales with channel and undo, price edit, archive, deploy.

**Next:** automatic reservation expiry (for example 24 h), full item editing,
weekly sales summary, offline drafts, comment "✅ Vendida" on the Instagram post
via API, multiple photos (carousel), customer uploads of the transfer receipt,
push notifications.

## When paying would be worth it

Everything runs on free plans today. Every provider is replaceable: data lives
in MongoDB (portable with `mongodump`/`mongorestore`), photos are referenced
as `{provider, key, url}`, and the server is plain Node with no host-specific code.

| Limitation that would justify paying | Option to consider |
|---|---|
| Customers wait while the free server wakes up | A paid always-on instance on Render (same `render.yaml`, change `plan`) or another Node host |
| Atlas free cluster storage or performance limits | Upgrade the same Atlas cluster in place (no migration) |
| Cloudinary free monthly credits run out | Cloudinary paid plan, or move to object storage + CDN (e.g. Cloudflare R2) with a script that copies files and rewrites `photo.*` |
| Daniel misses reservations when the app is closed | Push notifications with `expo-notifications` and a development build. Requires an Apple Developer account |
| Customers want to pay online | A payment gateway or payment link that operates in Nicaragua. A webhook would confirm the order automatically (`paymentMethod: 'card'`) |
| The Instagram token expires every 60 days | Scheduled job that refreshes the token (small, no cost) |
