# RFC 0102 — [DEPENDENCY RFC] `@noble/ciphers`

**Status:** Accepted · **Scope:** `mobile/` · **Version:** 2.4.0

## Need
AES-256-GCM to encrypt every cached value before it reaches SQLite. React
Native has no WebCrypto `subtle` API, and Expo Go has no native AES module.

## Alternatives
- **Write AES ourselves:** never. Rejected.
- **`crypto-js`:** no authenticated mode (no GCM), and its author has discontinued active development. Rejected.
- **`react-native-aes-crypto` / `react-native-quick-crypto`:** native modules, so they don't run in Expo Go (a development build would be needed).
- **SQLCipher:** see RFC 0101.
- **Chosen:** `@noble/ciphers`: independently audited (Cure53, September 2024, report
  linked in its README), **zero dependencies**, pure TypeScript. GCM gives confidentiality **and**
  integrity: a modified row fails to decrypt (tested).

## Security footprint
- **OS permissions:** none (pure JS).
- **Randomness:** it does not generate nonces itself in our code: we pass
  12-byte nonces from the OS CSPRNG (`expo-crypto`, RFC 0103), a new one per write.
- **Key:** 256-bit, created once with `getRandomBytesAsync`, stored in
  Keychain/Keystore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), deleted on logout.
- `npm audit`: 0.

## Decision
Accepted. Only `src/data/cipher.js` imports it (plus `utils` for hex/utf-8).
