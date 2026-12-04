# RFC 0003 — [DEPENDENCY RFC] `jsonwebtoken`

**Status:** Accepted · **Scope:** `api/` runtime · **Version:** 9.0.3

## Need
Sign and verify session tokens (HttpOnly cookie on the web, Keychain on the phone).

## Alternatives
- **Custom HMAC token:** about 30 lines with `crypto.createHmac`, and possible.
  But constant-time comparison, expiry and claim parsing are easy to get subtly
  wrong, and JWT is the format the course expects. Rejected.
- **Server-side sessions table:** would allow instant revocation. We get most
  of that by re-loading the user on every request (a deleted user is out at once).
  Revisit if staff accounts are added.
- **`jose`:** modern and dependency-free; equally valid. `jsonwebtoken` was already in use and tested.

## Security footprint
- `npm audit`: 0. 10 small dependencies (lodash.* helpers, jws, semver, ms).
- Known CVEs: CVE-2022-23540 (bypass via the `none` algorithm when `verify()`
  had no algorithm list) and CVE-2022-23529/23539/23541, all fixed in 9.0.0.
  We run 9.0.3 **and** pin `algorithms: ['HS256']` in `verify()`, so the
  classic `alg: none` and key-confusion attacks are blocked twice
  (red team attacks #5 and #6).
- Secret: `JWT_SECRET` from the environment; the server refuses to start in production with a secret shorter than 32 characters.

## Decision
Accepted.
