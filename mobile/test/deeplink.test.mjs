import assert from 'node:assert/strict';
import { test } from 'node:test';
import { redirectSystemPath } from '../src/app/+native-intent.js';
import { isValidItemId } from '../src/viewmodels/itemId.js';

test('known screens pass, with their parameters checked', () => {
  for (const [input, out] of [
    ['avari://item/12', '/item/12'],
    ['/item/12', '/item/12'],
    ['avari://orders', '/orders'],
    ['/new', '/new'],
    ['avari://', '/'],
    ['avari://inventory', '/inventory'],
    ['avari://finance', '/finance'],
    ['avari://purchase/7', '/purchase/7'],
    ['avari://expense/new?amount=99999', '/expense/new'],
  ])
    assert.equal(redirectSystemPath({ path: input, initial: true }), out, input);
});

test('anything else opens the Hoy screen', () => {
  for (const bad of [
    'avari://item/0',
    'avari://item/abc',
    'avari://item/12%2F..%2F..%2Fadmin',
    '/item/1;DROP',
    'avari://admin/delete-all',
    'avari://purchase/7/delete',
    'avari://purchase/abc',
    'avari://inventory/1',
    'https://evil.example/item/12',
    'avari://item/99999999999999999',
    'javascript:alert(1)',
    '%E0%A4%A',
  ])
    assert.equal(redirectSystemPath({ path: bad, initial: false }), '/', bad);
});

test('query strings never reach a screen', () => {
  assert.equal(redirectSystemPath({ path: 'avari://item/12?token=abc&admin=1' }), '/item/12');
});

test('item ids are validated again in the ViewModel', () => {
  assert.equal(isValidItemId('12'), true);
  for (const bad of ['0', '-1', '1e3', '12abc', '', undefined, ['12'], '1234567890123']) assert.equal(isValidItemId(bad), false, String(bad));
});
