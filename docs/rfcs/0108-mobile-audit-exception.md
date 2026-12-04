# RFC 0108 — Audit exception: `minimatch` via `@expo/fingerprint`

**Status:** Risk accepted (review at the next Expo SDK upgrade) · **Scope:** `mobile/` build tooling

## Finding (`npm audit`, 2026-12-04)
3 **moderate** findings, one chain: `expo` → `@expo/fingerprint` → `minimatch`
(regular-expression denial of service via glob patterns, and an `escape()` correctness issue).

## Why it is accepted
- `@expo/fingerprint` runs on the **developer's machine/CI** to hash the
  project for builds; it is not part of the JavaScript bundle shipped in the app
  (verified: the exported Android bundle was scanned; see `docs/security/MOBILE.md`).
- Exploiting it requires feeding malicious glob patterns to our own build
  tooling: an attacker who can do that already controls the repository.
- `npm audit fix --force` "fixes" it by **downgrading `expo` to 52**, which would
  break the app and lose 6 SDKs of security fixes. Clearly worse.

## Exit criteria
Re-run `npm audit` on every Expo SDK upgrade; remove this exception when
`@expo/fingerprint` ships a patched `minimatch`.
