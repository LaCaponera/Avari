// Test setup: a fresh in-memory PostgreSQL (PGlite) per test file, migrated
// with the same SQL files as production.
//
// TEST_DATABASE_URL=postgresql://... runs the same suite against a real
// PostgreSQL server through the production driver (`pg`). The schema "public"
// of that database is DROPPED before each test file: use a throwaway database.
import request from 'supertest';

process.env.ADMIN_EMAIL = 'owner@avari.test';
process.env.ADMIN_PASSWORD = 'test-password';
process.env.JWT_SECRET = 'test-secret';
process.env.WHATSAPP_NUMBER = '505 8888 0000';
process.env.STORAGE_BUCKET ??= ''; // local disk unless a test file sets a bucket

export const { connectMemory, connectPostgres, db } = await import('../src/db/index.js');
export const { boot } = await import('../src/boot.js');
export const { createApp } = await import('../src/app.js');
export const { config } = await import('../src/config.js');

// A real (small) JPEG: the API decodes every upload and refuses fake images.
const { default: sharp } = await import('sharp');
export const JPEG = await sharp({ create: { width: 400, height: 520, channels: 3, background: '#3b5b8c' } }).jpeg().toBuffer();

export async function setup() {
  if (process.env.TEST_DATABASE_URL) {
    await connectPostgres(process.env.TEST_DATABASE_URL);
    await db().exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  } else {
    await connectMemory();
  }
  await boot({ log: () => {} });
  const app = createApp();
  const res = await request(app).post('/api/auth/login').send({ email: 'owner@avari.test', password: 'test-password', client: 'mobile' });
  return { app, token: res.body.token };
}

export async function resetData() {
  await db().exec(`
    TRUNCATE orders, customers, instagram_posts, items, photos, expenses, purchases RESTART IDENTITY CASCADE;
    ALTER SEQUENCE item_ref_seq RESTART WITH 1;
  `);
}

export function helpers(app, token) {
  const admin = (method, url, t = token) => request(app)[method](url).set('Authorization', `Bearer ${t}`);
  function createItem(fields = {}, extra = {}, t = token) {
    const req = admin('post', '/api/admin/items', t);
    const data = { garment: 'Camisa', brand: 'Adidas', size: 'M', color: 'azul', category: 'deportiva', priceCordobas: '350', ...fields };
    Object.entries({ ...data, ...extra }).forEach(([k, v]) => req.field(k, v));
    return req.attach('photo', JPEG, { filename: 'camisa.jpg', contentType: 'image/jpeg' });
  }
  function reserve(ref, overrides = {}) {
    return request(app)
      .post('/api/orders')
      .send({ itemRef: ref, customerName: 'Ana', customerPhone: '8888 1234', paymentMethod: 'transfer', ...overrides });
  }
  return { JPEG, admin, createItem, reserve };
}
