-- Avari schema, Third Normal Form (3NF).
--
-- Every non-key column depends on the key, the whole key and nothing but the
-- key. Facts that belong to something else live in their own table, linked by
-- a foreign key:
--   * a photo's URL depends on (provider, key), not on the garment -> photos
--   * an Instagram post has its own lifecycle                       -> instagram_posts
--   * a customer exists across orders                                -> customers
--   * category labels                                                -> categories
-- Multi-tenancy: every row that belongs to a store carries store_id. All owner
-- queries filter by the logged-in user's store_id (row-level access control).

CREATE TABLE stores (
  id          serial PRIMARY KEY,
  slug        varchar(40)  NOT NULL UNIQUE,
  name        varchar(80)  NOT NULL,
  created_at  timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id             serial PRIMARY KEY,
  store_id       integer      NOT NULL REFERENCES stores (id) ON DELETE RESTRICT,
  email          varchar(254) NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash  varchar(100) NOT NULL, -- bcrypt, never the password
  role           varchar(10)  NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'staff')),
  created_at     timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  key       varchar(30) PRIMARY KEY,
  label     varchar(40) NOT NULL,
  position  smallint    NOT NULL DEFAULT 0
);

CREATE TABLE photos (
  id          serial PRIMARY KEY,
  provider    varchar(20)  NOT NULL CHECK (provider IN ('cloudinary', 'local', 'sample', 'placeholder')),
  key         varchar(200) NOT NULL,
  url         varchar(500) NOT NULL,
  width       integer,
  height      integer,
  created_at  timestamptz  NOT NULL DEFAULT now(),
  UNIQUE (provider, key)
);

-- References like AV-024 come from a sequence: two garments created at the
-- same instant never share a number.
CREATE SEQUENCE item_ref_seq;

CREATE TABLE items (
  id                 serial PRIMARY KEY,
  store_id           integer      NOT NULL REFERENCES stores (id) ON DELETE RESTRICT,
  ref                varchar(12)  NOT NULL UNIQUE,
  garment            varchar(40)  NOT NULL,
  brand              varchar(40)  NOT NULL DEFAULT '',
  size               varchar(20)  NOT NULL,
  color              varchar(30)  NOT NULL DEFAULT '',
  category_key       varchar(30)  NOT NULL REFERENCES categories (key) ON UPDATE CASCADE,
  price_cordobas     integer      NOT NULL CHECK (price_cordobas > 0),
  notes              varchar(500) NOT NULL DEFAULT '',
  photo_id           integer      NOT NULL REFERENCES photos (id) ON DELETE RESTRICT,
  status             varchar(10)  NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'sold')),
  sale_channel       varchar(10)  CHECK (sale_channel IN ('web', 'instagram', 'whatsapp', 'in_person', 'other')),
  sold_at            timestamptz,
  archived_at        timestamptz,
  -- Random id the phone generates per draft: a retried upload returns the
  -- existing garment instead of creating a duplicate.
  client_request_id  varchar(64)  UNIQUE,
  created_at         timestamptz  NOT NULL DEFAULT now(),
  updated_at         timestamptz  NOT NULL DEFAULT now(),
  -- A sold garment always says when and where it was sold, and only then.
  CONSTRAINT items_sold_consistency CHECK ((status = 'sold') = (sold_at IS NOT NULL AND sale_channel IS NOT NULL))
);
CREATE INDEX items_store_status_created ON items (store_id, status, created_at DESC);
CREATE INDEX items_category_status ON items (category_key, status);

CREATE TABLE instagram_posts (
  item_id       integer      PRIMARY KEY REFERENCES items (id) ON DELETE CASCADE,
  status        varchar(12)  NOT NULL DEFAULT 'none' CHECK (status IN ('none', 'publishing', 'published', 'failed', 'manual')),
  container_id  varchar(64),
  media_id      varchar(64)  UNIQUE, -- set once published: never publish twice
  permalink     varchar(300),
  last_error    varchar(300),
  attempts      integer      NOT NULL DEFAULT 0,
  updated_at    timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE customers (
  id          serial PRIMARY KEY,
  store_id    integer      NOT NULL REFERENCES stores (id) ON DELETE RESTRICT,
  phone       varchar(15)  NOT NULL, -- international digits, e.g. 50588881234
  name        varchar(80)  NOT NULL,
  created_at  timestamptz  NOT NULL DEFAULT now(),
  UNIQUE (store_id, phone)
);

-- An order is a reservation ("apartado"). It is not a payment: only the owner
-- confirms payment. price_cordobas is the price agreed when reserving (a fact
-- of the order, not a copy of the current item price).
CREATE TABLE orders (
  id              serial PRIMARY KEY,
  store_id        integer      NOT NULL REFERENCES stores (id) ON DELETE RESTRICT,
  code            varchar(12)  NOT NULL UNIQUE,
  item_id         integer      NOT NULL REFERENCES items (id) ON DELETE RESTRICT,
  customer_id     integer      NOT NULL REFERENCES customers (id) ON DELETE RESTRICT,
  payment_method  varchar(10)  NOT NULL CHECK (payment_method IN ('transfer', 'cash')),
  customer_note   varchar(300) NOT NULL DEFAULT '',
  price_cordobas  integer      NOT NULL CHECK (price_cordobas > 0),
  status          varchar(10)  NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  cancel_reason   varchar(10)  CHECK (cancel_reason IN ('owner', 'expired')),
  created_at      timestamptz  NOT NULL DEFAULT now(),
  expires_at      timestamptz  NOT NULL, -- reservations last 24 hours
  confirmed_at    timestamptz,
  cancelled_at    timestamptz,
  CONSTRAINT orders_confirmed_consistency CHECK ((status = 'confirmed') = (confirmed_at IS NOT NULL)),
  CONSTRAINT orders_cancelled_consistency CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
);
-- The database itself guarantees that a garment has at most one pending
-- reservation, even if two customers tap "Apartar" at the same instant.
CREATE UNIQUE INDEX orders_one_pending_per_item ON orders (item_id) WHERE status = 'pending';
CREATE INDEX orders_store_status_created ON orders (store_id, status, created_at DESC);
CREATE INDEX orders_pending_expiry ON orders (expires_at) WHERE status = 'pending';
