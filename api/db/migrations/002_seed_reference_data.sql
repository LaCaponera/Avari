-- Reference data the app needs to work: the store and its fixed categories.
-- The owner account is NOT created here (no password in source control): the
-- server creates it on first start from ADMIN_EMAIL and ADMIN_PASSWORD.

INSERT INTO stores (slug, name) VALUES ('avari', 'Avari');

INSERT INTO categories (key, label, position) VALUES
  ('deportiva', 'Deportiva', 1),
  ('elegante', 'Elegante', 2),
  ('casual', 'Casual', 3),
  ('calzado', 'Calzado', 4),
  ('accesorios', 'Accesorios', 5);
