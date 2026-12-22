// Unit tests for the offline-first core of the owner app. They run in Node
// (no phone needed): npm test inside mobile/.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { describe, test } from 'node:test';
import { createCipher } from '../src/data/cipher.js';
import { createStorage, memoryDriver } from '../src/data/storage.js';
import { createSync } from '../src/data/sync.js';
import { canTransition, initialState, remoteReducer, Status } from '../src/viewmodels/remoteState.js';

const rnd = (n) => new Uint8Array(randomBytes(n));
const key = rnd(32);

describe('encrypted storage', () => {
  test('round-trips and never stores plaintext', async () => {
    const driver = memoryDriver();
    const storage = createStorage(driver, createCipher(key, rnd));
    const orders = [{ code: 'ABCDEFGHJK', customerName: 'Ana López', customerPhone: '50588881234' }];
    await storage.write('orders:pending', orders);
    const raw = driver.rawCache.get('orders:pending').value;
    assert.ok(!raw.includes('Ana') && !raw.includes('88881234'), 'ciphertext only');
    assert.deepEqual((await storage.read('orders:pending')).data, orders);
  });

  test('the same value encrypts differently every time (random nonce)', () => {
    const c = createCipher(key, rnd);
    assert.notEqual(c.encrypt('same'), c.encrypt('same'));
  });

  test('a tampered row or a different key reads as missing, not as garbage', async () => {
    const driver = memoryDriver();
    await createStorage(driver, createCipher(key, rnd)).write('k', { a: 1 });
    const row = driver.rawCache.get('k');
    row.value = row.value.slice(0, -2) + (row.value.endsWith('00') ? '11' : '00');
    assert.equal(await createStorage(driver, createCipher(key, rnd)).read('k'), null);
    const other = memoryDriver();
    await createStorage(other, createCipher(key, rnd)).write('k', { a: 1 });
    assert.equal(await createStorage(other, createCipher(rnd(32), rnd)).read('k'), null);
  });

  test('rejects keys that are not 256-bit', () => {
    assert.throws(() => createCipher(rnd(16), rnd));
  });
});

describe('remote state machine', () => {
  const run = (...events) => events.reduce(remoteReducer, initialState);

  test('happy path: idle → loading → success', () => {
    const s = run({ type: 'FETCH' }, { type: 'RESOLVE', data: [1] });
    assert.equal(s.status, Status.SUCCESS);
    assert.deepEqual(s.data, [1]);
  });

  test('offline keeps the cached copy on screen', () => {
    const s = run({ type: 'FETCH' }, { type: 'CACHE', data: ['saved'], savedAt: 5 }, { type: 'OFFLINE' });
    assert.equal(s.status, Status.OFFLINE);
    assert.deepEqual(s.data, ['saved']);
    assert.equal(s.fromCache, true);
  });

  test('an error after a success keeps the data', () => {
    const s = run({ type: 'FETCH' }, { type: 'RESOLVE', data: [1] }, { type: 'FETCH' }, { type: 'REJECT', error: 'boom' });
    assert.equal(s.status, Status.ERROR);
    assert.deepEqual(s.data, [1]);
  });

  test('a cached copy never overwrites fresher data', () => {
    const s = run({ type: 'FETCH' }, { type: 'RESOLVE', data: ['fresh'] }, { type: 'FETCH' }, { type: 'CACHE', data: ['old'] });
    assert.deepEqual(s.data, ['fresh']);
  });

  test('impossible transitions are ignored', () => {
    assert.equal(canTransition('idle', 'RESOLVE'), false);
    assert.equal(run({ type: 'RESOLVE', data: [1] }), initialState);
    assert.equal(canTransition('success', 'RESOLVE'), false);
  });

  test('optimistic patches apply in every settled state', () => {
    const s = run({ type: 'FETCH' }, { type: 'OFFLINE' }, { type: 'PATCH', update: () => ['patched'] });
    assert.deepEqual(s.data, ['patched']);
  });
});

