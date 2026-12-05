-- Finances and offers.
--
-- How the owner buys stock varies, so both ways are modeled:
--   * by the piece: the garment has its own cost (items.cost_cordobas);
--   * by bale / lot ("paca"): a purchase row holds the total cost and the
--     garments point to it (items.purchase_id). Each garment's share of the
--     bale is DERIVED (proportional to its listing price), never stored, so
--     it is always consistent with the current contents of the bale (3NF).
--   A garment may also be in a bale AND have its own cost: its own cost wins
--   and the rest of the bale is shared among the others.
--
-- Extra costs (transport, washing, shipping…) are expenses. Linked to a bale
-- they become part of that bale's cost; without a bale they are overhead of
-- the period in which they were paid.
--
-- items.sold_price_cordobas is what the customer actually paid (haggling,
-- offers): a fact of the sale, not a copy of the listing price.

CREATE TABLE purchases (
  id                 serial PRIMARY KEY,
  store_id           integer      NOT NULL REFERENCES stores (id) ON DELETE RESTRICT,
  name               varchar(60)  NOT NULL CHECK (length(name) > 0),
  supplier           varchar(60)  NOT NULL DEFAULT '',
  purchased_on       date         NOT NULL DEFAULT current_date,
  cost_cordobas      integer      NOT NULL CHECK (cost_cordobas >= 0),
  -- How many pieces came in the bale (optional). While not all of them are
  -- registered, the missing ones are counted at the average price so the
  -- first garments uploaded do not absorb the whole bale's cost.
  piece_count        integer      CHECK (piece_count > 0 AND piece_count <= 5000),
  notes              varchar(300) NOT NULL DEFAULT '',
  client_request_id  varchar(64)  UNIQUE, -- idempotent retries from the phone's offline outbox
  created_at         timestamptz  NOT NULL DEFAULT now(),
  -- Target of the composite foreign keys below: a garment or an expense can
  -- only point to a bale of ITS OWN store. The database enforces tenant
  -- isolation here, not only the application.
  UNIQUE (id, store_id)
);
CREATE INDEX purchases_store_date ON purchases (store_id, purchased_on DESC);

CREATE TABLE expenses (
  id                 serial PRIMARY KEY,
  store_id           integer      NOT NULL REFERENCES stores (id) ON DELETE RESTRICT,
  purchase_id        integer,
  kind               varchar(12)  NOT NULL CHECK (kind IN ('transporte', 'lavado', 'envio', 'empaque', 'publicidad', 'otro')),
  amount_cordobas    integer      NOT NULL CHECK (amount_cordobas > 0),
  spent_on           date         NOT NULL DEFAULT current_date,
  note               varchar(200) NOT NULL DEFAULT '',
  client_request_id  varchar(64)  UNIQUE,
  created_at         timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT expenses_purchase_same_store FOREIGN KEY (purchase_id, store_id) REFERENCES purchases (id, store_id) ON DELETE RESTRICT
);
CREATE INDEX expenses_store_date ON expenses (store_id, spent_on DESC);
CREATE INDEX expenses_purchase ON expenses (purchase_id) WHERE purchase_id IS NOT NULL;

ALTER TABLE items
  ADD COLUMN cost_cordobas        integer CHECK (cost_cordobas >= 0),
  ADD COLUMN purchase_id          integer,
  ADD COLUMN sold_price_cordobas  integer CHECK (sold_price_cordobas > 0),
  ADD COLUMN offer_price_cordobas integer,
  ADD COLUMN offer_ends_at        timestamptz,
  ADD CONSTRAINT items_purchase_same_store FOREIGN KEY (purchase_id, store_id) REFERENCES purchases (id, store_id) ON DELETE RESTRICT,
  -- The final price exists only for a sold garment.
  ADD CONSTRAINT items_sold_price_only_when_sold CHECK (sold_price_cordobas IS NULL OR status = 'sold'),
  -- An offer is always a real discount on the listing price.
  ADD CONSTRAINT items_offer_below_price CHECK (offer_price_cordobas IS NULL OR (offer_price_cordobas > 0 AND offer_price_cordobas < price_cordobas)),
  ADD CONSTRAINT items_offer_end_needs_offer CHECK (offer_ends_at IS NULL OR offer_price_cordobas IS NOT NULL);

CREATE INDEX items_purchase ON items (purchase_id) WHERE purchase_id IS NOT NULL;
CREATE INDEX items_store_offers ON items (store_id) WHERE offer_price_cordobas IS NOT NULL;
