// Shared startup: migrations, reference data, first owner, reservation expiry.
// Used by the real server and by the in-memory demo.
import { config } from './config.js';
import { migrate } from './db/migrate.js';
import { loadReferenceData, publicStoreId } from './repos/reference.js';
import { ensureOwner } from './repos/users.js';
import { releaseExpired } from './services/inventory.js';

export async function boot({ log = console.log } = {}) {
  const applied = await migrate({ log });
  if (!applied.length) log('Database schema is up to date');
  await loadReferenceData();
  const owner = await ensureOwner({ storeId: publicStoreId(), email: config.adminEmail, password: config.adminPassword });
  if (!owner) log('ADMIN_EMAIL / ADMIN_PASSWORD not set: no owner account was created.');

  // Reservations older than 24 hours go back to the catalog, every 5 minutes.
  const timer = setInterval(() => releaseExpired().catch((e) => console.error('releaseExpired', e)), 5 * 60 * 1000);
  timer.unref();
}
