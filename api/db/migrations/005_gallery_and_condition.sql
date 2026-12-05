-- Several photos per garment and its condition.
--
-- items.photo_id stays the COVER (the photo of the catalog card and of the
-- Instagram post). item_photos holds the extra photos (back, label, details,
-- signs of wear) in order. Each photo row belongs to one garment only.
CREATE TABLE item_photos (
  item_id   integer     NOT NULL REFERENCES items (id) ON DELETE CASCADE,
  photo_id  integer     NOT NULL UNIQUE REFERENCES photos (id) ON DELETE RESTRICT,
  position  smallint    NOT NULL CHECK (position BETWEEN 1 AND 5),
  label     varchar(10) CHECK (label IN ('frente', 'espalda', 'etiqueta', 'detalle', 'uso')),
  PRIMARY KEY (item_id, position)
);

-- Condition of a second-hand garment, on a fixed scale (shown to customers).
ALTER TABLE items
  ADD COLUMN condition varchar(16) CHECK (condition IN ('nueva_etiqueta', 'como_nueva', 'muy_buena', 'buena'));