describe('outbox sync', () => {
  const offlineError = Object.assign(new Error('offline'), { status: 0 });
  const setup = async (kinds) => {
    const storage = createStorage(memoryDriver(), createCipher(key, rnd));
    for (const [i, kind] of kinds.entries()) {
      await storage.enqueue({ id: `a${i}`, kind, payload: { i } });
      await new Promise((r) => setTimeout(r, 2));
    }
    return storage;
  };

  test('garments queued while a flush runs go out in the same flush, and onStart names each one', async () => {
    const storage = await setup(['createItem']);
    const seen = [];
    const started = [];
    let added = false;
    const execute = async (a) => {
      seen.push(a.id);
      if (!added) {
        added = true; // the owner publishes the next piece while the first uploads
        await new Promise((r) => setTimeout(r, 2));
        await storage.enqueue({ id: 'later', kind: 'createItem', payload: {} });
      }
    };
    const r = await createSync({ storage, execute, isNetworkError: () => false, onStart: (a) => started.push(a?.id ?? null) }).flush();
    assert.deepEqual(seen, ['a0', 'later']);
    assert.deepEqual(started, ['a0', 'later', null]);
    assert.equal(r.sent, 2);
    assert.equal(r.left, 0);
  });

  test('replays in order and empties the queue', async () => {
    const storage = await setup(['confirmOrder', 'sell', 'cancelOrder']);
    const seen = [];
    const sync = createSync({ storage, execute: async (a) => seen.push(a.kind), isNetworkError: (e) => e.status === 0 });
    const r = await sync.flush();
    assert.deepEqual(seen, ['confirmOrder', 'sell', 'cancelOrder']);
    assert.equal(r.sent, 3);
    assert.equal(r.left, 0);
  });

  test('stops at the first network error and keeps the rest', async () => {
    const storage = await setup(['confirmOrder', 'sell']);
    const sync = createSync({ storage, execute: async () => Promise.reject(offlineError), isNetworkError: (e) => e.status === 0 });
    const r = await sync.flush();
    assert.equal(r.stoppedBy, 'offline');
    assert.equal(r.left, 2);
    assert.ok(r.error, 'the report says why it stopped, so the app can tell the owner');
  });

  test('a 5xx keeps the action and reports the status and message', async () => {
    const storage = await setup(['createItem']);
    const execute = async () => {
      throw Object.assign(new Error('Ocurrió un error.'), { status: 500 });
    };
    const r = await createSync({ storage, execute, isNetworkError: (e) => e.status === 0 }).flush();
    assert.equal(r.stoppedBy, 'server');
    assert.equal(r.left, 1);
    assert.equal(r.error.status, 500);
  });

  test('a 409 conflict drops that action, reports it, and continues', async () => {
    const storage = await setup(['confirmOrder', 'sell']);
    const execute = async (a) => {
      if (a.kind === 'confirmOrder') throw Object.assign(new Error('Ya fue cancelado'), { status: 409 });
    };
    const r = await createSync({ storage, execute, isNetworkError: (e) => e.status === 0 }).flush();
    assert.equal(r.sent, 1);
    assert.equal(r.rejected.length, 1);
    assert.equal(r.rejected[0].message, 'Ya fue cancelado');
    assert.equal(r.left, 0);
  });

  test('a 500 stops the queue without losing the action', async () => {
    const storage = await setup(['sell']);
    const r = await createSync({ storage, execute: async () => Promise.reject({ status: 503 }), isNetworkError: () => false }).flush();
    assert.equal(r.stoppedBy, 'server');
    assert.equal(r.left, 1);
  });

  test('an expired session (401) keeps the action for after the next login', async () => {
    const storage = await setup(['createItem', 'sell']);
    const execute = async () => {
      throw Object.assign(new Error('Tu sesión venció.'), { status: 401 });
    };
    const r = await createSync({ storage, execute, isNetworkError: (e) => e.status === 0 }).flush();
    assert.equal(r.stoppedBy, 'auth');
    assert.equal(r.rejected.length, 0, 'nothing is thrown away');
    assert.equal(r.left, 2);
  });

  test('two flushes at once run the queue only once', async () => {
    const storage = await setup(['sell']);
    let calls = 0;
    const sync = createSync({ storage, execute: async () => calls++, isNetworkError: () => false });
    await Promise.all([sync.flush(), sync.flush()]);
    assert.equal(calls, 1);
  });
});
