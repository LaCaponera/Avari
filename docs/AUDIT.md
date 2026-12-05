# Visual and performance audit (December 2026)

Measured with `qa/audit.py` (Playwright, Chromium) against the demo server
(`npm run dev:memory`) serving the production build. "Phone" is 390×844 with
4× CPU slowdown and ~1.6 Mbps; "desk" is 1366×900 with no throttling.

## Before

| What | Value |
|---|---|
| Phone, home LCP | 3572 ms |
| Desk, home LCP | ~260 ms |
| Main JS bundle (raw) | 437 KB, sent uncompressed |
| 3D scene chunk (raw) | 531 KB, sent uncompressed |
| Asset caching | 1 hour for everything |

Visual findings on the phone:

- In the catalog, "Talla M" wrapped onto two lines on the cards.
- The offers row and the size row stacked, so the first garment sat low on the screen.
- On a garment page, the buy buttons dropped out of reach once you scrolled down to the details.
- Each garment had a single photo, and there was no way to zoom in on it.

## Changes

- **Server** (`api/src/web.js`):
  - Serves precompressed `.br`/`.gz` files.
  - Caches `/assets/` for one year (immutable) and HTML with `no-cache`.
  - Builds per-garment Open Graph, Twitter and Product JSON-LD tags, so WhatsApp and Instagram links show the photo, price and condition.
- **Build:** `web/scripts/precompress.mjs` compresses the build output from 998 KB to 244 KB with brotli.
- **Bundle:** the admin, reserve and order pages, plus the 3D scene (GSAP and three.js), now load on demand.
- **Garment page:**
  - Swipeable gallery of up to 6 photos with thumbnails and a full-screen viewer with zoom.
  - The garment's condition shown on a 4-step scale.
  - A skeleton while the page loads.
  - On phones, a price and buy bar that appears once the page's own buttons scroll away.
- **Catalog:**
  - One toolbar for offers, brand and sort order.
  - The size row scrolls sideways on phones, and "Talla M" no longer wraps.
  - A floating WhatsApp button on phones.
- **Navigation:** tapping a card grows its photo into the garment page (View Transitions). This turns off when the system asks for reduced motion.

## After

| Page | Phone LCP | Desk LCP | CLS (phone / desk) |
|---|---|---|---|
| Home | **1644 ms** (was 3572) | 200 ms | 0.036 / 0.005 |
| Catalog | 612 ms | 108 ms | 0 / 0.003 |
| Garment | 488 ms | 76 ms | 0 / 0.001 |

The JS the first page needs is 287 KB raw (about 98 KB with brotli).

The catalog's desktop CLS was 0.117 on the first pass: the size row appeared
only after the data loaded and pushed the grid down. The page now keeps an
invisible row in its place while loading, which brings it to 0.003.
