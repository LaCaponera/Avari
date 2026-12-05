# AVARI: project context (handoff for a new chat)

Last updated: 2026-12-04. Paste this file into a new chat to give it the full picture.

> **2026-12-05 update:** finance panel in the app (bales/pacas, costs by piece or bale, expenses, final price with haggling, profit and margin per period and per bale) and offers (red ribbon on the web, auto-expiry). Migration `003_finance_and_offers.sql`.
>
> **2026-12-04 update:** the API moved from MongoDB to **PostgreSQL** (3NF, migrations, OpenAPI contract), security was hardened (cookie sessions, ownership middleware, red team), the web gained an owner panel (`/admin`), and the app became MVVM + offline-first with an encrypted local store. Sections below are updated; the rubric is `docs/RUBRIC.md`, the reasons `docs/DECISIONS.md`, the live defense `docs/DEFENSE.md`.

## 1. What this is

- **AVARI** is a real second-hand clothing store in Nicaragua that sells through Instagram. Daniel owns it.
- The repo holds the final projects for two university courses, both due **Friday, December 4, 2026**:
  - **Web Development II** covers `web/` and `api/`.
  - **Cross-Platform Mobile Development** covers `mobile/`.
  - Assumption: the courses allow a shared backend. Each folder has its own `package.json`, so they can be split into separate repos without code changes.
- The core idea is that Daniel publishes each garment **once**, from his phone, and that data feeds everything else: the website, the Instagram caption, inventory and orders.

## 2. Ground rules agreed with the user

**Language**
- Code and documentation are in English.
- Customer-facing text is in Spanish, Nicaraguan **voseo** ("Mirá", "Apartá", "Consultá").
- Customer text always says "Avari"/"AVARI".
- Fixed button labels: "Consultar por WhatsApp" and "Avisar a Avari por WhatsApp".
- No em or en dashes in visible text.

**Environment**
- Windows with VS Code, and an iPhone running Expo Go.
- Only free plans for now. The README explains when paying would be worth it.

**Business rules**
- A reservation is saved as soon as the customer confirms on the website, before WhatsApp opens.
- A reservation is not a payment. Only Daniel confirms a payment.
- **No online payment in this version.** The user said it will be added later.
- Payment is by transfer, deposit, or cash at pickup.

**Brand**
- The logo is the serif capital wordmark "AVARI" in deep red on cream. The user provided it on 2026-12-01.
- The old logo with two crossed rackets is discontinued.

**Working rules for the assistant**
- Never enter passwords or credentials.
- Downloads need explicit permission.
- Never commit `.env` files.
- Commit only when the user asks. **Nothing has been committed yet:** the repo is on branch `master` with no commits, and every file is untracked.

## 3. Architecture

```
iPhone (Expo Go, Daniel)              Customer browser
New garment / Inventory / Orders      Home / Catalog / Item / Reserve / Order
        │ JWT, multipart photo               │ public JSON
        └──────────────┬─────────────────────┘
               Express API (serves web/dist in production)
               │            │             │
        PostgreSQL (Neon)  Neon Object Storage (photos)  Instagram Graph API (optional)
```

| Folder | Stack |
|---|---|
| `api/` | Node 22, Express 5, PostgreSQL via `pg` (raw parameterized SQL, numbered atomic migrations), bcryptjs, JWT (HttpOnly cookie for web, Keychain token for mobile), multer, sharp + S3 client (photos in Neon Object Storage), custom security middleware. Tests: supertest + PGlite (real PostgreSQL in WASM), OpenAPI contract test, `npm run redteam`. |
| `web/` | React 19, Vite 8, react-router 7, GSAP 3.15 (ScrollTrigger and SplitText) with @gsap/react, Three.js 0.181. oxlint for linting. |
| `mobile/` | Expo SDK 58 and Expo Router. MVVM (ViewModel hooks), state machine, offline cache + outbox in expo-sqlite encrypted with AES-256-GCM (@noble/ciphers, key in secure-store), NetInfo, expo-crypto, image-picker, sharing, clipboard. All work in Expo Go. |
| `render.yaml` | One free Render web service: it builds the website and the API serves it. |

