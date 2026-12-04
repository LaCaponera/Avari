// Central configuration. Every value comes from environment variables so the
// same code runs locally, in tests and on any hosting provider.

const env = process.env;

export const config = {
  port: Number(env.PORT) || 4000,
  isProduction: env.NODE_ENV === 'production',
  // PostgreSQL connection string (Neon in production). Empty: in-memory PGlite
  // is only used by tests and `npm run dev:memory`.
  databaseUrl: env.DATABASE_URL || '',
  jwtSecret: env.JWT_SECRET || '',
  // First owner account, created on first start if it does not exist. The
  // password is hashed with bcrypt; it is never stored as typed.
  adminEmail: (env.ADMIN_EMAIL || '').trim().toLowerCase(),
  adminPassword: env.ADMIN_PASSWORD || '',
  storeSlug: env.STORE_SLUG || 'avari',
  // Public base URL of the deployed API/web (used for local photo URLs).
  publicUrl: (env.PUBLIC_URL || '').replace(/\/$/, ''),
  // Comma-separated list of allowed browser origins (only needed when the web
  // app is served from a different domain than the API).
  corsOrigins: (env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),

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

export function instagramConfigured() {
  return Boolean(config.instagram.userId && config.instagram.accessToken);
}
