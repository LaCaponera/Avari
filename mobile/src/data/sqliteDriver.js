// SQLite driver for createStorage(). Values arrive already encrypted.
import * as SQLite from 'expo-sqlite';

export async function sqliteDriver() {
  const db = await SQLite.openDatabaseAsync('avari.db');
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL, saved_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS outbox (id TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL, created_at INTEGER NOT NULL);
  `);
  return {
    async getCache(key) {
      const row = await db.getFirstAsync('SELECT value, saved_at FROM cache WHERE key = ?', [key]);
      return row ? { value: row.value, savedAt: row.saved_at } : null;
    },
    async putCache(key, value, savedAt) {
      await db.runAsync('INSERT OR REPLACE INTO cache (key, value, saved_at) VALUES (?, ?, ?)', [key, value, savedAt]);
    },
    async putOutbox(id, value, createdAt) {
      await db.runAsync('INSERT OR REPLACE INTO outbox (id, value, created_at) VALUES (?, ?, ?)', [id, value, createdAt]);
    },
    async allOutbox() {
      return db.getAllAsync('SELECT value, created_at AS createdAt FROM outbox ORDER BY created_at');
    },
    async deleteOutbox(id) {
      await db.runAsync('DELETE FROM outbox WHERE id = ?', [id]);
    },
    async wipe() {
      await db.execAsync('DELETE FROM cache; DELETE FROM outbox;');
    },
  };
}
