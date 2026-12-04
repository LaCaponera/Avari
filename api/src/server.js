import mongoose from 'mongoose';
import { config, instagramConfigured } from './config.js';
import { createApp } from './app.js';
import { activeDriver } from './services/photos.js';

if (!config.mongoUri) {
  console.error('Missing MONGODB_URI. Copy api/.env.example to api/.env and fill it in.');
  process.exit(1);
}

await mongoose.connect(config.mongoUri);
console.log('Connected to MongoDB');

const app = createApp();
app.listen(config.port, '0.0.0.0', () => {
  console.log(`Avari API listening on http://localhost:${config.port}`);
  console.log(`Photo storage: ${activeDriver()} | Instagram API: ${instagramConfigured() ? 'on' : 'off'}`);
  if (!config.adminPassword || !config.jwtSecret) {
    console.warn('ADMIN_PASSWORD or JWT_SECRET missing: the mobile app cannot log in.');
  }
});
