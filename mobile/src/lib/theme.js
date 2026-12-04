// Same palette as the customer website so both feel like one brand.
export const colors = {
  ink: '#1d2422',
  muted: '#66706c',
  paper: '#fbf8f3',
  surface: '#ffffff',
  line: '#e7e1d8',
  brand: '#1f3d36',
  brandInk: '#f6efe6',
  accent: '#b5643c',
  whatsapp: '#1f8a4c',
  danger: '#b3261e',
  available: '#2f7a4f',
  reserved: '#a0661b',
  sold: '#8a8f8c',
};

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