### Data model
- **Item:** one physical garment, always a single unit. Fields:
  - identity and description: `ref` (for example `AV-024`), `garment`, `brand`, `size`, `color`, `category`, `priceCordobas`, `notes`;
  - photo: `photo {provider, key, url}`;
  - state: `status` (available, reserved or sold), `activeOrder`, `saleChannel`, `soldAt`, `archivedAt`;
  - Instagram: `instagram {status, containerId, mediaId, permalink, lastError}`;
  - retries: `clientRequestId`.
- **Order:** `code`, `item`, snapshot fields, the customer's name and phone, `paymentMethod` (transfer or cash) and `status` (pending, confirmed or cancelled).
- **Counter:** an atomic sequence for `AV-###` references.
- **Categories (fixed):** Deportiva, Elegante, Casual, Calzado, Accesorios.
- There is **no `condition` field** and **no "drop" grouping** in the data.

### Availability flow
```
available ──reserve (web)──▶ reserved ──Daniel confirms payment──▶ sold
    │                          └──Daniel releases──▶ available
    └──sold by DM / in person──▶ sold ──undo──▶ available
```
- Every transition is a conditional UPDATE in a transaction, backed by a partial unique index. Reservations expire after 24 h.
- When two customers reserve the same piece at once, one wins and the other gets HTTP 409: "Alguien acaba de apartar esta prenda".
- A test fires 12 simultaneous reservations and checks that only one succeeds. **77 API tests pass (API, security, contract, finance, photos), 23/23 red-team attacks blocked, 29 mobile tests pass.**

### Instagram
- **Assisted sharing always works:** the app copies the caption and opens the 4:5 photo in the iOS share sheet.
- **Direct publishing through the API** works only when `IG_USER_ID` and `IG_ACCESS_TOKEN` are set.
- The official API cannot edit a caption, so AVARI's own database is the source of truth for "sold".
- Retries are safe:
  - the item is saved before Instagram is called;
  - a stored `mediaId` blocks publishing the same item twice;
  - if a response is lost, the retry finds the post by its "Ref. AV-###" text;
  - `clientRequestId` stops a retried upload from creating a duplicate item.
- `docs/instagram-spike.md` is the guide for testing direct publishing on a test account.
  - The spike was timeboxed to Wednesday, December 2, 12:00. If it did not work by then, the demo uses assisted sharing.
  - **This chat never confirmed whether the spike was run or whether it worked.**

### API endpoints
- **Public:**
  - `GET /api/config`, `GET /api/items?category=`, `GET /api/items/:ref`;
  - `POST /api/orders`, `GET /api/orders/:code`, `GET /api/health`.
- **Owner** (Bearer token from `POST /api/auth/login`):
  - summary: `/api/admin/summary`;
  - items: list and create (multipart), edit, archive, `sell`, `available` (undo a sale), `instagram` (publish or retry), `instagram/manual`;
  - orders: list, `confirm`, `cancel`.
- `api/src/app.js` also serves the website: known client routes get status 200, and unknown routes get a real 404.

### Mobile app (`mobile/src/app`)
- Login screen; tabs for Inventory (`index`), New garment (`new`) and Orders (`orders`, with a badge); `item/[id]` detail screen.
- Libraries are in `src/lib`: api, auth, config, instagramShare, summary, theme.

## 4. Running it (Windows)

```powershell
npm run install:all
npm run dev:api              # needs api/.env (copy api/.env.example)
npm run dev:web              # http://localhost:5173, proxies /api
npm run dev:mobile           # needs mobile/.env with EXPO_PUBLIC_API_URL=http://<PC LAN IP>:4000
npm test                     # API tests on PGlite (in-memory PostgreSQL)
```

**Without a database:**
1. Run `npm run build:web`.
2. Run `npm run dev:memory --prefix api`.
3. Open http://localhost:4000. You get sample garments (marked "Muestra") and the owner `demo@avari.local` / `demo` (panel: /admin). The data is erased when the server stops.

