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
  const callers = files(root).filter((f) => /\bfetch\(/.test(read(f))).map((f) => f.slice(root.length));
  // The web build also uses fetch() to read photos the browser holds
  // (blob:/data: URLs) or to hand a photo to the share sheet: never the API.
  for (const f of callers.filter((c) => c !== 'lib/api.js')) {
    assert.match(f, /\.web\.js$/, `${f} calls fetch`);
    assert.doesNotMatch(read(root + f), /API_URL|\/api\//, `${f} calls the API outside lib/api.js`);
  }
  assert.ok(callers.includes('lib/api.js'));
});

// The web build (/app in Safari) swaps platform modules by file name:
// x.web.js replaces x.js. The web one must export every name of the phone one
// (it may add web-only helpers), or a screen
// would work on the phone and break in the browser (or the other way round).
test('every .web.js module has a phone twin and exports all of its names', () => {
  const exportsOf = (src) =>
    [...src.matchAll(/export (?:async )?(?:function|const|let) (\w+)|export \{([^}]+)\}/g)]
      .flatMap((m) => (m[1] ? [m[1]] : m[2].split(',').map((n) => n.trim().split(/\s+as\s+/).pop())))
      .filter(Boolean)
      .sort();
  const webFiles = files(root).filter((f) => f.endsWith('.web.js'));
  assert.ok(webFiles.length >= 6, 'web modules found');
  for (const web of webFiles) {
    const twin = web.replace(/\.web\.js$/, '.js');
    if (web.endsWith('/idb.web.js')) continue; // web-only helper, imported by other .web.js files
    assert.ok(files(root).includes(twin), `${web.slice(root.length)} has no phone version`);
    const webNames = exportsOf(read(web));
    for (const name of exportsOf(read(twin))) assert.ok(webNames.includes(name), `${web.slice(root.length)} is missing ${name}`);
  }
});

// react-native-web's Alert.alert does nothing: confirmations would silently
// fail in Safari. Screens import Alert from lib/alert (native or web dialog).
test('Alert always comes from lib/alert, never straight from react-native', () => {
  for (const file of files(root)) {
    const m = read(file).match(/import \{([^}]*)\} from 'react-native';/);
    if (m && file.slice(root.length) !== 'lib/alert.js') assert.doesNotMatch(m[1], /\bAlert\b/, `${file} imports Alert from react-native`);
  }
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

test('no secrets in the source: only EXPO_PUBLIC_API_URL / WEB_URL / WEB_API_URL are read', () => {
  for (const file of files(root)) {
    const src = read(file);
    const env = [...src.matchAll(/process\.env\.([A-Z_]+)/g)].map((m) => m[1]);
    for (const name of env) assert.match(name, /^EXPO_PUBLIC_(API|WEB|WEB_API)_URL$/, `${file} reads ${name}`);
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
