// Small key/value store for secrets (session token, cache key).
// Phone: the Keychain (iOS) / Keystore (Android) through expo-secure-store.
// Web: see secureStore.web.js.
export { deleteItemAsync, getItemAsync, setItemAsync, WHEN_UNLOCKED_THIS_DEVICE_ONLY } from 'expo-secure-store';
