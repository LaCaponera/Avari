// Editable content for the home page. Change the campaign photo, the copy and
// the next drop here; no other file needs to change.

export const campaign = {
  // Campaign imagery only: the garments in this photo are NOT inventory.
  // The current photo is a SAMPLE generated with AI for the design (Figma
  // option A). Replace it with AVARI's own shoot: drop the files in
  // web/public/campaign/ and point these paths to them.
  photo: {
    // 'scene': a full photo (street, shop, courtyard) that fills the panel
    // under a flat dark veil, with cream text (Figma option A).
    // 'cutout': a studio photo on white that melts into a paper panel.
    mode: 'scene',
    desktop: '/campaign/scene-1536.webp',
    desktopSmall: '/campaign/scene-1536.webp',
    portrait: '/campaign/scene-900.webp',
    width: 1536,
    height: 1024,
    alt: 'Hombre con abrigo camel y suéter crema en un patio colonial, luz de tarde.',
  },
  credit: {
    text: 'Foto de campaña de muestra',
    url: null,
    note: 'La prenda de la foto no forma parte del inventario.',
  },
  eyebrow: 'Ropa de marca de segunda mano · Nicaragua',
  headline: 'Segunda mano, primera elección.',
  lede: 'Prendas de marca elegidas una por una. Hay una sola unidad de cada pieza: cuando se va, se fue.',
  cta: 'Ver el último drop',
  // Option C (the steel hanger section): why the selection is worth it.
  showcaseTitle: 'Revisada, lavada y verificada.',
  showcaseLede: 'Antes de publicar una prenda verificamos que sea auténtica, la lavamos y la revisamos pieza por pieza. Después cuelga aquí una sola vez.',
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
