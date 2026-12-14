# RFC 0110 — [DEPENDENCY RFC] The owner app in the browser (react-native-web)

**Status:** Accepted · **Scope:** `mobile/`, `api/` · **Date:** 2026-12-14

## Need

The owner uses an iPhone. A native install needs the Apple Developer
Program (US$99 a year), and the store does not want to pay it. Expo Go is a
development tool, not a way to run the store every day.

Expo can compile the same app for the browser. Served from our own server at
`/app`, Safari can add it to the home screen: it opens full screen with the
Avari icon, like an installed app, at no cost. It is the **same code**, so
every screen (Hoy, Inventario, Nueva, Finanzas, Pedidos, prenda, pacas,
gastos) works the same and there is nothing to keep in sync by hand.

## Packages

| Package | Why | OS permissions / native scope | Data it can reach |
|---|---|---|---|
| `react-native-web` ~0.22.0 | Renders React Native components as HTML for `expo export -p web` | None (browser only; not part of the phone bundle) | None |
| `react-dom` 19.3.0 (pinned) | Already present; pinned to the exact React version so `npm ci` resolves without `--legacy-peer-deps` | None | None |

## What changes on the web, and how (platform files)

Metro picks `x.web.js` instead of `x.js` in the web build. The phone build
does not change. An architecture test checks that every `.web.js` exports
everything its phone version does.

| Phone | Web | Note |
|---|---|---|
| Keychain (`expo-secure-store`) | `lib/secureStore.web.js`: localStorage of this origin | Usual place for a web token. Protected by `/app`'s CSP (`script-src 'self'`): no injected script can read it. Weaker than the Keychain, stated as a trade-off |
| Encrypted SQLite (`expo-sqlite`) | `data/sqliteDriver.web.js`: IndexedDB | Same encrypted values, same outbox |
| Queued photos in the documents folder | `data/photoFiles.web.js`: Blobs in IndexedDB (`idb:<id>`) | A garment saved without signal keeps its photos after Safari is closed |
| `expo/fetch` photo parts | `lib/form.web.js` + `lib/photoPart.web.js` | The browser's FormData needs Blobs |
| Native `Alert` | `lib/alert.web.js` + `AlertHost` | react-native-web's Alert does nothing: confirmations would silently fail |
| Share sheet (`expo-sharing`) | `lib/instagramShare.web.js`: Web Share API with the photo | Same flow: caption copied, Instagram chosen in the share sheet |
| NetInfo reachability (Google) | `/api/health` of our own origin | Allowed by the CSP; it is the question that matters ("does the server answer?") |

A service worker (`mobile/public/sw.js`) keeps the app shell and bundles,
so after the first visit the app also opens without signal. Data never goes
through it: `/api` is always live.

## Server

`api/src/ownerApp.js` serves `mobile/dist` at `/app` with its own headers:
`camera=(self)` (guided camera), `blob:`/`data:` images (photos picked in the
browser), `noindex`. The customer website keeps its stricter policy
(`camera=()`). Render builds the web app in the same deploy (`render.yaml`).

## Alternatives considered

- **Apple Developer + TestFlight/App Store (US$99/year).** Best native
  experience (Keychain, haptics). Rejected for cost by the owner.
- **Rebuild every screen in the website's `/admin` (React DOM).** Two
  codebases for the same features; `/admin` stays as the desktop panel.
- **Expo's "static" web output.** Not needed: the app is behind a login, so
  a single-page build is enough and simpler to serve.

## Known differences on the web

- No vibration (iOS Safari does not allow it).
- The first open needs signal (to download the app). After that it opens
  offline, and the outbox works as on the phone.
- The session lives in the browser: deleting Safari's website data logs out.
