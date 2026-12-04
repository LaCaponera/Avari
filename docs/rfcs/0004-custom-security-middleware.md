# RFC 0004 — [DEPENDENCY RFC] `helmet`, `express-rate-limit`, `cookie-parser`, `csurf` → custom middleware

**Status:** Packages rejected; custom middleware accepted · **Scope:** `api/`

The course asks every RFC to justify a package *against writing custom
middleware*. Here the custom option won.

| Need | Package considered | What we wrote instead | Lines |
|---|---|---|---|
| Security headers (CSP, HSTS, nosniff, frame-deny, referrer) | `helmet` | `securityHeaders` in `middleware/security.js` | ~25 |
| Rate limiting (login by IP and by email, reservations, order lookups, global) | `express-rate-limit` | `rateLimit()` fixed-window limiter + `limits` | ~45 |
| Read one cookie | `cookie-parser` | `readCookie()` in `middleware/auth.js` | ~8 |
| CSRF | `csurf` (deprecated) | `SameSite=Strict` + `requireSameOrigin` (Origin check on unsafe methods) | ~20 |

## Why custom here
- **Small and fully understood:** each piece fits on one screen, is covered by
  `test/security.test.js` and the red team, and can be explained line by line
  in the live defense, which a package's defaults cannot.
- **Exact policy:** we need limits keyed by *email* as well as IP (to stop a
  slow distributed guess at the owner's password), and a CSP that allows
  exactly Cloudinary images. Configuring packages to do this is about as much code.
- **Supply chain:** four fewer packages (and their dependency trees) on the auth path.
- `csurf` is deprecated; SameSite=Strict plus an Origin check is the current recommendation for cookie sessions.

## Trade-offs (accepted)
- The limiter keeps counters in memory: they reset on restart and are per
  instance. That is fine for one Render instance. With several instances, move the
  counters to PostgreSQL (`INSERT … ON CONFLICT DO UPDATE`) or Redis.
- `helmet` tracks new headers over time; we review `securityHeaders` against
  the OWASP Secure Headers list when upgrading Express.

## Decision
No package. Custom middleware in `src/middleware/security.js` and `auth.js`.
