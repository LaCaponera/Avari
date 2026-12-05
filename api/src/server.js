import { config, instagramConfigured } from './config.js';
import { createApp } from './app.js';
import { boot } from './boot.js';
import { connectPostgres } from './db/index.js';
import { activeDriver } from './services/photos.js';

if (!config.databaseUrl) {
  console.error('Missing DATABASE_URL. Copy api/.env.example to api/.env and fill it in (or run npm run dev:memory).');
  process.exit(1);
}
if (config.isProduction && config.jwtSecret.length < 32) {
  // A short or missing secret would let anyone forge an owner token.
  console.error('JWT_SECRET must be at least 32 characters in production.');
  process.exit(1);
}
if (!config.jwtSecret) console.warn('JWT_SECRET missing: nobody can log in.');

await connectPostgres(config.databaseUrl);
console.log('Connected to PostgreSQL');
await boot();

createApp().listen(config.port, '0.0.0.0', () => {
  console.log(`Avari API listening on http://localhost:${config.port}`);
  console.log(`Photo storage: ${activeDriver()} | Instagram API: ${instagramConfigured() ? 'on' : 'off'}`);
  if (config.isProduction && activeDriver() === 'local') {
    // The host erases local files on every deploy: photos would disappear.
    console.error('WARNING: STORAGE_BUCKET is not set. Photos are saved on this server\'s disk and will be lost on the next deploy.');
  }
});
