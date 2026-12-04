// Runs the API with an in-memory PostgreSQL (PGlite) and DEMO garments.
// Useful to try the website and the app without a database server.
// Everything is erased when the process stops.
//
//   npm run dev:memory     (owner: demo@avari.local / demo, PORT=4000 by default)
//
// Demo garments use sample photos from web/public/samples and are labeled
// "Muestra" on the website: they are not inventory.
process.env.ADMIN_EMAIL ||= 'demo@avari.local';
process.env.ADMIN_PASSWORD ||= 'demo';
process.env.JWT_SECRET ||= 'dev-memory-secret';
process.env.BANK_DETAILS ||= 'Banco: (ejemplo)\\nCuenta: 000-000000\\nA nombre de: Avari';

const { connectMemory, db } = await import('../src/db/index.js');
const { boot } = await import('../src/boot.js');
const { createApp } = await import('../src/app.js');
const { config } = await import('../src/config.js');
const { publicStoreId } = await import('../src/repos/reference.js');

await connectMemory();
await boot({ log: () => {} });

const DAY = 24 * 60 * 60 * 1000;
const samples = [
  // The latest drop.
  {
    garment: 'Chaqueta',
    brand: "Levi's",
    size: 'M',
    color: 'mezclilla',
    category: 'casual',
    price: 950,
    notes: 'Trucker de mezclilla, sin desgaste visible.',
    daysAgo: 1,
    sample: 'denim-jacket',
  },
  {
    garment: 'Camisa',
    brand: 'Ralph Lauren',
    size: 'L',
    color: 'celeste',
    category: 'elegante',
    price: 650,
    notes: 'Oxford de algodón, cuello abotonado. Muy buen estado.',
    daysAgo: 1,
    sample: 'oxford-shirt',
  },
  {
    garment: 'Botas',
    brand: 'Clarks',
    size: '42',
    color: 'café',
    category: 'calzado',
    price: 1200,
    notes: 'Chelsea de cuero.',
    daysAgo: 1,
    sample: 'chelsea-boots',
  },
  { garment: 'Suéter', brand: 'J.Crew', size: 'M', color: 'verde', category: 'casual', price: 700, daysAgo: 1, sample: 'green-sweater' },
  {
    garment: 'Chaqueta',
    brand: 'Wrangler',
    size: 'L',
    color: 'mezclilla',
    category: 'casual',
    price: 880,
    daysAgo: 2,
    sample: 'denim-jacket-2',
  },
  // Older pieces still for sale.
  { garment: 'Sudadera', brand: 'Nike', size: 'L', color: 'gris', category: 'deportiva', price: 480, daysAgo: 9, sample: 'grey-hoodie' },
  {
    garment: 'Cinturón',
    brand: 'Tommy Hilfiger',
    size: '90',
    color: 'negro',
    category: 'accesorios',
    price: 250,
    daysAgo: 14,
    sample: 'black-belt',
  },
  // Recently sold.
  {
    garment: 'Camiseta',
    brand: 'Adidas',
    size: 'M',
    color: 'blanca',
    category: 'deportiva',
    price: 300,
    daysAgo: 6,
    soldDaysAgo: 1,
    sample: 'white-tee',
  },
  {
    garment: 'Polo',
    brand: 'Lacoste',
    size: 'M',
    color: 'azul marino',
    category: 'casual',
    price: 750,
    daysAgo: 5,
    soldDaysAgo: 2,
    sample: 'navy-polo',
  },
  {
    garment: 'Pantalón',
    brand: "Levi's",
    size: '32',
    color: 'mezclilla oscura',
    category: 'casual',
    price: 520,
    daysAgo: 8,
    soldDaysAgo: 3,
    sample: 'dark-jeans',
  },
  {
    garment: 'Camisa',
    brand: 'Tommy Hilfiger',
    size: 'M',
    color: 'celeste',
    category: 'elegante',
    price: 600,
    daysAgo: 7,
    soldDaysAgo: 4,
    sample: 'oxford-shirt-2',
  },
];

const now = Date.now();
const storeId = publicStoreId();
for (const s of samples) {
  const createdAt = new Date(now - s.daysAgo * DAY);
  const soldAt = s.soldDaysAgo != null ? new Date(now - s.soldDaysAgo * DAY) : null;
  await db().tx(async (q) => {
    const { rows: ph } = await q(`INSERT INTO photos (provider, key, url) VALUES ('sample', $1, $2) RETURNING id`, [
      s.sample,
      `/samples/${s.sample}.webp`,
    ]);
    const { rows: seq } = await q(`SELECT nextval('item_ref_seq')::int AS n`);
    await q(
      `INSERT INTO items (store_id, ref, garment, brand, size, color, category_key, price_cordobas, notes, photo_id,
                          status, sale_channel, sold_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $14)`,
      [
        storeId,
        `${config.store.refPrefix}-${String(seq[0].n).padStart(3, '0')}`,
        s.garment,
        s.brand,
        s.size,
        s.color,
        s.category,
        s.price,
        s.notes || '',
        ph[0].id,
        soldAt ? 'sold' : 'available',
        soldAt ? 'instagram' : null,
        soldAt,
        createdAt,
      ],
    );
  });
}

createApp().listen(config.port, '0.0.0.0', () => {
  console.log(`Avari (in-memory demo) on http://localhost:${config.port}  ·  owner: ${config.adminEmail} / ${process.env.ADMIN_PASSWORD}`);
});
