// Aggregated website counters (see migration 007). Each event adds 1 to a
// daily row; nothing about the visitor is stored.
import { db } from '../db/index.js';

export async function count(storeId, day, kind, ref = '') {
  await db().query(
    `INSERT INTO site_stats (store_id, day, kind, ref, hits) VALUES ($1, $2, $3, $4, 1)
     ON CONFLICT (store_id, day, kind, ref) DO UPDATE SET hits = site_stats.hits + 1`,
    [storeId, day, kind, ref],
  );
}

export async function totals(storeId, { from, to }) {
  const { rows } = await db().query(
    `SELECT kind, sum(hits)::int AS n FROM site_stats WHERE store_id = $1 AND day BETWEEN $2 AND $3 GROUP BY kind`,
    [storeId, from, to],
  );
  return Object.fromEntries(rows.map((r) => [r.kind, r.n]));
}

export async function byDay(storeId, { from, to }) {
  const { rows } = await db().query(
    `SELECT to_char(day, 'YYYY-MM-DD') AS day, kind, sum(hits)::int AS n
       FROM site_stats WHERE store_id = $1 AND day BETWEEN $2 AND $3 AND kind IN ('visit', 'whatsapp')
      GROUP BY day, kind ORDER BY day`,
    [storeId, from, to],
  );
  return rows;
}

// Most viewed garments in the period, with their current title and status.
export async function topItems(storeId, { from, to }, limit = 5) {
  const { rows } = await db().query(
    `SELECT s.ref, sum(s.hits) FILTER (WHERE s.kind = 'view')::int AS views,
            coalesce(sum(s.hits) FILTER (WHERE s.kind = 'whatsapp'), 0)::int AS whatsapp,
            i.garment, i.brand, i.status
       FROM site_stats s
       JOIN items i ON i.store_id = s.store_id AND i.ref = s.ref AND i.archived_at IS NULL
      WHERE s.store_id = $1 AND s.day BETWEEN $2 AND $3 AND s.ref <> ''
      GROUP BY s.ref, i.garment, i.brand, i.status
     HAVING sum(s.hits) FILTER (WHERE s.kind = 'view') > 0
      ORDER BY views DESC, s.ref LIMIT $4`,
    [storeId, from, to, limit],
  );
  return rows;
}
