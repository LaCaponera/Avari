# Avari — Combined rubric (Web Development II + Cross-Platform Mobile)

One project, two courses. This rubric merges both grading matrices
(COP3851 Web Development II and COP3655 Cross-Platform Mobile, Fall 2026),
adapted to our stack (Express 5 + PostgreSQL, React, Expo/React Native), and
lists the **evidence** for every requirement: a file, a test or a command
anyone can run.

Legend: ✅ done and verified · 🟡 done, needs your action/verification on a device or host · ⬜ not done

Run everything:

```bash
cd api && npm test && npm run redteam && npm audit     # 95 tests · 23/23 attacks blocked · 0 vulns
cd mobile && npm test                                   # 32 tests
```

---

## Part A — Web Development II (COP3851)

### A1. API contract & 3NF relational schema — 25 %
| Requirement (spec §) | How we meet it | Evidence | |
|---|---|---|---|
| Relational DB in 3NF with explicit FKs (§2) | 10 tables, every FK declared, CHECK constraints, partial unique index; derived values (bale share, active offer) computed, never stored | `api/db/migrations/001_schema.sql`, `003_finance_and_offers.sql`, `docs/DECISIONS.md` B1, G1 | ✅ |
| Tenant isolation enforced by the schema | Composite FKs `(purchase_id, store_id)` → `purchases (id, store_id)` | `003_finance_and_offers.sql`; test inserts a cross-store row and expects `23503` | ✅ |
| Atomic migration scripts (§6) | Numbered files, each in one transaction, tracked in `schema_migrations` | `api/src/db/migrate.js`, `npm run migrate` | ✅ |
| Fully validated OpenAPI spec (§6) | OpenAPI 3.1, 30 paths / 38 operations, validated by swagger-parser; **every operation is exercised** and its responses checked against the schema | `docs/openapi.json`, `api/test/contract.test.js` | ✅ |
| Contract-first: spec before endpoints (§1) | Code↔spec route parity, response-schema validation, and a test that fails if any operation lacks a response check; rule in `CLAUDE.md` §1 | contract test (6 tests) | ✅ |
| Parameterized queries only (§1, constitution 3) | `$1…$n` everywhere; constant SQL only | `api/src/repos/*.js`; red team #15 | ✅ |

### A2. Full-stack architecture & middleware — 20 %
| Requirement | How | Evidence | |
|---|---|---|---|
| Clean RESTful routes | Resource routes, correct verbs and codes (201, 204, 404, 409, 413, 429) | `docs/openapi.json`, `api/src/routes/` | ✅ |
| Error middleware | Central handler; PG codes → 400/409; no leaks | `api/src/middleware/errors.js`; red team #17 | ✅ |
| Transactional DB execution | `db().tx()` for every multi-row change (reserve, confirm, cancel, create, expiry); single-row changes (sell, reactivate) are one conditional `UPDATE`, atomic by itself | `api/src/services/inventory.js`; 12-way race test | ✅ |
| Middleware pipeline | headers → CORS → limits → auth → CSRF → ownership → handler → errors | `api/src/app.js`, `docs/DEFENSE.md` §1.1 | ✅ |
| Full stack | React site + owner panel `/admin` (cookie session) | `web/src/pages/AdminPage.jsx` | ✅ |
| Business logic in a testable service | `computeFinance()` is a pure function (rows → report); 9 unit tests incl. bale allocation and UTC−6 day boundaries | `api/src/services/finance.js`, `api/test/finance.test.js` | ✅ |

