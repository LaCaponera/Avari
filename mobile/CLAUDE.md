# Avari owner app — Mobile Systems Constitution

Applies to everything under `mobile/`. Also read `AGENTS.md` (Expo SDK 58:
check the versioned docs before using any Expo API; install packages with
`npx expo install`). The backend rules are in the root `CLAUDE.md`.

## 1. Pattern: MVVM only

```
src/app/**          Views (Expo Router screens). Render state, forward taps. Nothing else.
src/components/**   Presentational components. No data access.
src/viewmodels/**   ViewModels: one hook per screen (useXxxViewModel) + the shared
                    state machine (remoteState.js), useResource and SyncProvider.
src/data/**         Model / data layer: encrypted storage, outbox sync, connectivity.
src/lib/api.js      The ONLY file that talks HTTP.
```

- **Never place network logic inside a view.** Screens and components never
  import `lib/api` and never call `fetch`. `test/architecture.test.mjs` fails
  the build if they do.
- A view gets everything from its ViewModel: data, `status`, flags (`busy`,
  `online`) and intents (`confirm()`, `publish()`…).

## 2. Resilience: every request has a fallback

- All server data loads through `useResource`, which runs the state machine
  `idle → loading → success | error | offline`, shows the encrypted saved copy
  while loading, saves every good answer, and falls back to it on network
  failure. Every network call is inside try/catch; a network error is never
  shown as a crash or an empty screen.
- Changes go through `SyncProvider.perform()`: if the server cannot be
  reached, the action is stored in the encrypted outbox and replayed on
  reconnect / return to foreground. Only actions that make sense later are
  queueable (confirm/cancel order with final price, sell with final price,
  reactivate, price, condition, new garment with all its photos, offers
  (also in bulk: one action per garment), cost/bale, new bale, expenses);
  Instagram, adding/removing photos of a published garment, and deleting a
  garment or bale require a connection and say so.
- Queued actions must be safe to replay: idempotent on the server, or a 4xx
  that the sync drops and reports to the user. New garments always carry a
  `clientRequestId`.

## 3. Keystore protection: zero plain-text secrets

- The session token and the 256-bit local-data key live ONLY in
  expo-secure-store (iOS Keychain / Android Keystore) with
  `WHEN_UNLOCKED_THIS_DEVICE_ONLY`, always through `src/lib/secureStore.js`.
  The web build (`/app` in Safari) has no Keychain: `secureStore.web.js`
  keeps them in localStorage, protected by `/app`'s CSP. This is the one
  documented exception (RFC 0110).
- Platform differences live only in `*.web.js` twins (Metro picks them in the
  web build). A twin exports everything its phone version does (tested).
  Screens import `Alert` from `src/lib/alert`, never from `react-native`.
- Everything cached on disk (lists, orders with customer phones, the outbox)
  is AES-256-GCM encrypted before it reaches SQLite (`src/data/cipher.js`).
  Never write customer or order data to SQLite, files or logs in plain text.
- The app bundle contains no API keys or secrets: only `EXPO_PUBLIC_API_URL`.
  Instagram, photo-storage and database credentials stay on the server, and the
  app reaches those services only through the Avari API (proxy).
- Logout deletes the token, the local data **and** the key.

## 4. Lifecycle and disposal

- Every effect that subscribes, starts a timer or opens a request MUST return
  a cleanup: `clearInterval`, `subscription.remove()`, `AbortController.abort()`.
- Data loads are tied to screen focus (`useFocusEffect`): leaving a screen
  aborts its request and stops its polling.
- Background: polling stops; the app-switcher snapshot is covered
  (`PrivacyShield`). Foreground: refetch and flush the outbox.
- Rotation: layouts read `useWindowDimensions()`; state lives in ViewModels,
  so nothing is lost or refetched on rotation.

## 5. Deep links

- Every incoming link passes `src/app/+native-intent.js`: an allowlist of
  routes with validated parameters; everything else goes to `/`. Query strings
  are dropped. ViewModels validate ids again (`viewmodels/itemId.js`).
- Every screen except login requires a session (`AuthGate`), deep links included.

## 6. Dependencies

Prefer a few lines of our own over a package when the need is small: the
finance charts are plain `View`s (`components/charts.js`) and the amount
dialog is our own `Modal` (`components/PromptModal.js`, because `Alert.prompt`
is iOS-only), and swipe-to-confirm is `PanResponder` + `Animated`
(`components/SlideToConfirm.js`) instead of a gesture library.

New packages need a [DEPENDENCY RFC] in `docs/rfcs/` covering OS permissions,
native code, data it can reach, and `npm audit`. Prefer Expo modules included
in Expo Go.

## Definition of done

`npm test` (offline core, deep links, architecture), `npx oxlint src`,
`npx expo export --platform android` builds, and the offline drop demo in
`docs/DEFENSE.md` works on a device.
