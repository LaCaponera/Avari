# RFC 0006 — [DEPENDENCY RFC] Test tooling: `@electric-sql/pglite`, `@apidevtools/swagger-parser`, `supertest`

**Status:** Accepted · **Scope:** `api/` **devDependencies only** (never installed in production)

## `@electric-sql/pglite` 0.3.16
- **Need:** run the real migrations and the test suite against **real PostgreSQL** without installing a server (Windows laptops, CI).
- **Alternatives:** SQLite in tests (different SQL dialect: partial indexes,
  error codes and CHECK behavior differ, so tests would prove the wrong thing); Docker
  (heavy on student laptops); a shared test database (slow, flaky, secrets).
- PGlite is PostgreSQL compiled to WebAssembly: same parser, same constraints,
  same error codes (`23505` etc.). Zero dependencies. Also powers `npm run dev:memory`.

## `@apidevtools/swagger-parser` 12.1.0
- **Need:** validate `docs/openapi.json` as OpenAPI 3.1 and dereference it so
  `test/contract.test.js` can check real responses against the schemas.
- **Custom?** Writing an OpenAPI validator is not reasonable. (`@readme/openapi-parser` was tried first and crashed on our spec.)

## `supertest` 7.3.2
- **Need:** call the Express app in-process in tests. The de facto standard; 3 dependencies.

## Security footprint
`npm audit` (including dev): 0 vulnerabilities. None of these are in the
production install (`npm ci --omit=dev` on Render).

## Decision
Accepted as devDependencies.
