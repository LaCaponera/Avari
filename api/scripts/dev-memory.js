// Runs the API with a temporary in-memory MongoDB and a few DEMO garments.
// Useful to try the website and the app before Atlas is set up.
// Everything is erased when the process stops.
//
//   npm run dev:memory     (password: demo, PORT=4000 by default)
//
// Demo items have no real photo (photo.provider = 'placeholder'); the website
// shows a neutral illustration of the garment type for them.
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

process.env.ADMIN_PASSWORD ||= 'demo';
process.env.JWT_SECRET ||= 'dev-memory-secret';
process.env.BANK_DETAILS ||= 'Banco: (ejemplo)\\nCuenta: 000-000000\\nA nombre de: Avari';

const { createApp } = await import('../src/app.js');
const { config } = await import('../src/config.js');
const { Item } = await import('../src/models/Item.js');
const { Counter } = await import('../src/models/Counter.js');

const mongo = await MongoMemoryServer.create();
await mongoose.connect(mongo.getUri());

const DAY = 24 * 60 * 60 * 1000;
const samples = [
  { garment: 'Camisa', brand: 'Ralph Lauren', size: 'M', color: 'celeste', category: 'elegante', priceCordobas: 650, notes: 'Oxford de algodón, cuello abotonado. Muy buen estado.', daysAgo: 1 },
  { garment: 'Chaqueta', brand: 'Zara', size: 'L', color: 'camel', category: 'elegante', priceCordobas: 1200, notes: 'Lana mezclada, forro completo.', daysAgo: 1 },
  { garment: 'Pantalón', brand: "Levi's", size: '32', color: 'mezclilla oscura', category: 'casual', priceCordobas: 520, notes: '511 slim, sin desgaste visible.', daysAgo: 1 },
  { garment: 'Sudadera', brand: 'Nike', size: 'L', color: 'gris', category: 'deportiva', priceCordobas: 480, daysAgo: 2 },
  { garment: 'Zapatos', brand: 'Clarks', size: '42', color: 'café', category: 'calzado', priceCordobas: 900, notes: 'Desert boot de gamuza.', daysAgo: 2 },
  { garment: 'Camiseta', brand: 'Adidas', size: 'M', color: 'blanca', category: 'deportiva', priceCordobas: 300, daysAgo: 9 },
  { garment: 'Vestido', brand: 'Mango', size: 'S', color: 'negro', category: 'elegante', priceCordobas: 600, daysAgo: 12 },
  { garment: 'Cinturón', brand: 'Tommy Hilfiger', size: '90', color: 'negro', category: 'accesorios', priceCordobas: 250, daysAgo: 14 },
];

const now = Date.now();
for (const [i, s] of samples.entries()) {
  const { daysAgo, ...fields } = s;
  const createdAt = new Date(now - daysAgo * DAY - i * 60000);
  // save({ timestamps: false }) keeps the staggered demo dates.
  await new Item({
    ...fields,
    ref: `${config.store.refPrefix}-${String(i + 1).padStart(3, '0')}`,
    photo: { provider: 'placeholder', key: fields.garment.toLowerCase(), url: 'placeholder' },
    createdAt,
    updatedAt: createdAt,
  }).save({ timestamps: false });
}
await Counter.create({ _id: 'item', seq: samples.length });

createApp().listen(config.port, '0.0.0.0', () => {
  console.log(`Avari (in-memory demo) on http://localhost:${config.port}  ·  owner password: ${process.env.ADMIN_PASSWORD}`);
});