### A3. API security & BOLA red-team audit — 25 %
| Requirement | How | Evidence | |
|---|---|---|---|
| bcrypt/Argon2 (§2) | bcrypt cost 12 | `api/src/repos/users.js`, RFC 0002 | ✅ |
| HttpOnly; Secure; SameSite=Strict cookies (constitution 4) | `avari_session` cookie (Secure on HTTPS/production) | `cookieOptions()`; red team #10; browser check: `document.cookie` cannot see it | ✅ |
| Row-level authorization middleware on all modifications (§4, constitution 2) | `adminRouter.use('/items/:id', ownsItem)`, `('/orders/:id', ownsOrder)` + repos filter by `store_id` | `api/src/middleware/ownership.js`; test that attacks **every** `{id}` route in the spec | ✅ |
| CORS origin lock, no `*` (§4) | Allowlist function | red team #19 | ✅ |
| Security headers (§4) | CSP, HSTS, nosniff, frame DENY, referrer, no-store | red team #18 | ✅ |
| Rate limits (§4) | login per IP + per email, reserve, order lookup, global | red team #22, #23 | ✅ |
| OWASP API Top 10 documented (§6) | Threat model + control table per category | `docs/security/SECURITY.md` | ✅ |
| Red-team exploit logs (§6) | 23 attacks over HTTP (incl. reading/corrupting another store's finances); clean log + demo log with 2 defenses removed (3 exploits caught) | `api/scripts/redteam.mjs`, `docs/security/redteam/` | ✅ |
| Dependency RFCs with `npm audit` (§5) | One RFC per package, incl. "why not custom middleware" | `docs/rfcs/` (0001–0007); `npm audit` = 0 | ✅ |
| Root CLAUDE.md constitution (§3) | 4 mandated rules + DB, HTTP, RFC, done-definition | `CLAUDE.md` | ✅ |

### A4. Functional community solution — 20 %
| Requirement | How | Evidence | |
|---|---|---|---|
| Runnable full-stack service | `npm run dev:memory` (no setup) or `npm run dev` with Neon | `README.md` | ✅ |
| Real community transactions, reliable | Reserve → confirm/release, direct sales, 24 h expiry, no double selling | `api/test/api.test.js` (21 tests); E2E browser test of reserve → admin confirm | ✅ |
| Owner-requested features | Offers with end date (red ribbon, struck-through price, "Ofertas" section and filter); final price with haggling; bales, expenses and the finance report | `api/test/finance.test.js` (22 tests); browser check of offers on desktop and phone | ✅ |
| Deployed | `render.yaml` (Render free plan + Neon PostgreSQL + Neon Object Storage) | Live at https://avari-e1ot.onrender.com (`/api/health` → `{"ok":true}`) | ✅ |

### A5. Live defense & API extension — 10 %
| Requirement | Preparation | Evidence | |
|---|---|---|---|
| Implement a new middleware authorization rule live | 3 drills with exact code; drill A rehearsed on a copy (43/43 tests) | `docs/DEFENSE.md` Part 1 | ✅ prepared |

---

## Part B — Cross-Platform Mobile (COP3655)

### B1. Navigation graph & screen states — 25 %
| Requirement | How | Evidence | |
|---|---|---|---|
| State machine: Loading / Success / Error / Offline | Transition table, impossible events ignored, data kept on failure | `mobile/src/viewmodels/remoteState.js`; 6 tests | ✅ |
| MVVM decoupling | Views (`src/app`) → ViewModel hooks (`src/viewmodels`) → data (`src/data`, `lib/api.js`) | `mobile/test/architecture.test.mjs` forbids network code in views | ✅ |
| Navigation graph | Expo Router: login → tabs (Hoy, Inventario, Nueva prenda, Finanzas, Pedidos) → item/[id], purchase/[id], modals purchase/new and expense/new, finance/missing; auth gate; not-found | `mobile/src/app/` | ✅ |

### B2. Offline sync & memory safety — 20 %
| Requirement | How | Evidence | |
|---|---|---|---|
| Zero-connectivity fallback on every network call (constitution 2) | `useResource`: encrypted cache → network → cache fallback; NetInfo fail-fast | `mobile/src/viewmodels/useResource.js` | ✅ |
| Reliable offline synchronization | Encrypted outbox, ordered replay on reconnect/foreground, 4xx conflicts dropped and reported, idempotent uploads; money actions (offers, costs, bales, expenses, final prices) also queue, with `clientRequestId` on creations | `mobile/src/data/sync.js`, `data/actions.js`; 5 sync tests; API idempotency tests | ✅ |
| Disposal of streams, timers, controllers (constitution 4) | Abort on blur/unmount, clear intervals, remove listeners | `useResource.js`, `SyncProvider.js`; architecture test counts cleanups | ✅ |
| Rotation & backgrounding without leaks | `orientation: default`, responsive layouts; background stops polling; foreground refetches + syncs | `app.json`, screens, `summary.js` | ✅ code · 🟡 verify on device |

### B3. Mobile security & KeyStore audit — 25 %
| Requirement | How | Evidence | |
|---|---|---|---|
| Tokens in iOS Keychain / Android KeyStore (constitution 3) | expo-secure-store, `WHEN_UNLOCKED_THIS_DEVICE_ONLY` | `mobile/src/lib/auth.js` | ✅ |
| Encrypted local data | AES-256-GCM per value in SQLite; key in Keychain; crypto-shred on logout | `mobile/src/data/`; tests prove no plaintext and tamper detection | ✅ |
| Zero embedded secrets; proxy routing | Only `EXPO_PUBLIC_API_URL` in the bundle; Instagram/photo storage/DB through the API | bundle scan (CI job); architecture test | ✅ |
| Safe deep-link handling | `+native-intent.js` allowlist + ViewModel id validation + auth gate | `mobile/test/deeplink.test.mjs` | ✅ |
| Documented prevention of reverse engineering & local data theft | Threat table, residual risks | `docs/security/MOBILE.md` | ✅ |
| Hardware API (§2) | Guided camera (expo-camera): 4:5 frame, front → back → label sequence, permission at use, no mic, no EXIF/GPS; gallery via expo-image-picker; haptics | `components/GuidedCamera.js`, `useNewItemViewModel.js`, RFC 0105 + 0109 | ✅ |
| Dependency RFCs with OS permission scope (§5) | 0101–0105, 0108, 0109 | `docs/rfcs/` | ✅ |
| Mobile CLAUDE.md constitution (§3) | 4 mandated rules + deep links, RFCs | `mobile/CLAUDE.md` | ✅ |

### B4. Functional community mobile solution — 20 %
| Requirement | How | Evidence | |
|---|---|---|---|
| Solves the community need | The store owner publishes a garment in one step, manages reservations and sales, sees profit per month and per bale, puts garments on offer (one by one or in bulk), shows what needs attention today, and keeps working without signal | screens + `README.md` demo script | ✅ |
| Polished app on emulator/device | Expo Go on a real iPhone, against the deployed API; tested by the owner's family (photo uploads, gallery, offline queue) | `mobile/` | ✅ |

### B5. Live defense & offline drop demo — 10 %
| Requirement | Preparation | Evidence | |
|---|---|---|---|
| Simulate network loss, explain state persistence | 9-step script with what to say, conflict scenario, whiteboard diagram | `docs/DEFENSE.md` Part 2 | ✅ prepared · 🟡 rehearse on the phone |

---

## Part C — Shared: DevSecOps pipeline

| Item | Evidence | |
|---|---|---|
| CI on every push: API tests + contract + red team + `npm audit --audit-level=high`; web lint + build; mobile tests + lint + bundle + secrets scan | `.github/workflows/ci.yml`; green on GitHub Actions (run #5). Run #4 caught a real time-zone bug in undated expenses, fixed in `d18951a` | ✅ |
| Decisions explained | `docs/DECISIONS.md` | ✅ |

## Part D — Honest notes for the graders

- **Contract-first history:** the PostgreSQL schema, the OpenAPI contract and
  the endpoints landed together in one commit (`7c164e6`, the MongoDB →
  PostgreSQL migration). Since then the rule in `CLAUDE.md` §1 applies (and
  Drill A shows the workflow), but the history of that first commit cannot show spec-before-code.
- **Rate limits** are in memory (one instance); see RFC 0004 for the multi-instance plan.
- **No certificate pinning** and **no biometric re-auth** on the phone; both listed in `docs/security/MOBILE.md` §3.
- **Mobile audit:** 3 moderate findings in Expo build tooling, accepted with reasons in RFC 0108.
