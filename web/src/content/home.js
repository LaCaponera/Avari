// Editable content for the home page. Change the campaign photo, the copy and
// the next drop here; no other file needs to change.

export const campaign = {
  // Campaign imagery only: the garments in this photo are NOT inventory.
  // Replace the files in web/public/campaign/ with AVARI's own photography and
  // keep the same names, or point these paths to the new files.
  photo: {
    desktop: '/campaign/hero-2400.webp', // wide crop, model centered
    desktopSmall: '/campaign/hero-1400.webp',
    portrait: '/campaign/hero-portrait-900.webp', // phone crop, model fills the frame
    width: 2400,
    height: 1351,
    // 'cutout': studio photo on white; it melts into the panel (current photo).
    // 'scene': a full photo (street, shop, courtyard); it fills the panel with a
    // dark veil and cream text. Switch to 'scene' when AVARI's own shoot arrives.
    mode: 'cutout',
    alt: 'Modelo con abrigo camel de lana, cuello amplio y suéter negro de cuello alto, sobre fondo blanco.',
  },
  credit: {
    text: 'Foto de campaña: Peter Chirkov en Unsplash',
    url: 'https://unsplash.com/photos/sWx6O6f8S3E',
    note: 'La prenda de la foto no forma parte del inventario.',
  },
  eyebrow: 'Ropa de marca de segunda mano · Nicaragua',
  headline: 'Segunda mano, primera elección.',
  lede: 'Prendas de marca elegidas una por una, revisadas y con una sola unidad de cada pieza.',
  cta: 'Ver el último drop',
};

// The latest drop (the section right after the hero).
// - refs: an editorial selection, in order, e.g. ['AV-031', 'AV-028', 'AV-027'].
//   Sold pieces drop out by themselves. Leave it empty to show the last batch of
//   uploads automatically: every piece uploaded within `windowDays` of the
//   newest one (at least `minPieces`, at most `limit`).
// - date: optional label, e.g. '2026-12-04'. With null, it is the newest
//   piece's upload date.
export const drop = {
  title: 'Último drop',
  refs: [],
  limit: 8,
  windowDays: 3,
  minPieces: 4,
  date: null,
};
