import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cordobas, dayLabel, discounted, offerEndDay, parseAmount, percent, periodRange } from '../src/lib/money.js';

test('formats córdobas, with a real minus sign for losses', () => {
  assert.equal(cordobas(1234), 'C$1,234');
  assert.equal(cordobas(-300), '−C$300');
  assert.equal(cordobas(null), '—');
  assert.equal(percent(40.7), '40.7%');
  assert.equal(percent(25), '25%');
});

test('reads amounts the way people type them', () => {
  assert.equal(parseAmount('1,250'), 1250);
  assert.equal(parseAmount('C$ 300'), 300);
  assert.equal(parseAmount('300.6'), 301);
  assert.equal(parseAmount(''), null);
  assert.equal(parseAmount('abc'), null);
});

test('periods are local calendar ranges', () => {
  const now = new Date(2026, 11, 5, 10, 0); // 5 Dec 2026, local
  assert.deepEqual(periodRange('month', now), { from: '2026-12-01', to: '2026-12-05' });
  assert.deepEqual(periodRange('last', now), { from: '2026-11-01', to: '2026-11-30' });
  assert.deepEqual(periodRange('3m', now), { from: '2026-10-01', to: '2026-12-05' });
  assert.deepEqual(periodRange('year', now), { from: '2026-01-01', to: '2026-12-05' });
  assert.deepEqual(periodRange('12m', now), { from: '2026-01-01', to: '2026-12-05' });
  assert.deepEqual(periodRange('last', new Date(2026, 0, 15)), { from: '2025-12-01', to: '2025-12-31' });
  assert.deepEqual(periodRange('last', new Date(2024, 2, 3)), { from: '2024-02-01', to: '2024-02-29' }); // leap year
});

test('offer helpers match the server', () => {
  assert.equal(discounted(880, 20), 704);
  assert.equal(offerEndDay(7, new Date(2026, 11, 5)), '2026-12-11');
  assert.equal(offerEndDay(null), null);
  assert.equal(dayLabel('2026-12-05'), '5 dic');
});

test('an offer ending 23:59 in Nicaragua is shown on that day, not the next UTC day', async () => {
  const { localDayOf } = await import('../src/lib/money.js');
  process.env.TZ = 'America/Managua';
  assert.equal(localDayOf('2026-12-12T05:59:59.000Z'), '2026-12-11');
});
