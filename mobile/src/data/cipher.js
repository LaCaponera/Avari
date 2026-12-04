// AES-256-GCM for everything the app keeps on the phone (cached inventory,
// orders with customer phones, queued actions). GCM also authenticates: a
// tampered value fails to decrypt instead of returning garbage.
//
// Pure module (no Expo imports) so it can be unit-tested in Node.
import { gcm } from '@noble/ciphers/aes.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/ciphers/utils.js';

const NONCE_BYTES = 12; // GCM standard nonce size; a fresh random one per value

export function createCipher(key, randomBytes) {
  if (!(key instanceof Uint8Array) || key.length !== 32) throw new Error('cache key must be 32 bytes');
  const decoder = new TextDecoder();
  return {
    encrypt(text) {
      const nonce = randomBytes(NONCE_BYTES);
      const sealed = gcm(key, nonce).encrypt(utf8ToBytes(text));
      return bytesToHex(nonce) + bytesToHex(sealed);
    },
    decrypt(hex) {
      const bytes = hexToBytes(hex);
      const nonce = bytes.subarray(0, NONCE_BYTES);
      return decoder.decode(gcm(key, nonce).decrypt(bytes.subarray(NONCE_BYTES)));
    },
  };
}
