# Avari — Architecture decisions, and why

Each decision: what we chose, why, what it costs, and **one sentence** to
say it at the defense. Ordered from the big picture down.

---

## A. Shape of the system

### A1. One API, two clients (website and owner app)
- **Chosen:** a single Express API is the source of truth. The customer
  website and owner panel (`web/`) and the owner app (`mobile/`) are clients of
  the same documented contract.
- **Why:** a garment is unique. If the website and the app had separate data,
  the same shirt could be sold twice. One API also means one place to secure.
- **Cost:** the API is a single point of failure (acceptable for one store).
- **Say it:** *"Both classes share one API because the business rule that matters most, one garment, one buyer, can only be enforced in one place."*

### A2. PostgreSQL instead of MongoDB
- **Chosen:** PostgreSQL (Neon in production), migrated from the first MongoDB version.
- **Why:** the data is relational (an order belongs to one item and one
  customer; an item has one photo and one category). We need foreign keys,
  CHECK constraints, transactions and partial unique indexes to make
  invalid states **impossible**, not just unlikely. Web II requires 3NF.
- **Cost:** schema changes need migrations; no free-form documents.
- **Say it:** *"Our data has relationships and rules, and PostgreSQL can enforce those rules itself, so a bug in our code cannot break them."*

### A3. Multi-tenant (`store_id`) even with one store
- **Chosen:** every table that holds store data has `store_id`, and every owner query filters by it.
- **Why:** it makes BOLA concrete and testable: the tests and red team create a
  *second store* and prove its owner cannot touch ours. It also lets the
  platform host another store later without a redesign.
- **Cost:** one extra column and parameter everywhere.
- **Say it:** *"We designed for two stores so we could prove that one store can never see another's data."*

---

## B. Database (Web II: 25 %)

### B1. The 3NF schema (`api/db/migrations/001_schema.sql`)
| Table | Holds | Notable rules |
|---|---|---|
| `stores` | the tenant | slug unique |
| `users` | owner accounts | `(store_id)` FK, email unique, bcrypt hash only |
| `categories` | catalog categories | key + label, referenced by items |
| `photos` | provider, key, URLs | one row per uploaded photo |
| `items` | one physical garment | FK to store, category, photo; status CHECK; sold fields consistent with status (CHECK); `client_request_id` unique |
| `instagram_posts` | publishing state per item | separated so publishing facts don't sit on the garment |
| `customers` | name + phone | unique per store and phone: a returning customer is one row |
| `orders` | a reservation | FK to item and customer; status/cancel reason CHECKs; **partial unique index: one pending order per item** |

- **Why 3NF:** every non-key column depends on the key, the whole key and
  nothing but the key. Category labels live once in `categories`; customer
  data lives once in `customers`, not copied into every order.
- **The one "copy" that is not a violation:** `orders.price_cordobas`. It is
  the price **agreed when the order was placed**, a fact about the order. If
  the owner later changes the garment's price, the order must not change.
- **Say it:** *"Each fact is stored once. The only repeated value is the order price, which is a different fact: what the customer agreed to pay."*

### B2. Constraints in the database, not only in code
- Status values, sold/cancelled consistency and "one pending order per item"
  are CHECKs and a partial unique index.
- **Say it:** *"The application checks the rules first to give friendly messages; the database checks them again so they can never be broken."*

### B3. Atomic, numbered migrations
- `001_schema.sql`, `002_seed_reference_data.sql`… Each file runs inside one
  transaction and is recorded in `schema_migrations`. A file that fails leaves
  nothing half-applied. Merged files are never edited; changes are new files.
- **Say it:** *"A migration either applies completely or not at all, and every database has the same history."*

### B4. Plain SQL with bound parameters (no ORM)
- Every value travels as `$1, $2`; the SQL text is constant. The only "dynamic"
  SQL picks between constant strings written in the code.
- **Why not an ORM:** the course asks us to own the schema and the queries;
  the important features (partial indexes, conditional updates) are clearer in SQL.
- **Say it:** *"User input never becomes part of the SQL text, so SQL injection has nowhere to go."*

### B5. Real PostgreSQL in tests (PGlite)
- Tests and `npm run dev:memory` run the **same migrations** on PostgreSQL
  compiled to WebAssembly. No server to install; the same constraint errors (`23505`…) as production.
- **Say it:** *"Our tests run against real PostgreSQL, so when a test passes, the constraints really work."*

---

