// Opens the encrypted local store once per app run.
//
// The 256-bit key is created on first use with the OS random generator and
// kept in the Keychain (iOS) / Keystore (Android) via expo-secure-store, next
// to the session token. The SQLite file only ever holds ciphertext, so a copy
// of the app's files (backup, rooted phone) reveals nothing without the key.
// The web build (/app in Safari) uses the same code with IndexedDB and
// localStorage instead (sqliteDriver.web.js, secureStore.web.js).
import { bytesToHex, hexToBytes } from '@noble/ciphers/utils.js';
import * as Crypto from 'expo-crypto';
import * as SecureStore from '../lib/secureStore';
import { createCipher } from './cipher';
import { sqliteDriver } from './sqliteDriver';
import { createStorage } from './storage';

const KEY_NAME = 'avari.cacheKey';
let opening = null;

async function loadKey() {
  const saved = await SecureStore.getItemAsync(KEY_NAME);
  if (saved && saved.length === 64) return hexToBytes(saved);
  const key = await Crypto.getRandomBytesAsync(32);
  await SecureStore.setItemAsync(KEY_NAME, bytesToHex(key), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  return key;
}

export function openLocalStore() {
  if (!opening) {
    opening = (async () => {
      const key = await loadKey();
      return createStorage(await sqliteDriver(), createCipher(key, Crypto.getRandomBytes));
    })().catch((err) => {
      opening = null;
      throw err;
    });
  }
  return opening;
}

// Logout: delete the data AND the key ("crypto-shredding"). Even a copy of
// the database made earlier can no longer be decrypted.
export async function destroyLocalStore() {
  try {
    const store = await openLocalStore();
    await store.wipe();
  } catch {
    // nothing stored yet
  }
  await SecureStore.deleteItemAsync(KEY_NAME);
  opening = null;
}
