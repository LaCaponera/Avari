# Live defense guide

Two live parts, one per class. Rehearse both with the commands below.

---

## Part 1 — Web II: add a middleware authorization rule live (10 %)

### 1.1 Draw the pipeline first (whiteboard)

```
request
  → securityHeaders           (CSP, HSTS, nosniff, frame DENY)
  → cors(allowlist)           (no *)
  → limits.global             (300/min per IP)
  → express.json(100kb)
  → /api/admin router:
      requireOwner            who are you?          (JWT from cookie or Bearer, user re-loaded)  → 401
      requireSameOrigin       from our site?        (CSRF)                                        → 403
      ownsItem / ownsOrder    is this row yours?    (WHERE store_id = you AND id = :id)            → 404
      ★ NEW RULE GOES HERE ★
      handler                 do the work           (transaction, parameterized SQL)
  → errorHandler              generic message, never SQL                                         → 4xx/5xx
```

Key sentence: *"Authentication answers who you are, ownership answers whether
the row is yours, and a business rule answers whether this action is allowed right now."*

### 1.2 The method (always the same 4 steps, contract-first)

1. **Contract:** add the new response (e.g. `409`) to the route in `docs/openapi.json`.
2. **Test first:** write the failing test in `api/test/security.test.js` or `api.test.js`.
3. **Middleware:** a small function `(req, res, next)` that throws `HttpError`.
4. **Mount it** on the path, run `npm test` and `npm run redteam`.

### 1.3 Drill A — "A sold garment can no longer be edited or deleted"

Middleware (`api/src/middleware/ownership.js`), runs after `ownsItem`, so `req.item` exists:

```js
export function forbidSoldChanges(req, res, next) {
  if (req.item.status === 'sold' && ['PATCH', 'DELETE'].includes(req.method)) {
    throw new HttpError(409, 'Esta prenda ya se vendió: no se puede modificar.');
  }
  next();
}
```

Mount (`api/src/routes/admin.js`), right after the ownership line:

```js
adminRouter.use('/items/:id', ownsItem, forbidSoldChanges);
```

Test:

```js
test('a sold garment cannot be edited', async () => {
  const item = (await h.createItem()).body.item;
  await h.admin('post', `/api/admin/items/${item.id}/sell`).send({ channel: 'other' });
  const res = await h.admin('patch', `/api/admin/items/${item.id}`).send({ priceCordobas: 1 });
  assert.equal(res.status, 409);
});
```

Contract: in `docs/openapi.json` → `/api/admin/items/{id}` → `patch` →
`responses` → add `"409": { "$ref": "#/components/responses/Error" }`
(`delete` already documents 409). The contract must describe every answer a
client can get (`CLAUDE.md` §1); this is why the contract comes first.

Rehearsed: this exact drill was applied to a copy of the repository and
`npm test` passed (43/43) with the new test.

### 1.4 Drill B — "Only the owner role can confirm payments" (roles)

```js
// middleware/auth.js
export const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) throw new HttpError(403, 'No tenés permiso para esta acción.');
  next();
};
// routes/admin.js
adminRouter.post('/orders/:id/confirm', requireRole('owner'), async (req, res) => { … });
```

Here **403** is right (unlike BOLA): the user may see the order but not perform this action.
Database side: nothing to migrate. `users.role` already has `CHECK (role IN ('owner', 'staff'))`,
and `requireOwner` already puts the role in `req.user.role`.

### 1.5 Drill C — "No more than 20 price changes per hour per store"

Reuse our own limiter (RFC 0004), keyed by **store** instead of IP:

```js
const priceChanges = rateLimit({ name: 'price', windowMs: 60 * 60 * 1000, max: 20, key: (req) => req.user.storeId });
adminRouter.patch('/items/:id', priceChanges, async (req, res) => { … });
```

### 1.6 Questions to expect (short answers)

