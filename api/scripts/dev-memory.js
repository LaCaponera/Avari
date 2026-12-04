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
  // The latest drop: sample photos (web/public/samples), still labeled "Muestra".
  { garment: 'Chaqueta', brand: "Levi's", size: 'M', color: 'mezclilla', category: 'casual', priceCordobas: 950, notes: 'Trucker de mezclilla, sin desgaste visible.', daysAgo: 1, sample: 'denim-jacket' },
  { garment: 'Camisa', brand: 'Ralph Lauren', size: 'L', color: 'celeste', category: 'elegante', priceCordobas: 650, notes: 'Oxford de algodón, cuello abotonado. Muy buen estado.', daysAgo: 1, sample: 'oxford-shirt' },
  { garment: 'Botas', brand: 'Clarks', size: '42', color: 'café', category: 'calzado', priceCordobas: 1200, notes: 'Chelsea de cuero.', daysAgo: 1, sample: 'chelsea-boots' },
  { garment: 'Suéter', brand: 'J.Crew', size: 'M', color: 'verde', category: 'casual', priceCordobas: 700, daysAgo: 1, sample: 'green-sweater' },
  { garment: 'Chaqueta', brand: 'Wrangler', size: 'L', color: 'mezclilla', category: 'casual', priceCordobas: 880, daysAgo: 2, sample: 'denim-jacket-2' },
  // Older pieces still for sale.
  { garment: 'Sudadera', brand: 'Nike', size: 'L', color: 'gris', category: 'deportiva', priceCordobas: 480, daysAgo: 9, sample: 'grey-hoodie' },
  { garment: 'Cinturón', brand: 'Tommy Hilfiger', size: '90', color: 'negro', category: 'accesorios', priceCordobas: 250, daysAgo: 14, sample: 'black-belt' },
  // Recently sold: the home page shows them greyed out.
  { garment: 'Camiseta', brand: 'Adidas', size: 'M', color: 'blanca', category: 'deportiva', priceCordobas: 300, daysAgo: 6, soldDaysAgo: 1, sample: 'white-tee' },
  { garment: 'Polo', brand: 'Lacoste', size: 'M', color: 'azul marino', category: 'casual', priceCordobas: 750, daysAgo: 5, soldDaysAgo: 2, sample: 'navy-polo' },
  { garment: 'Pantalón', brand: "Levi's", size: '32', color: 'mezclilla oscura', category: 'casual', priceCordobas: 520, daysAgo: 8, soldDaysAgo: 3, sample: 'dark-jeans' },
  { garment: 'Camisa', brand: 'Tommy Hilfiger', size: 'M', color: 'celeste', category: 'elegante', priceCordobas: 600, daysAgo: 7, soldDaysAgo: 4, sample: 'oxford-shirt-2' },
];

const now = Date.now();
for (const [i, s] of samples.entries()) {
  const { daysAgo, sample, soldDaysAgo, ...fields } = s;
  const createdAt = new Date(now - daysAgo * DAY - i * 60000);
  // save({ timestamps: false }) keeps the staggered demo dates.
  await new Item({
    ...fields,
    ref: `${config.store.refPrefix}-${String(i + 1).padStart(3, '0')}`,
    photo: sample
      ? { provider: 'sample', key: sample, url: `/samples/${sample}.webp` }
      : { provider: 'placeholder', key: fields.garment.toLowerCase(), url: 'placeholder' },
    ...(soldDaysAgo != null && { status: 'sold', saleChannel: 'instagram', soldAt: new Date(now - soldDaysAgo * DAY) }),
    createdAt,
    updatedAt: createdAt,
  }).save({ timestamps: false });
}
await Counter.create({ _id: 'item', seq: samples.length });

createApp().listen(config.port, '0.0.0.0', () => {
  console.log(`Avari (in-memory demo) on http://localhost:${config.port}  ·  owner password: ${process.env.ADMIN_PASSWORD}`);
});
