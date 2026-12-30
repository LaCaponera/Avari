-- The owner's own lists for the garment form: he adds, renames, orders,
-- hides and picks a default without asking a developer.
--   categories  already a table (the website filters by its key). New:
--               it can be hidden (archived_at) and one can be the default.
--   store_options  prendas (garment), marcas (brand) and colores (color).
-- Garments keep their words as text: renaming or hiding an option never
-- breaks a garment that already uses it.
ALTER TABLE categories ADD COLUMN archived_at timestamptz;
ALTER TABLE categories ADD COLUMN is_default boolean NOT NULL DEFAULT false;

CREATE TABLE store_options (
  id           serial PRIMARY KEY,
  store_id     integer     NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  list         varchar(10) NOT NULL CHECK (list IN ('garment', 'brand', 'color')),
  label        varchar(40) NOT NULL CHECK (length(btrim(label)) > 0),
  position     integer     NOT NULL DEFAULT 0,
  is_default   boolean     NOT NULL DEFAULT false,
  archived_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
-- "Nike" and "nike" are the same brand.
CREATE UNIQUE INDEX store_options_label ON store_options (store_id, list, lower(label));
-- At most one default per list.
CREATE UNIQUE INDEX store_options_one_default ON store_options (store_id, list) WHERE is_default;

-- Starting lists: what the app offered until now, plus the words already used.
INSERT INTO store_options (store_id, list, label, position)
SELECT s.id, 'garment', g.label, g.pos
  FROM stores s
 CROSS JOIN (VALUES ('Camisa', 1), ('Camiseta', 2), ('Blusa', 3), ('Pantalón', 4), ('Short', 5), ('Vestido', 6), ('Falda', 7), ('Chaqueta', 8), ('Sudadera', 9), ('Zapatos', 10)) AS g (label, pos);

INSERT INTO store_options (store_id, list, label, position, is_default)
SELECT s.id, 'brand', 'Polo Ralph Lauren', 1, true FROM stores s;

INSERT INTO store_options (store_id, list, label, position)
SELECT s.id, 'color', c.label, c.pos
  FROM stores s
 CROSS JOIN (VALUES ('Negro', 1), ('Blanco', 2), ('Azul', 3), ('Azul marino', 4), ('Gris', 5), ('Rojo', 6), ('Verde', 7), ('Beige', 8), ('Café', 9), ('Rosado', 10), ('Amarillo', 11), ('Morado', 12)) AS c (label, pos);

INSERT INTO store_options (store_id, list, label, position)
SELECT DISTINCT ON (i.store_id, lower(btrim(i.garment))) i.store_id, 'garment', btrim(i.garment), 100
  FROM items i WHERE btrim(i.garment) <> ''
ON CONFLICT DO NOTHING;

INSERT INTO store_options (store_id, list, label, position)
SELECT DISTINCT ON (i.store_id, lower(btrim(i.brand))) i.store_id, 'brand', btrim(i.brand), 100
  FROM items i WHERE btrim(i.brand) <> ''
ON CONFLICT DO NOTHING;

INSERT INTO store_options (store_id, list, label, position)
SELECT DISTINCT ON (i.store_id, lower(btrim(i.color))) i.store_id, 'color', btrim(i.color), 100
  FROM items i WHERE btrim(i.color) <> ''
ON CONFLICT DO NOTHING;
