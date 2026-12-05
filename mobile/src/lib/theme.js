// Same palette and type as the customer website, so both feel like one brand.
export const colors = {
  ink: '#1e1c1a',
  muted: '#5c5752',
  paper: '#faf7f2',
  paper2: '#f2ede4', // tiles behind photos, skeletons
  surface: '#ffffff',
  line: '#ddd5ca',
  brand: '#6c1316', // AVARI red
  brandDeep: '#561014',
  brandInk: '#f6eee6', // text on red
  accent: '#6c1316',
  whatsapp: '#1f8a4c',
  danger: '#b3261e',
  available: '#2f7a4f',
  reserved: '#a0661b',
  sold: '#8a8f8c',
  offer: '#b3261e',
};

// The website's serif (Gambetta) for titles and the brand; the phone's own
// font for everything else, which reads best at small sizes. Loaded in the
// root layout with expo-font; until then the system serif is used.
export const fonts = {
  serif: 'Gambetta-Regular',
  serifMedium: 'Gambetta-Medium',
};

export const FONT_FILES = {
  'Gambetta-Regular': require('../../assets/fonts/Gambetta-Regular.ttf'),
  'Gambetta-Medium': require('../../assets/fonts/Gambetta-Medium.ttf'),
};

// Text styles used across screens.
export const type = {
  display: { fontFamily: fonts.serif, fontSize: 30, lineHeight: 34, color: colors.ink },
  title: { fontFamily: fonts.serif, fontSize: 22, lineHeight: 26, color: colors.ink },
  heading: { fontSize: 16, fontWeight: '600', color: colors.ink },
  body: { fontSize: 16, color: colors.ink },
  meta: { fontSize: 14, color: colors.muted },
  price: { fontSize: 18, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
  label: { fontSize: 12, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase', color: colors.muted },
};

export const CONDITIONS = [
  { key: 'nueva_etiqueta', label: 'Nueva con etiqueta' },
  { key: 'como_nueva', label: 'Como nueva' },
  { key: 'muy_buena', label: 'Muy buena' },
  { key: 'buena', label: 'Buena' },
];

export const STATUS_LABELS = {
  available: 'Disponible',
  reserved: 'Apartada',
  sold: 'Vendida',
};

export const STATUS_COLORS = {
  available: colors.available,
  reserved: colors.reserved,
  sold: colors.sold,
};

export const SALE_CHANNELS = [
  { key: 'instagram', label: 'Instagram (DM)' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'in_person', label: 'En persona' },
  { key: 'other', label: 'Otro' },
];

export const CHANNEL_LABELS = {
  web: 'Web (apartado)',
  instagram: 'Instagram',
  whatsapp: 'WhatsApp',
  in_person: 'En persona',
  other: 'Otro',
};
