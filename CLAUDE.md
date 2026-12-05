# Avari — System Constitution

Rules for anyone (human or AI agent) who changes this repository. They are
not suggestions: tests, the contract check and the red team enforce them.
If a rule must change, change this file in the same pull request and say why.

Repository: `api/` (Express 5 + PostgreSQL), `web/` (React + Vite, customer
site and owner panel), `mobile/` (Expo, owner app — its own constitution is
`mobile/CLAUDE.md`), `docs/` (contract, security, RFCs, decisions).

## 1. Contract compliance (contract-first)

- Every endpoint MUST match its signature in `docs/openapi.json` (path, method,
  parameters, request body, response codes and shapes).
- **Order of work for a new or changed endpoint:** (1) database migration if
  needed, (2) `docs/openapi.json`, (3) tests, (4) code. Never generate a route
  handler that has no contract entry yet.
- `npm test` runs `test/contract.test.js`: the spec must validate as OpenAPI
  3.1, every route in code must be in the spec and vice versa, and real
  responses must validate against the documented schemas.

## 2. BOLA prevention (row-level access)

- Every owner route runs `requireOwner` → `requireSameOrigin`, and every route
  addressed by id runs the ownership middleware
  (`ownsItem`, `ownsOrder`, `ownsPurchase`, `ownsExpense`, mounted on the path
  prefix), which loads the row `WHERE store_id = req.user.storeId AND id = $id`.
  A new resource with an `{id}` route needs its own ownership middleware and a
  victim row in the contract-driven BOLA test (the test fails otherwise).
- A row that points to another tenant-owned row uses a **composite foreign
  key** that includes `store_id` (e.g. `(purchase_id, store_id)`), so the
  database itself refuses cross-store links.
- A row of another store answers **404**, never 403.
- Repositories ALSO take `storeId` as their first argument and filter by it
  (defense in depth). No repository function reads or writes owner data
  without a `storeId`.
- Handlers use `req.item` / `req.order` / `req.user.storeId`, never an id or
  store from the body or query string.

## 3. Database rules

- PostgreSQL in 3NF with explicit foreign keys and CHECK constraints.
  Schema changes only through a new numbered file in `api/db/migrations/`;
  each file runs in one transaction (atomic) and is never edited once merged.
- **No dynamic SQL strings.** Values always travel as parameters (`$1, $2…`).
  The only SQL built in code is a choice between constant strings written in
  the source. `db().exec()` is for migrations and tests only.
- Store facts; derive the rest. Values that can be computed from other
  columns (a garment's share of a bale, whether an offer is active) are
  computed in queries or `services/finance.js`, never stored.
- Owner money (costs, bales, final prices, expenses) never appears in public
  answers: `publicItem` must not gain those fields (security test).
- State changes that must not race (reserve, confirm, sell) run in a
  transaction with a conditional `UPDATE … WHERE status = …`; uniqueness rules
  live in the database (unique / partial unique indexes), not only in code.

## 4. Cookie and credential security

- Web session: `avari_session` cookie with `HttpOnly; Secure; SameSite=Strict;
  Path=/api` (`Secure` is set whenever the request is HTTPS or
  `NODE_ENV=production`). The web never receives the token in a body.
- Mobile session: the token is returned in the body only for `client: "mobile"`
  and is stored in the Keychain / Keystore.
- Passwords: bcrypt, cost 12. Login answers the same message for an unknown
  email and a wrong password.
- Secrets only in environment variables. Never commit `.env`. Never log
  tokens, passwords, or customer phone numbers.

## 5. HTTP hardening

- CORS: explicit allowlist from `CORS_ORIGINS`; never `*`, never reflect any origin.
- Security headers on every response (`middleware/security.js`); no `x-powered-by`.
- Rate limits on login, reservations and order lookups; body size limits.
- Errors go through `middleware/errors.js`: generic messages, never SQL,
  stack traces or internal ids of other stores.

## 6. Dependencies (RFC protocol)

- No new npm package without a **[DEPENDENCY RFC]** in `docs/rfcs/`: what it
  does, why custom code is not better, `npm audit` result, size and
  transitive dependencies, and (mobile) OS permissions it adds.
- `npm audit` must report 0 high/critical vulnerabilities in `api/`.

## 7. Definition of done

```
cd api && npm test          # API, contract and security tests
cd api && npm run redteam   # 23 attacks over HTTP, all must be BLOCKED
cd mobile && npm test       # offline core, deep links, architecture rules
```

User-facing text is Spanish; code, comments and docs are English. Never put
personal names in user-facing text.