## C. API design (Web II: 20 % + 25 %)

### C1. Contract-first OpenAPI
- `docs/openapi.json` (OpenAPI 3.1) describes every route. `test/contract.test.js`
  fails if the spec is invalid, if code and spec list different routes, or if
  a real response does not match its schema.
- **Order of work:** migration → contract → tests → code (`CLAUDE.md` §1).
- **Say it:** *"The contract is the law: if the code and the contract disagree, the build fails."*

### C2. Reservations that cannot be double-sold
- Reserving runs in a transaction: `UPDATE items SET status='reserved' WHERE id=$1 AND status='available'`
  (only one request can win), then the order insert, and the partial unique
  index is a second lock. Proven with 8–12 simultaneous requests.
- Holds expire after **24 hours** (store policy); expired holds are released
  before every reservation and on a 5-minute timer.
- **Say it:** *"Two people can tap 'Apartar' at the same millisecond; the database lets exactly one of them win."*

### C3. Error middleware
- One error handler maps known PostgreSQL codes to 400/409 with friendly
  Spanish messages and never returns SQL, stack traces or internal details.

---

## D. Security (Web II: 25 %)

### D1. Ownership middleware (BOLA)
- `adminRouter.use('/items/:id', ownsItem)` loads the row `WHERE store_id = $user AND id = $id`
  for **every** route under that path, now and in the future. Repositories
  filter by store too (defense in depth). Another store's id answers **404**.
- A test walks `docs/openapi.json` and attacks every `{id}` route with the other store's token.
- **Why 404 and not 403:** 403 confirms the id exists, which leaks information.
- **Say it:** *"Before any handler runs, the middleware proves the row belongs to your store; if it doesn't, for you it doesn't exist."*

### D2. Web session in an HttpOnly cookie; phone token in the Keychain
- **Web:** `HttpOnly; Secure; SameSite=Strict; Path=/api`. JavaScript, including any injected script, cannot read it.
- **Phone:** apps have no shared cookie jar and no XSS surface, so the token
  goes in the body (only when `client: "mobile"`) and into the Keychain.
- **CSRF:** SameSite=Strict, plus an Origin check on every state-changing request.
- **Say it:** *"Each client stores the session in the safest place its platform offers: an HttpOnly cookie in the browser, the Keychain on the phone."*

### D3. Custom security middleware instead of helmet / express-rate-limit (RFC 0004)
- A few dozen lines we fully understand, with exactly our policy (login
  limits by IP **and** by email; CSP that allows only our images host).
- **Cost:** in-memory counters (fine for one instance).
- **Say it:** *"We wrote about 100 lines instead of adding four packages, and every line is tested."*

### D4. Red team as code
- `npm run redteam` boots a throwaway API with two stores and runs 21 real
  HTTP attacks mapped to the OWASP API Top 10; logs go to `docs/security/redteam/`.
- We also proved the script finds real holes by removing two defenses on purpose (log included).
- **Say it:** *"We don't just claim it's secure; we attack it on every run, and we proved the attack script catches real holes."*

---

## E. Mobile (Mobile: all criteria)

### E1. MVVM with React hooks as ViewModels
- **View** = screen in `src/app/` (renders, forwards taps).
  **ViewModel** = `useXxxViewModel()` hook (state + intents).
  **Model** = `src/data/` + `lib/api.js`.
- In React, a custom hook *is* a ViewModel: it holds state, exposes
  intents, and the View re-renders reactively when the state changes.
- An architecture test fails if any screen imports the network layer.
- **Say it:** *"Screens only draw; ViewModels decide; the data layer talks to the network and the disk, and a test enforces that separation."*

### E2. One explicit state machine for every screen
- `idle → loading → success | error | offline`, with a transition table; impossible
  events are ignored; data is never thrown away on failure.
- **Say it:** *"Every screen is always in exactly one known state, and going offline is a state, not an error."*

### E3. Offline-first: cache-then-network + outbox
- **Reads:** show the encrypted saved copy instantly, then refresh from the server.
- **Writes:** try the server; without signal, queue in the encrypted outbox,
  update the screen optimistically, and send on reconnect or return to foreground.
- **Which actions queue:** confirm/release an order, sell, reactivate, price,
  **new garment with its photo**. **Not queued:** Instagram (it must not post
  hours later unattended) and delete (destructive; needs current data).
- **Conflicts:** the server wins. If a queued action no longer makes sense
  (the order was already released from the web), the server answers 4xx, the
  action is dropped, and the owner sees what was not applied.
