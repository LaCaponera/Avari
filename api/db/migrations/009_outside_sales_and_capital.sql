-- Money that never passed through the website or the app.
--
-- outside_sales: a sale made elsewhere, or a past period summed up ("in
--   December I sold C$8,000 of shirts that cost me C$5,000"). It counts in
--   the finance report (sales, cost, profit) and, from the day the capital
--   starts, its gross profit (amount − cost) goes into the cash.
--
-- capital_moves: the owner's cash ("capital"). He says once how much he
--   has ('start', with what he keeps saved apart); from then on sales,
--   bales, garment costs and expenses move it by themselves. By hand:
--     in      he puts money in           out     he takes money for himself
--     save    cash → savings             unsave  savings → cash
--     adjust  he counted the cash: the difference (can be negative)
CREATE TABLE outside_sales (
  id                 serial PRIMARY KEY,
  store_id           integer      NOT NULL REFERENCES stores (id) ON DELETE RESTRICT,
  description        varchar(120) NOT NULL CHECK (length(btrim(description)) > 0),
  amount_cordobas    integer      NOT NULL CHECK (amount_cordobas > 0),
  cost_cordobas      integer      CHECK (cost_cordobas >= 0),
  sold_on            date         NOT NULL,
  client_request_id  varchar(64)  UNIQUE,
  created_at         timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX outside_sales_store_date ON outside_sales (store_id, sold_on DESC);

CREATE TABLE capital_moves (
  id                 serial PRIMARY KEY,
  store_id           integer      NOT NULL REFERENCES stores (id) ON DELETE RESTRICT,
  kind               varchar(8)   NOT NULL CHECK (kind IN ('start', 'in', 'out', 'save', 'unsave', 'adjust')),
  amount_cordobas    integer      NOT NULL,
  saved_cordobas     integer      CHECK (saved_cordobas >= 0), -- only for 'start'
  moved_on           date         NOT NULL,
  note               varchar(200) NOT NULL DEFAULT '',
  client_request_id  varchar(64)  UNIQUE,
  created_at         timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT capital_amount_sign CHECK (
    (kind = 'adjust' AND amount_cordobas <> 0) OR (kind = 'start' AND amount_cordobas >= 0) OR (kind IN ('in', 'out', 'save', 'unsave') AND amount_cordobas > 0)
  ),
  CONSTRAINT capital_saved_only_on_start CHECK ((kind = 'start') OR saved_cordobas IS NULL)
);
CREATE INDEX capital_moves_store_date ON capital_moves (store_id, moved_on, id);