**Gaps:**
- `api/.env` and `mobile/.env` **do not exist yet**. You still need these values:
  - database: `DATABASE_URL` (Neon);
  - owner login: `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `JWT_SECRET` (32+ chars);
  - store details: `WHATSAPP_NUMBER`, `BANK_DETAILS`, `PICKUP_DETAILS`, `PUBLIC_URL`, `INSTAGRAM_HANDLE`;
  - photos: `STORAGE_*` (Neon Object Storage; Cloudinary does not serve Nicaragua);
  - optional, for direct Instagram publishing: `IG_*`.
- Without `WHATSAPP_NUMBER`, the WhatsApp links have no phone number.
- **Deploy:**
  1. Push to GitHub.
  2. In Render, create a Blueprint from `render.yaml`.
  3. Fill in the secret variables.
  4. Point `EXPO_PUBLIC_API_URL` at the Render URL.
- The free Render instance sleeps when idle. Open the site a few minutes before the demo.

**Friday demo script:** see the README.
1. New garment, then Publish.
2. Share it to Instagram.
3. On the website, reserve it by transfer.
4. Optionally show the 409 from a second browser.
5. In the app's Orders tab, confirm the payment.
6. Mark another piece as sold by DM.

## 5. Most recent work: home page redesign (done)

### The brief (from the user)
- An elegant menswear editorial feel, since most customers are men. Prices in C$; WhatsApp is the contact channel.
- **Palette 60–30–10:** warm white, AVARI red, charcoal. Colors live in one place.
- **Never:** gold, gradients, glass, or generic luxury phrases.
- **Nav:** logo, "Último drop", "Catálogo", and WhatsApp as a secondary link.
  - No account or bag icons.
  - No announcement strip.
- **Hero:**
  - a full-width model photo, a short headline, and one charcoal CTA, "Ver el último drop";
  - the photo's source is credited, and the photo is kept separate from the inventory.
- **3D scroll signature:**
  - the user chose a **hanger with a hang tag**;
  - it follows the scroll and reverses on the way back;
  - it moves aside and shrinks when the drop section arrives;
  - no scroll-jacking;
  - a static image replaces it without WebGL or with reduced motion.
- **Drop section:** real data, a configurable selection of pieces, and demo pieces clearly marked as demo.

### What was built
- **Hero:**
  - the Unsplash campaign photo (`sWx6O6f8S3E`, Peter Chirkov) blends into the paper background;
  - the headline is "Segunda mano, *primera elección.*" and the CTA links to `#drop`;
  - a sticky charcoal rail sits under the header, with a 3D hanger hanging from it;
  - on scroll, the hanger turns and its red tag flips to show the lead drop piece's ref, size and price;
  - when the drop arrives, the hanger slides along the rail and shrinks;
  - at rest it sways slightly.
- **Drop:** `selectDrop()` picks curated refs, or else the last batch of uploads.
  - The SplitText title comes from React Bits.
  - An odd-sized drop opens with a featured tile spanning 2×2.
  - Pieces without a photo get SVG line art for their garment type and a "Muestra" label.
- **Red section:** every category with its piece count, plus "Cómo comprar" in 3 steps.
- **Typography:** Gambetta for display type and Switzer for body text, both self-hosted.
- **Restyled pages:** catalog, item, reserve, order and 404 ("Esta percha está vacía.", with an empty hanger).
  - Every page has its own title and description.
  - The index.html head has OG tags, JSON-LD and preloads.
- **Fallbacks:**
  - the 3D loads lazily after page load, at an idle moment;
  - it pauses while off screen;
  - the device pixel ratio is capped;
  - with reduced motion or no WebGL, a static image (`web/public/three/hanger-still.webp`) takes its place.

### Where to change things

