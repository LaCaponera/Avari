# Avari owner app — Mobile Security

What an attacker could try against the phone app and why it fails. Written
for the "Mobile Binary Audit": hardcoded credentials, unencrypted local
data, vulnerable deep-link handlers, and reverse engineering.

## 1. What is on the phone

| Data | Where | Protection |
|---|---|---|
| Session token (JWT, 7 days) | Keychain (iOS) / Keystore-backed storage (Android) via `expo-secure-store` | `WHEN_UNLOCKED_THIS_DEVICE_ONLY`: unreadable while locked, excluded from backups and device migration |
| 256-bit local-data key | Same as above (`avari.cacheKey`) | Created with the OS CSPRNG on first use; deleted on logout |
| Cached inventory, orders (customer names and WhatsApp numbers), summary | SQLite `avari.db` in the app sandbox | Each value **AES-256-GCM** encrypted before it is written (`src/data/cipher.js`) with a fresh 96-bit nonce; GCM authentication rejects tampered rows |
| Outbox (actions taken offline) | Same SQLite file, `outbox` table | Encrypted like the cache |
| Photo of a garment queued offline | App documents folder | Not sensitive (it will be public); deleted after upload |

Nothing is written to AsyncStorage, plain files or logs (enforced by
`mobile/test/architecture.test.mjs`).

## 2. Threats and controls

| Threat | Control | Evidence |
|---|---|---|
| **Hardcoded API credentials** in the bundle | The app holds no secrets. Instagram, photo-storage and database credentials live only on the server; the app reaches them through the Avari API (**proxy routing**), authenticated with the owner's own session | Exported Android bundle scanned for secret patterns: none; only `EXPO_PUBLIC_API_URL` is inlined. Architecture test: only `EXPO_PUBLIC_(API\|WEB)_URL` env vars are read and no credential-looking literals exist |
| **Stolen/rooted phone or backup copy reads local data** | SQLite holds only ciphertext; the key is in the Keychain/Keystore, bound to this device and the unlocked state | Unit test: the raw stored row contains no customer name or phone; a different key reads nothing |
| **Tampering with cached data** (e.g., edit an order to look confirmed) | GCM authentication tag: a modified row fails to decrypt and is treated as missing; the server is the source of truth anyway | Unit test "a tampered row … reads as missing" |
| **Session theft after logout / device handover** | Logout deletes the token, wipes the cache and outbox, and deletes the key (crypto-shredding: old copies of the file become useless) | `lib/auth.js` → `destroyLocalStore()` |
| **Expired session destroying unsent work** | A 401 (token expired/invalid) only deletes the token: the encrypted outbox is kept and sent after the next login **with the same account** (owner email kept in the Keychain); a login with another account crypto-shreds it first. The outbox also never drops an action on a 401 | `lib/auth.js` (`expire` vs `logout`), `data/sync.js`; offline test |
| **App switcher snapshot leaks customer phones** | `PrivacyShield` covers the screen when the app becomes inactive/background | `components/status.js` |
| **Malicious deep link** (`avari://item/1;DROP`, path traversal, injected query params, other schemes) | `+native-intent.js` allowlist: only known routes with numeric ids pass; query strings are dropped; everything else → `/`. Ids validated again in the ViewModel. All screens behind `AuthGate` | `mobile/test/deeplink.test.mjs` (9 malicious links + injected query string) |
| **Reverse engineering the binary** | Hermes bytecode is not real protection, so we assume the attacker can read all of the app's code. That is acceptable because the app contains no secrets and **all authorization happens on the server** (row-level ownership, see `docs/security/SECURITY.md`). Reading the code reveals only public API routes that are already documented in `docs/openapi.json` | Red team: every owner route refuses a forged token or another store's token |
| **Man-in-the-middle** | The production `EXPO_PUBLIC_API_URL` is HTTPS (Render) and the API sends HSTS; the token only travels over that connection. Plain HTTP is used only in local development on the home Wi-Fi | `api/src/middleware/security.js`, `README.md` |
| **Replay/duplication of queued actions** | Server-side idempotency: confirm/cancel/sell are state transitions (a replay returns 4xx and is dropped), new garments carry `clientRequestId` | `mobile/test/offline.test.mjs` (sync tests); `api/test/api.test.js` |
| **Camera/photo permissions abuse** | Permission requested only on *Tomar foto*; microphone disabled; photos read with `exif: false` (no GPS metadata) | `app.json`, `useNewItemViewModel.js` |
| **Vulnerable dependencies** | RFC per package (permissions, footprint); `npm audit` reviewed | `docs/rfcs/` (one accepted moderate finding in build tooling, RFC 0108) |

## 3. Residual risks (honest list)

- **Jailbroken/rooted devices with a live session**: an attacker with
  code-execution on an unlocked phone can call the API as the owner. Out of
  scope for a small store; mitigation would be biometric re-auth for
  confirming payments (`expo-local-authentication`), listed as future work.
- **Certificate pinning** is not implemented (it needs a development build and
  makes certificate rotation risky on a free host). We rely on standard TLS validation.
- Expo Go is used for the demo; a production release would be an EAS build
  with the same code (no secrets change).

## 4. How to verify (reproducible)

```bash
cd mobile
npm test                                   # crypto, state machine, sync, deep links, architecture
npx expo export --platform android --output-dir /tmp/exp
strings /tmp/exp/_expo/static/js/android/*.hbc | grep -iE "secret|api_key|postgres://|BEGIN PRIVATE"   # → nothing
```
