// Encrypted local storage: a small cache of server answers plus the outbox of
// actions taken offline. Built on a "driver" (SQLite on the phone, a Map in
// tests) and a cipher: rows are encrypted before they reach the driver.
export function createStorage(driver, cipher) {
  const seal = (value) => cipher.encrypt(JSON.stringify(value));
  const open = (text) => {
    try {
      return JSON.parse(cipher.decrypt(text));
    } catch {
      return undefined; // wrong key or tampered row: treat as missing
    }
  };

  return {
    // ---- cache: last good answer for a screen
    async read(key) {
      const row = await driver.getCache(key);
      if (!row) return null;
      const data = open(row.value);
      return data === undefined ? null : { data, savedAt: row.savedAt };
    },
    async write(key, data) {
      await driver.putCache(key, seal(data), Date.now());
    },

    // ---- outbox: actions to send when the connection is back, in order
    async enqueue(action) {
      const entry = { id: action.id, kind: action.kind, payload: action.payload, label: action.label, createdAt: Date.now() };
      await driver.putOutbox(entry.id, seal(entry), entry.createdAt);
      return entry;
    },
    async pending() {
      const rows = await driver.allOutbox(); // ordered by created_at
      return rows.map((r) => open(r.value)).filter(Boolean);
    },
    async done(id) {
      await driver.deleteOutbox(id);
    },

    async wipe() {
      await driver.wipe();
    },
  };
}

// In-memory driver: tests and the web build.
export function memoryDriver() {
  const cache = new Map();
  const outbox = new Map();
  return {
    rawCache: cache,
    async getCache(key) {
      return cache.get(key) || null;
    },
    async putCache(key, value, savedAt) {
      cache.set(key, { value, savedAt });
    },
    async putOutbox(id, value, createdAt) {
      outbox.set(id, { value, createdAt });
    },
    async allOutbox() {
      return [...outbox.values()].sort((a, b) => a.createdAt - b.createdAt);
    },
    async deleteOutbox(id) {
      outbox.delete(id);
    },
    async wipe() {
      cache.clear();
      outbox.clear();
    },
  };
}
