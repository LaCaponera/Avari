-- Website traffic, counted without cookies and without storing anything about
-- the visitor (no IP, no device, no user agent): only how many times each
-- thing happened per day. One row per store, day, kind and garment.
--   visit     first page of a browser session (counted in the browser)
--   view      a page; ref = the garment when it is a garment page
--   whatsapp  a tap on a WhatsApp link (ref = the garment it was about)
--   instagram a tap on an Instagram link
CREATE TABLE site_stats (
  store_id  integer     NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  day       date        NOT NULL,
  kind      varchar(10) NOT NULL CHECK (kind IN ('visit', 'view', 'whatsapp', 'instagram')),
  ref       varchar(12) NOT NULL DEFAULT '',
  hits      integer     NOT NULL DEFAULT 0 CHECK (hits >= 0),
  PRIMARY KEY (store_id, day, kind, ref)
);