| Question | Answer |
|---|---|
| Why 404 and not 403 for another store's item? | 403 would confirm the id exists. For you it doesn't exist. |
| What if someone forgets the middleware on a new route? | It is mounted on the path prefix, so new routes under `/items/:id` inherit it, and repositories filter by `store_id` anyway. A test walks the OpenAPI spec and attacks every `{id}` route. |
| How do you stop SQL injection? | Values are always bound parameters; SQL text is constant. Red team attack #15. |
| Why not store the JWT in localStorage? | Any XSS could read it. HttpOnly cookies are invisible to JavaScript. |
| How do you stop CSRF with cookies? | SameSite=Strict plus an Origin check on every state-changing request (red team #20). |
| How do you prevent double selling? | Conditional UPDATE in a transaction plus a partial unique index (red team #14). |

---

## Part 2 — Mobile: offline drop demo (10 %)

### 2.1 Setup (before class)
- API reachable from the phone: the Render URL (preferred) or `npm run dev:memory --prefix api` on the laptop with `EXPO_PUBLIC_API_URL=http://<laptop-LAN-IP>:4000`.
- On the website, make 2 reservations so the **Pedidos** tab has pending orders.
- Open the app, log in, visit **Inventario** and **Pedidos** once (this fills the encrypted cache).

### 2.2 Whiteboard (draw while talking)

```
         FETCH            RESOLVE
 idle ─────────▶ loading ─────────▶ success
                   │  ▲    REJECT
          CACHE ───┘  │  ─────────▶ error      (server said no)
                      │    OFFLINE
                      └─FETCH──────  offline    (no signal: keep showing saved data)

 tap "Confirmar pago" ─▶ perform()
        online ─▶ API ─▶ reload
        offline ─▶ encrypted outbox (SQLite) ─▶ optimistic UI "Pendiente de enviar"
                         reconnect / foreground ─▶ flush in order ─▶ server decides
                                                   4xx → drop + tell the owner
```

### 2.3 The demo, step by step

| # | Do | What the audience sees | Say |
|---|---|---|---|
| 1 | Turn on **airplane mode** | Dark strip "Sin conexión · trabajando con datos guardados"; lists still visible with "datos guardados hace X min" | "Offline is a state, not an error. The data shown is the encrypted copy from SQLite." |
| 2 | Pull to refresh on Inventario | No spinner forever, no crash: state goes `loading → offline` instantly | "NetInfo makes the request fail fast; the state machine moves to Offline." |
| 3 | Pedidos → **Confirmar pago** on one order | Alert "Guardado sin conexión"; the card shows "Pendiente de enviar"; the strip says "1 cambio se enviará…" | "The action went into the encrypted outbox and the screen updated optimistically." |
| 4 | Open a garment → **Marcar como vendida → WhatsApp** | Tag "Pendiente de enviar"; strip: 2 changes | "Actions keep their order." |
| 5 | (Optional, strong) **Nueva prenda**: take a photo, fill the form → *Guardar para publicar* | "Guardada sin conexión"; Inventario says "1 prenda nueva se publicará…" | "The photo was copied to the app's documents folder; the draft id is the idempotency key." |
| 6 | **Force-quit the app** and reopen it (still offline) | The pending changes are still there | "State persists across restarts because the outbox is in SQLite, encrypted with a key from the Keychain." |
| 7 | **Rotate the phone** | Layout switches to two columns; nothing reloads or disappears | "State lives in ViewModels, not in the view." |
| 8 | Turn **airplane mode off** | Strip "Enviando 3 cambios…", then disappears; lists refresh; the website shows the garment as sold | "On reconnect, the sync replays the outbox in order, then every screen refetches." |
| 9 | (Optional conflict) Before step 8, release the same order **from the web panel** | Alert "Algunos cambios no se aplicaron: Confirmar AV-0xx …" | "The server is the source of truth: the 409 drops that action and the owner is told." |

### 2.4 Questions to expect

| Question | Answer |
|---|---|
| Where is the data stored offline? | SQLite `avari.db`, every value AES-256-GCM encrypted; the key is in the Keychain/Keystore. |
| What if someone copies the database file? | Ciphertext only. Without the device-bound key it is useless; logout also deletes the key. |
| What about memory leaks on rotation/background? | Requests are aborted on blur/unmount, intervals cleared, listeners removed; a test counts them. Rotation does not remount ViewModels. |
| What if the same action is replayed twice? | Server transitions are idempotent or return 4xx; new garments carry `clientRequestId`. |
| Why not queue Instagram posts? | Posting publicly hours later without the owner watching is a bad surprise; it requires a connection and says so. |
| Where's the MVVM? | `src/app` views → `src/viewmodels` hooks → `src/data` + `lib/api.js`. `test/architecture.test.mjs` forbids network code in views. |
