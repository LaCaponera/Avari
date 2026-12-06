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

  // Photos: any S3-compatible bucket (Neon Object Storage, Cloudflare R2…).
  // The standard AWS_* names also work, as some providers write those.
  storage: storageConfig(),

  instagram: {
    userId: env.IG_USER_ID || '',
    accessToken: env.IG_ACCESS_TOKEN || '',
    // New Meta apps (API setup with Unified login) use graph.facebook.com.
    graphHost: (env.IG_GRAPH_HOST || 'https://graph.facebook.com').replace(/\/$/, ''),
    apiVersion: env.IG_API_VERSION || 'v27.0',
  },
};

export function instagramConfigured() {
  return Boolean(config.instagram.userId && config.instagram.accessToken);
}

function storageConfig() {
  const endpoint = (env.STORAGE_ENDPOINT || env.AWS_ENDPOINT_URL_S3 || env.AWS_ENDPOINT_URL || '').replace(/\/$/, '');
  const bucket = env.STORAGE_BUCKET || '';
  return {
    endpoint,
    bucket,
    region: env.STORAGE_REGION || env.AWS_REGION || 'auto',
    accessKeyId: env.STORAGE_ACCESS_KEY_ID || env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY || env.AWS_SECRET_ACCESS_KEY || '',
    // Where browsers and Instagram read the files. Default: path-style URL of
    // a public-read bucket. Set it when a CDN or custom domain sits in front.
    publicBaseUrl: (env.STORAGE_PUBLIC_URL || (endpoint && bucket ? `${endpoint}/${bucket}` : '')).replace(/\/$/, ''),
  };
}