- **Say it:** *"Without signal the owner keeps working; the app remembers what he did and replays it in order when the signal returns, and the server has the final word."*

### E4. Encryption: AES-GCM in JS over SQLite (not SQLCipher)
- SQLCipher does not run in Expo Go, and when it is missing, `PRAGMA key`
  silently does nothing. So we encrypt each value ourselves (audited
  `@noble/ciphers`) and store only ciphertext. The 256-bit key lives in the Keychain/Keystore.
- Logout deletes the data **and the key** (crypto-shredding).
- **Say it:** *"The database file only contains ciphertext; the key lives in the phone's hardware-backed keychain and dies on logout."*

### E5. Lifecycle and memory safety
- Loads are tied to screen focus; leaving a screen **aborts** its request and
  stops its polling; every subscription and timer has a cleanup (a test counts them).
- Background: stop polling; cover the screen for the app switcher. Foreground:
  refetch and sync. Rotation: layouts adapt with `useWindowDimensions`; state
  lives in ViewModels, so nothing is lost.
- **Say it:** *"Nothing keeps running after a screen is gone, and the app pauses in the background and catches up when it returns."*

### E6. Deep links through an allowlist
- `+native-intent.js` sees every link before navigation: known routes with
  numeric ids pass; everything else goes home; query strings are dropped. All screens require login.
- **Say it:** *"A link from outside can only open screens we listed, with ids we validated, and only after login."*

### E7. Camera as the hardware API
- The camera is the store's core workflow (photo → product page). The permission is requested
  at the moment of use; microphone disabled; GPS metadata not read.
- Since 2026-12-05 it is our own guided camera (`expo-camera`, RFC 0109): a 4:5 frame and the
  sequence front → back → label. The gallery picker (`expo-image-picker`) stays for existing photos.

---

## F. Product decisions that shaped the code
- **Reservation ≠ payment:** only the owner confirms after seeing the money; confirming marks the item sold.
- **No exchanges or returns; 24 h hold; sizes posted are accurate:** reflected in the copy and the expiry job.
- **No personal names in user-facing text:** a privacy choice for the owner's family.

---

## G. Finances and offers (added 2026-12-05)

### G1. Both ways of buying: by the piece AND by bale
- **Chosen:** a garment can have its **own cost**, belong to a **bale**
  (`purchases`), or both (its own cost wins; the rest of the bale is shared
  by the others). The owner buys by the piece today, but bales are common in
  second-hand clothing, and the model costs one table.
- **The share of a bale is derived, never stored:** cost × the garment's
  price ÷ the total price of the bale's garments. Storing it would duplicate
  data (a 3NF violation) and go stale every time a garment is added.
- **Proportional to price**, not equal parts: a C$900 jacket "carries" more
  of the bale than a C$150 T-shirt, which matches how the owner prices.
- **Bales uploaded little by little:** if the bale says how many pieces it had,
  the missing ones count at the average price, so the first 5 uploads don't
  carry the cost of all 60 pieces.
- **Say it:** *"We store facts, like what the bale cost and what each garment sold for, and calculate opinions, like each garment's share, so the numbers never contradict each other."*

### G2. Final price is a fact of the sale (haggling)
- `items.sold_price_cordobas` = what the customer actually paid. Confirming
  an order or marking a sale asks for it, pre-filled with the agreed price.
- It is not a copy of `orders.price_cordobas` (the price **agreed** when
  reserving) or `items.price_cordobas` (the **listing** price): three
  different facts that can differ.
- A CHECK keeps it only on sold garments; undoing a sale clears it.

### G3. Two kinds of expenses, two views of money
- Expenses **of a bale** (transport, washing) become part of that bale's cost.
  **General** expenses (packaging, ads) reduce the profit of the month they were paid.
- The panel shows both views: **Ganancia** (revenue − cost of what was sold
  − general expenses) answers "is the business profitable?"; **Caja**
  (revenue − everything spent this period) answers "do I have more or less
  cash than at the start of the month?". Buying a big bale makes Caja negative
  without the business losing money, and the owner needs to see both.

### G4. Tenant isolation in the database itself
- `purchases` has `UNIQUE (id, store_id)`, and items/expenses reference it
  with a **composite foreign key** `(purchase_id, store_id)`. PostgreSQL
  rejects linking a garment or expense to another store's bale, even if
  the application forgot to check. A test inserts such a row directly and expects `23503`.
