# RFC 0103 — [DEPENDENCY RFC] `expo-crypto`

**Status:** Accepted · **Scope:** `mobile/` · **Version:** 58.0.9

## Need
Cryptographically secure random bytes (the AES key and each GCM nonce).
`Math.random()` is not acceptable for keys.

## Alternatives
- **`react-native-get-random-values`:** polyfills `crypto.getRandomValues`
  globally; equivalent, but `expo-crypto` is the Expo-maintained module and is included in Expo Go.

## Security footprint
- **OS permissions:** none. Calls the platform CSPRNG (SecRandomCopyBytes / SecureRandom).
- Note from the SDK 58 docs: the synchronous `getRandomBytes` may fall back to
  `Math.random` *during development*. We use **`getRandomBytesAsync` for the
  key** (generated once), and the sync version only for per-write nonces.
- `npm audit`: 0. Zero dependencies.

## Decision
Accepted.
