# RFC 0101 — [DEPENDENCY RFC] `expo-sqlite`

**Status:** Accepted · **Scope:** `mobile/` · **Version:** 58.0.18 (from `expo/bundledNativeModules.json` for SDK 58)

## Need
Local database for the offline cache (inventory, orders, summary) and the
outbox of actions taken without signal. Must survive app restarts.

## Alternatives
- **AsyncStorage:** plain-text key-value; no transactions; the course forbids
  unencrypted cached community data. Rejected.
- **SecureStore for everything:** Keychain is meant for small secrets (values
  are limited in size and slow); not for lists of orders. It is used for the *key* instead.
- **SQLCipher (`useSQLCipher: true`):** whole-file encryption, but the Expo docs say it is
  not supported in Expo Go, and if the binary lacks SQLCipher, `PRAGMA key` silently does nothing (the data stays plain text). We need Expo Go for the demo,
  and a silent failure mode is unacceptable. Rejected for now.
- **Chosen:** plain SQLite **holding only ciphertext**: every value is
  AES-256-GCM encrypted in JS before it is written (RFC 0102). Table and key
  names (`orders:pending`) are not sensitive.

## Security footprint
- **OS permissions:** none. The database file lives in the app sandbox.
- **Native code:** Expo-maintained; included in Expo Go.
- **Data it can reach:** only `avari.db` in the app's own directory.
- `npm audit`: no findings for this package.

## Decision
Accepted. Only `src/data/sqliteDriver.js` imports it; SQL uses `?` parameters.