- **Say it:** *"Even if someone bypasses the API code, the database itself refuses to mix two stores' money."*

### G5. Offers expire by themselves
- The offer price and end are columns; whether an offer is **active** is
  computed in SQL on every read (`offer_ends_at > now()`). No scheduled job,
  so nothing can fail to run.
- CHECK: an offer is always a real discount (`offer < price`); the API refuses
  raising the price at or below an active offer.
- A reservation keeps the offer price at that moment (order snapshot).
- The web shows the old price struck through only if it was the real price.

### G6. Charts without a chart library
- The month bars and breakdowns are plain `View`s with widths/heights:
  ~80 lines, no new dependency, no RFC, nothing to audit, works in Expo Go.

### G7. The math is a pure function
- `computeFinance(rows, period)` takes rows and returns numbers; the database
  part only loads one store's rows. So the money rules are tested without a
  database (`api/test/finance.test.js`), including time zones (a sale at 03:00 UTC on April 1 is still March 31 in Nicaragua).

---

## H. Photos: our own processing + an S3-compatible bucket (2026-12-05)

- **Problem:** Cloudinary refuses accounts from Nicaragua. A VPN would break
  its terms and could cost us every photo, so it was not an option.
- **Chosen:** Neon Object Storage (same account as the database, 5 GB free,
  same region), reached through the **standard S3 API**. The API itself makes
  the four sizes with `sharp` when a photo is uploaded.
- **Not locked in:** the code speaks S3, so Cloudflare R2, Supabase Storage or
  AWS S3 work by changing the `STORAGE_*` variables. Neon Object Storage is in
  beta; this is the exit door.
- **Security side effects (tested):** every upload is decoded, so a fake image
  is refused; re-encoding drops EXIF, so the GPS position of the owner's house
  never reaches the website; a failed upload deletes what it already wrote.
- **CSP:** images are allowed only from `'self'` and the bucket's origin, read from configuration.
- **Say it:** *"We moved the image work into our own API: the store depends only on a standard storage API, and every photo is checked and cleaned before it is published."*

---

## I. Photos, condition and owner app polish (2026-12-05)

### I1. Up to 6 photos per garment, cover first
- `item_photos` (migration 005) keeps the extra photos in order, each with an
  optional label (front, back, label, detail, wear). The cover stays in
  `items.photo_id`, so the catalog query doesn't change and older garments
  keep working.
- Removing the cover promotes the next photo. A garment can never be left
  without a photo, and a gallery can't grow past 6 (409 from the API).
- **Say it:** *"Buyers asked to see the back and the label: now every garment
  has them, and the owner manages them from the phone."*

### I2. Condition instead of measurements
- A fixed 4-step scale (new with tag → good), validated by the API and shown
  on the website as a scale under the price. Measurements in cm were left out
  at the owner's request.

### I3. Link previews rendered by the server
- WhatsApp and Instagram don't run JavaScript. `api/src/web.js` writes the
  title, price, condition and the 4:5 photo into each `/p/AV-…` page's Open
  Graph tags, plus Product JSON-LD, all HTML-escaped (tested against XSS).

### I4. Speed on a phone
- Precompressed brotli files, a 1-year cache for hashed assets, and the 3D
  scene and admin pages loaded on demand. Home LCP on a throttled phone went
  from 3.6 s to 1.6 s (`docs/AUDIT.md`).

### I5. Owner app: guided camera, "Hoy", swipe to confirm, bulk offers
- **Guided camera** (`expo-camera`, RFC 0109): the same 4:5 frame as the
  website and a fixed sequence (front → back → label), so every garment looks alike.
- **"Hoy" is the first tab:** reservations to confirm (with the ones about to
  expire flagged), today's sales and profit, and garments missing a cost.
- **Swipe to confirm a payment:** confirming a reservation moves money, so
  it takes a swipe instead of a tap that could happen by accident. Screen
  readers get a normal button.
- **Bulk offers:** long-press to select garments, then one offer for all.
  Each garment's offer is its own outbox action, so a conflict affects only
  that garment.
- **"Repetir última":** copies category, garment, brand, size, price,
  condition and cost from the previous garment, which suits bale uploads.
  It is saved in the encrypted local store, like everything else on the phone.
- **Brand:** AVARI red, the Gambetta serif for titles, skeletons instead of
  spinners, empty states that say what to do next, and haptics on the
  actions that change data.
