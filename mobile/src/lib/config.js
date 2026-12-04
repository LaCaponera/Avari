// EXPO_PUBLIC_ variables are inlined when the bundle is built (see mobile/.env).
// In local development use your PC's LAN IP, e.g. http://192.168.1.20:4000,
// because "localhost" on the iPhone is the iPhone itself.
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');

// Public website. In production Express serves it from the same URL as the API.
export const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');
