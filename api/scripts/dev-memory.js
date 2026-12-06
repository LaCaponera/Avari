// Runs the API with an in-memory PostgreSQL (PGlite) and DEMO garments.
// Useful to try the website and the app without a database server.
// Everything is erased when the process stops.
//
//   npm run dev:memory     (owner: demo@avari.local / demo, PORT=4000 by default)
//
// Demo garments use sample photos from web/public/samples and are labeled
// "Muestra" on the website: they are not inventory.
// api/.env is read too (npm script), so photo storage (STORAGE_*) and
// Instagram (IG_*) can be tried with demo data. The demo owner and session
// secret always win, so a production password in .env is never used here.
process.env.ADMIN_EMAIL = 'demo@avari.local';
process.env.ADMIN_PASSWORD = 'demo';
process.env.JWT_SECRET = 'dev-memory-secret';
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
    bale: 'A',
    condition: 'como_nueva',
    // Demo gallery: other sample photos stand in for back / detail shots.
    extras: [
      ['denim-jacket-2', 'espalda'],
      ['dark-jeans', 'detalle'],
    ],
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
    condition: 'muy_buena',
    cost: 220,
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
    cost: 450,
  },
  { garment: 'Suéter', brand: 'J.Crew', size: 'M', color: 'verde', category: 'casual', price: 700, daysAgo: 1, sample: 'green-sweater', bale: 'A' },
  {
    garment: 'Chaqueta',
    brand: 'Wrangler',
    size: 'L',
    color: 'mezclilla',
    category: 'casual',
    price: 880,
    daysAgo: 2,
    sample: 'denim-jacket-2',
    bale: 'B',
    offer: { percent: 20 },
  },
  // Older pieces still for sale.
  { garment: 'Sudadera', brand: 'Nike', size: 'L', color: 'gris', category: 'deportiva', price: 480, daysAgo: 9, sample: 'grey-hoodie', bale: 'A', offer: { price: 399, endsInDays: 5 }, condition: 'buena' },
  {
    garment: 'Cinturón',
    brand: 'Tommy Hilfiger',
    size: '90',
    color: 'negro',
    category: 'accesorios',
    price: 250,
    daysAgo: 14,
    sample: 'black-belt',
    offer: { price: 190 }, // no cost on purpose: shows the "sin costo" warning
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
    bale: 'A',
    channel: 'whatsapp',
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
    cost: 260,
    final: 680, // haggled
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
    bale: 'A',
    channel: 'in_person',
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
    cost: 200,
    final: 560,
  },
  // Older sales, so the finance panel has a few months of history.
  ...[
    [35, 420, 380, 'whatsapp', 'Camiseta', 'Nike', 'white-tee'],
    [48, 650, 650, 'instagram', 'Camisa', 'Ralph Lauren', 'oxford-shirt'],
    [70, 900, 820, 'in_person', 'Chaqueta', "Levi's", 'denim-jacket'],
    [95, 520, 520, 'instagram', 'Polo', 'Lacoste', 'navy-polo'],
    [125, 300, 280, 'whatsapp', 'Camiseta', 'Adidas', 'white-tee'],
    [150, 1100, 1000, 'in_person', 'Botas', 'Clarks', 'chelsea-boots'],
  ].map(([soldDaysAgo, price, final, channel, garment, brand, sample], i) => ({
    photoKey: `${sample}-history-${i}`,
    garment,
    brand,
    size: 'M',
    color: '',
    category: garment === 'Botas' ? 'calzado' : 'casual',
    price,
    final,
    channel,
    cost: Math.round(price * 0.35),
    daysAgo: soldDaysAgo + 6,
    soldDaysAgo,
    sample,
  })),
];

const now = Date.now();
const day = (daysAgo) => new Date(now - daysAgo * DAY).toISOString().slice(0, 10);
const storeId = publicStoreId();

// Two bales and some expenses (finance panel demo).
const bale = async (name, cost, daysAgo, supplier, pieces) =>
  (
    await db().query(
      'INSERT INTO purchases (store_id, name, supplier, cost_cordobas, purchased_on, piece_count) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
      [storeId, name, supplier, cost, day(daysAgo), pieces],
    )
  ).rows[0].id;
const bales = { A: await bale('Paca americana #1', 2400, 20, 'Mercado Oriental', 12), B: await bale('Paca mixta', 900, 10, 'Distribuidora', 6) };
const expense = (kind, amount, daysAgo, purchaseId = null, note = '') =>
  db().query('INSERT INTO expenses (store_id, purchase_id, kind, amount_cordobas, spent_on, note) VALUES ($1, $2, $3, $4, $5, $6)', [
    storeId,
    purchaseId,
    kind,
    amount,
    day(daysAgo),
    note,
  ]);
await expense('transporte', 250, 20, bales.A, 'Bus + taxi con la paca');
await expense('lavado', 300, 18, bales.A);
await expense('transporte', 150, 10, bales.B);
await expense('empaque', 120, 3, null, 'Bolsas y etiquetas');
await expense('publicidad', 300, 2, null, 'Anuncio en Instagram');

for (const s of samples) {
  const createdAt = new Date(now - s.daysAgo * DAY);
  const soldAt = s.soldDaysAgo != null ? new Date(now - s.soldDaysAgo * DAY) : null;
  await db().tx(async (q) => {
    const { rows: ph } = await q(`INSERT INTO photos (provider, key, url) VALUES ('sample', $1, $2) RETURNING id`, [
      s.photoKey || s.sample,
      `/samples/${s.sample}.webp`,
    ]);
    const { rows: seq } = await q(`SELECT nextval('item_ref_seq')::int AS n`);
    await q(
      `INSERT INTO items (store_id, ref, garment, brand, size, color, category_key, price_cordobas, notes, photo_id,
                          status, sale_channel, sold_at, created_at, updated_at,
                          cost_cordobas, purchase_id, sold_price_cordobas, offer_price_cordobas, offer_ends_at, condition)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $14, $15, $16, $17, $18, $19, $20)
       RETURNING id`,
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
        soldAt ? s.channel || 'instagram' : null,
        soldAt,
        createdAt,
        s.cost ?? null,
        s.bale ? bales[s.bale] : null,
        soldAt ? (s.final ?? s.price) : null,
        s.offer ? (s.offer.price ?? Math.round(s.price * (1 - s.offer.percent / 100))) : null,
        s.offer?.endsInDays ? new Date(now + s.offer.endsInDays * DAY) : null,
        s.condition ?? null,
      ],
    ).then(async ({ rows }) => {
      for (const [i, [sample, label]] of (s.extras || []).entries()) {
        const { rows: xp } = await q(`INSERT INTO photos (provider, key, url) VALUES ('sample', $1, $2) RETURNING id`, [
          `${sample}-extra-${rows[0].id}-${i}`,
          `/samples/${sample}.webp`,
        ]);
        await q('INSERT INTO item_photos (item_id, photo_id, position, label) VALUES ($1, $2, $3, $4)', [rows[0].id, xp[0].id, i + 1, label]);
      }
    });
  });
}

createApp().listen(config.port, '0.0.0.0', () => {
  console.log(`Avari (in-memory demo) on http://localhost:${config.port}  ·  owner: ${config.adminEmail} / ${process.env.ADMIN_PASSWORD}`);
});
