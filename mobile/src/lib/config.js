// EXPO_PUBLIC_ variables are inlined when the bundle is built (see mobile/.env).
// In local development use your PC's LAN IP, e.g. http://192.168.1.20:4000,
// because "localhost" on the iPhone is the iPhone itself.
//
// The web build (/app, opened in Safari) is served by the same server as the
// API, so it always talks to its own origin. EXPO_PUBLIC_WEB_API_URL overrides
// that only for `expo start --web` during development.
import { Platform } from 'react-native';

const trim = (u) => u.replace(/\/$/, '');
const sameOrigin = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : null;

export const API_URL = trim(
  (Platform.OS === 'web' && (process.env.EXPO_PUBLIC_WEB_API_URL || sameOrigin)) || process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000',
);

// Public website. In production Express serves it from the same URL as the API.
export const WEB_URL = trim((Platform.OS === 'web' && sameOrigin) || process.env.EXPO_PUBLIC_WEB_URL || process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000');