| What | Where |
|---|---|
| Campaign photo, headline, CTA, credit | `web/src/content/home.js` (`campaign`) and `web/public/campaign/` |
| Next drop | `drop.refs` in `web/src/content/home.js`, for example `['AV-031','AV-028']`. Leave it empty to use the last batch automatically. |
| Logo | `web/public/brand/avari-wordmark.png` and `avari-wordmark-cream.png`. These are provisional PNGs cropped from the user's image; replace them with an official vector and keep the 700:206 ratio. |
| Colors | CSS variables at the top of `web/src/index.css`: `--paper #faf7f2`, `--red #6c1316`, `--ink #1e1c1a`, and others |
| 3D hanger | `web/src/three/hanger.js`. To re-export it, run `PLAYWRIGHT_FROM=C:/Users/deivi/.cache/jury/package.json node tools/export-hanger.mjs` while `npx vite` runs in `web/`. |

### Other key files
- `web/src/pages/HomePage.jsx`
- `web/src/components/HangerStage.jsx`, `pieces.jsx`, `site.jsx`, `reactbits/SplitText.jsx`
- `web/src/lib/garments.js`
- `web/src/content/selectDrop.js`
- `web/src/useTitle.js`

### Documentation and evidence
- `DESIGN.md` is the design system. It records the three hero compositions and why A, "El perchero", was chosen.
- `PRODUCT.md` is the product record.
- `docs/home-redesign/` holds desktop and mobile screenshots.
- `.jury/baseline/` and `.jury/final/` hold the scorecards.
- `.impeccable/` holds the review captures.

### Skills
- **Executed:** Impeccable (critique, brief, finish review), /awwwards (concepts and QA), /jury (baseline and final).
- **Used as reference only:**
  - React Bits: SplitText was copied from its registry.
  - Blender to web: Blender is not installed, so the model is built procedurally in Three.js and exported to GLB and a static image.

### Verified on the production build (:4000)
- **Navigation:** the CTA and the nav link lead to the drop.
- **Shopping flow:** category filters, item pages, reservation and the order page with its code all work.
- **WhatsApp:** all four links carry the right message text.
- **Status codes:** unknown routes return a real 404.
- **3D animation:** checked at the first viewport, mid-animation, on arrival at the drop and on reverse scroll.
- **Fallbacks:** the reduced-motion fallback works.
- **Quality checks:**
  - axe reports 0 serious violations;
  - scrolling holds 60 fps;
  - there is no horizontal overflow;
  - lint is clean and the build is OK.

### Jury scores
- Baseline: critic **5.1**, estimated jury score about 6.2.
- Final: critic **6.9**, estimated jury score about 8.0.
- Several fixes came after the final scoring and are not reflected in 6.9:
  - per-page titles;
  - the hero preload;
  - the layout-shift fix on the item page;
  - hover states;
  - 44 px tap targets;
  - the 404 hanger.

## 6. Open items and future work

**Before Friday**
- Create `api/.env` (Neon `DATABASE_URL`, owner email/password, JWT, WhatsApp number, bank details, STORAGE_* for photos) and `mobile/.env`.
- Run `npm install` in `mobile/` (new dependencies: expo-sqlite, expo-crypto, netinfo, @noble/ciphers).
- Deploy to Render.
- Test the full flow on the iPhone.
- Run the Instagram spike, or fall back to assisted sharing. Its outcome is unconfirmed.
- Push to GitHub (commits exist locally); CI runs from `.github/workflows/ci.yml`.

**After Friday**
- Online payment, through a gateway that works in Nicaragua, with a webhook that confirms the order.
- Website improvements:
  - SEO: prerender or server-render each route, and add a canonical, a sitemap and robots.txt;
  - View Transitions between pages;
  - subset the fonts to lower mobile LCP, which measured 3.3–4.2 s;
  - real product photos;
  - a `condition` field on items;
  - an official logo in SVG.
- Shop features:
  - full item editing;
  - a weekly sales summary;
  - Instagram carousels;
  - comment "Vendida" on the Instagram post through the API;
  - customers uploading their transfer receipt;
  - push notifications, which need an Apple Developer account;
  - a scheduled job that refreshes the Instagram token every 60 days.

**Run state**
- The in-memory API server that ran on :4000 has stopped.
- Restart it with `npm run build:web`, then `npm run dev:memory --prefix api`.
