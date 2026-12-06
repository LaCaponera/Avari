// Architecture rules from mobile/CLAUDE.md, checked on every npm test.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const root = new URL('../src/', import.meta.url).pathname;
function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.js') ? [p] : [];
  });
}
const read = (p) => readFileSync(p, 'utf8');

test('views and components never touch the network (MVVM)', () => {
  for (const file of [...files(join(root, 'app')), ...files(join(root, 'components'))]) {
    const src = read(file);
    assert.doesNotMatch(src, /from ['"][./]*lib\/api['"]/, `${file} imports lib/api`);
    assert.doesNotMatch(src, /\bfetch\(/, `${file} calls fetch`);
    assert.doesNotMatch(src, /expo-sqlite|expo-secure-store/, `${file} reaches storage directly`);
  }
});

test('only lib/api.js calls fetch to the API', () => {
  const callers = files(root).filter((f) => /\bfetch\(/.test(read(f)));
  assert.deepEqual(callers.map((f) => f.slice(root.length)), ['lib/api.js']);
});

// Expo's fetch (SDK 52+) rejects React Native's { uri, name, type } parts with
// "Unsupported FormDataPart implementation": photos must go through photoPart().
test('photos are sent as expo-file-system files, never as { uri } form parts', () => {
  for (const file of files(root)) {
    assert.doesNotMatch(read(file), /\.append\([^)]*\{\s*uri\s*:/, `${file} appends a { uri } part`);
  }
});

test('nothing sensitive goes to AsyncStorage or console logs', () => {
  for (const file of files(root)) {
    const src = read(file);
    assert.doesNotMatch(src, /from ['"]@react-native-async-storage/, `${file} uses AsyncStorage (plain text)`);
    assert.doesNotMatch(src, /console\.(log|info|debug)\(/, `${file} logs`);
  }
});

test('no secrets in the source: only EXPO_PUBLIC_API_URL / WEB_URL are read', () => {
  for (const file of files(root)) {
    const src = read(file);
    const env = [...src.matchAll(/process\.env\.([A-Z_]+)/g)].map((m) => m[1]);
    for (const name of env) assert.match(name, /^EXPO_PUBLIC_(API|WEB)_URL$/, `${file} reads ${name}`);
    assert.doesNotMatch(src, /(api[_-]?key|secret|access[_-]?token)\s*[:=]\s*['"][^'"]{8,}/i, `${file} has a hardcoded credential`);
  }
});

test('every interval and subscription has a cleanup nearby', () => {
  for (const file of files(root)) {
    const src = read(file);
    const timers = (src.match(/setInterval\(/g) || []).length;
    const cleared = (src.match(/clearInterval\(/g) || []).length;
    assert.ok(cleared >= timers, `${file}: ${timers} setInterval vs ${cleared} clearInterval`);
    const subs = (src.match(/AppState\.addEventListener\(/g) || []).length;
    const removed = (src.match(/\.remove\(\)/g) || []).length;
    assert.ok(removed >= subs, `${file}: ${subs} AppState listeners vs ${removed} remove()`);
  }
});
