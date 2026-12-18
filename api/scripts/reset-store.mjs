// Empties the store before real use: deletes every garment (and its photos),
// reservation, customer, bale and expense. Keeps the store, the owner account
// and its password, and the categories. Cannot be undone.
//
//   npm run reset:store              shows what would be deleted (changes nothing)
//   npm run reset:store -- --yes     deletes it
//
// It uses DATABASE_URL (and STORAGE_* for the photo files) from api/.env:
// the same values as in Render. It never prints them.
import { config } from '../src/config.js';
import { connectPostgres, db } from '../src/db/index.js';
import { loadReferenceData, publicStoreId } from '../src/repos/reference.js';
import { activeDriver } from '../src/services/photos.js';
import { countStore, resetStore } from '../src/services/resetStore.js';

if (!config.databaseUrl) {
  console.error('Falta DATABASE_URL en api/.env (la misma que en Render).');
  process.exit(1);
}

await connectPostgres(config.databaseUrl);
await loadReferenceData();
const storeId = publicStoreId();
const host = new URL(config.databaseUrl).hostname;
const counts = await countStore(storeId);

console.log(`Base de datos: ${host}`);
console.log(`Tienda: ${config.storeSlug}`);
console.log(`Prendas: ${counts.items} · Apartados: ${counts.orders} · Clientes: ${counts.customers} · Pacas: ${counts.purchases} · Gastos: ${counts.expenses}`);
console.log(`Fotos en: ${activeDriver() === 's3' ? 'el bucket (se borran también)' : 'disco local (STORAGE_* no está en api/.env: los archivos del bucket quedan, sin prendas)'}`);

if (!process.argv.includes('--yes')) {
  console.log('\nNo se borró nada. Para borrarlo todo: npm run reset:store -- --yes');
  await db().close?.();
  process.exit(0);
}

const result = await resetStore(storeId);
console.log(`\nListo: se borraron ${result.deleted.items} prendas, ${result.deleted.orders} apartados, ${result.deleted.purchases} pacas y ${result.deleted.expenses} gastos.`);
if (result.filesFailed) console.log(`${result.filesFailed} fotos no se pudieron borrar del bucket (solo ocupan espacio).`);
console.log('La cuenta del dueño y su contraseña no cambiaron. La próxima prenda será AV-001.');
await db().close?.();
process.exit(0);
