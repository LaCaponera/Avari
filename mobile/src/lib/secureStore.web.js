// Web version of secureStore.js. A browser has no Keychain, so values live in
// localStorage of this origin only. That is the usual place for a web app's
// token; what protects it is the strict Content-Security-Policy of /app
// (script-src 'self': no injected or third-party script can read it).
// Same async API as expo-secure-store, so callers do not change.
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 'web';

const area = () => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // storage blocked (private mode on old browsers)
  }
};

export async function getItemAsync(key) {
  return area()?.getItem(key) ?? null;
}

export async function setItemAsync(key, value) {
  const s = area();
  if (!s) throw new Error('Este navegador no permite guardar la sesión.');
  s.setItem(key, value);
}

export async function deleteItemAsync(key) {
  area()?.removeItem(key);
}
