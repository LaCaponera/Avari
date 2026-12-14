// Web version of sqliteDriver.js: same interface, backed by IndexedDB.
// Values arrive already encrypted, exactly as on the phone.
import { idb } from './idb.web';

export async function sqliteDriver() {
  return {
    async getCache(key) {
      const row = await idb.get('cache', key);
      return row ? { value: row.value, savedAt: row.savedAt } : null;
    },
    async putCache(key, value, savedAt) {
      await idb.put('cache', key, { value, savedAt });
    },
    async putOutbox(id, value, createdAt) {
      await idb.put('outbox', id, { value, createdAt });
    },
    async allOutbox() {
      const rows = await idb.all('outbox');
      return rows.sort((a, b) => a.createdAt - b.createdAt);
    },
    async deleteOutbox(id) {
      await idb.del('outbox', id);
    },
    async wipe() {
      await Promise.all(['cache', 'outbox', 'photos'].map((s) => idb.clear(s)));
    },
  };
}
