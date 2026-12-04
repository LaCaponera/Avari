// Central configuration. Every value comes from environment variables so the
// same code runs locally, in tests and on any hosting provider.

const env = process.env;

export const config = {
  port: Number(env.PORT) || 4000,
  mongoUri: env.MONGODB_URI || '',
  jwtSecret: env.JWT_SECRET || '',
  adminPassword: env.ADMIN_PASSWORD || '',
  // Public base URL of the deployed API/web (used for local photo URLs).
  publicUrl: (env.PUBLIC_URL || '').replace(/\/$/, ''),
  // Comma-separated list of allowed browser origins (only needed when the web
  // app is served from a different domain than the API).
  corsOrigins: (env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),

  store: {
    name: 'Avari',
    // International format without "+" or spaces, e.g. 505XXXXXXXX.
    whatsappNumber: (env.WHATSAPP_NUMBER || '').replace(/\D/g, ''),
    instagramHandle: env.INSTAGRAM_HANDLE || '',
    // Shown to a customer only after they reserve with bank transfer.
    // "\n" written literally in .env or the hosting dashboard becomes a line break.
    bankDetails: (env.BANK_DETAILS || '').replace(/\\n/g, '\n'),
    pickupDetails: (env.PICKUP_DETAILS || '').replace(/\\n/g, '\n'),
    refPrefix: env.REF_PREFIX || 'AV',
  },

  // Fixed for v1. Keys are stored in the database; labels are shown to people.
  categories: [
    { key: 'deportiva', label: 'Deportiva' },
    { key: 'elegante', label: 'Elegante' },
    { key: 'casual', label: 'Casual' },
    { key: 'calzado', label: 'Calzado' },
    { key: 'accesorios', label: 'Accesorios' },
  ],

  cloudinary: {
    url: env.CLOUDINARY_URL || '',
    folder: env.CLOUDINARY_FOLDER || 'avari',
  },

  instagram: {
    userId: env.IG_USER_ID || '',
    accessToken: env.IG_ACCESS_TOKEN || '',
    graphHost: env.IG_GRAPH_HOST || 'https://graph.instagram.com',
    apiVersion: env.IG_API_VERSION || 'v27.0',
  },
};

export const categoryKeys = config.categories.map((c) => c.key);

export function categoryLabel(key) {
  return config.categories.find((c) => c.key === key)?.label || key;
}

export function instagramConfigured() {
  return Boolean(config.instagram.userId && config.instagram.accessToken);
}
