// Checks the Instagram connection without publishing anything.
//
//   npm run instagram:check --prefix api
//
// Reads IG_ACCESS_TOKEN (and IG_USER_ID, IG_GRAPH_HOST, IG_API_VERSION) from
// api/.env, asks Meta which Instagram account the token reaches, and says
// what to put in IG_USER_ID. Never prints the token.
import { config } from '../src/config.js';

const { accessToken, userId, graphHost, apiVersion } = config.instagram;
const ok = (s) => console.log(`  ✓ ${s}`);
const bad = (s) => console.log(`  ✗ ${s}`);
const hide = (s) => String(s).split(accessToken || '\u0000').join('<token>');

async function graph(pathname, params) {
  const url = new URL(`${graphHost}/${apiVersion}/${pathname}`);
  for (const [k, v] of Object.entries({ ...params, access_token: accessToken })) url.searchParams.set(k, v);
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(hide(data.error?.message || `HTTP ${res.status}`));
  return data;
}

console.log(`\nInstagram · ${graphHost} · ${apiVersion}\n`);
if (!accessToken) {
  bad('Falta IG_ACCESS_TOKEN en api/.env (el token que genera Meta en "Generate token").');
  process.exit(1);
}
ok(`Token presente (${accessToken.length} caracteres; no se muestra)`);

let accounts = [];
try {
  if (graphHost.includes('graph.instagram.com')) {
    const me = await graph('me', { fields: 'user_id,username' });
    accounts = [{ id: me.user_id || me.id, username: me.username }];
  } else {
    const { data = [] } = await graph('me/assigned_instagram_accounts', { fields: 'id,username' });
    accounts = data;
  }
} catch (e) {
  bad(`Meta rechazó el token: ${e.message}`);
  console.log('    Revisá que IG_GRAPH_HOST coincida con tu app (graph.facebook.com para apps nuevas) y que el token esté completo.');
  process.exit(1);
}

if (!accounts.length) {
  bad('El token funciona, pero no tiene ninguna cuenta de Instagram asignada.');
  process.exit(1);
}
for (const a of accounts) ok(`Cuenta: @${a.username ?? '?'}  →  IG_USER_ID=${a.id}`);

if (!userId) {
  bad('Falta IG_USER_ID en api/.env: copiá el número de arriba.');
} else if (accounts.some((a) => String(a.id) === String(userId))) {
  ok('IG_USER_ID coincide con la cuenta del token');
} else {
  bad(`IG_USER_ID (${userId}) no es la cuenta del token. Usá el número de arriba.`);
}

if (config.storage.bucket) ok(`Fotos en el bucket "${config.storage.bucket}": Meta puede descargarlas`);
else bad('Sin STORAGE_BUCKET: las fotos quedan en tu PC y Meta no puede descargarlas. Agregá los STORAGE_* a api/.env.');

console.log('\nEsto no publicó nada.\n');
