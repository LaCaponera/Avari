// Database access. One tiny interface over two drivers:
//   * `pg` (node-postgres) against a real PostgreSQL server (production: Neon)
//   * PGlite: PostgreSQL compiled to WebAssembly, in memory (tests and the
//     offline demo). Same SQL, same constraints, no server to install.
//
//   db.query(sql, params)  -> { rows }       one parameterized statement
//   db.tx(async (q) => ...)                  BEGIN ... COMMIT, ROLLBACK on error
//
// Rule: SQL text is always a constant and every value travels as a parameter
// ($1, $2...). Never build SQL by concatenating input.

let current = null;

export function db() {
  if (!current) throw new Error('Database not connected');
  return current;
}

export function setDb(instance) {
  current = instance;
  return instance;
}

export async function connectPostgres(connectionString) {
  const { default: pg } = await import('pg');
  // Return timestamptz as Date and bigint counts as numbers.
  pg.types.setTypeParser(20, (v) => Number(v));
  const ssl = /sslmode=require|neon\.tech/.test(connectionString) ? { rejectUnauthorized: true } : undefined;
  const pool = new pg.Pool({ connectionString, ssl, max: 5, idleTimeoutMillis: 30000 });
  // Fail fast if the URL is wrong.
  await pool.query('SELECT 1');
  return setDb({
    kind: 'postgres',
    query: (text, params = []) => pool.query(text, params),
    exec: (text) => pool.query(text),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn((text, params = []) => client.query(text, params));
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  });
}

export async function connectMemory() {
  const { PGlite } = await import('@electric-sql/pglite');
  const pglite = await PGlite.create();
  // PGlite runs one statement at a time; transactions are queued, so the
  // behavior under concurrency matches PostgreSQL's row locking.
  const toInt = (rows) => rows;
  return setDb({
    kind: 'pglite',
    query: async (text, params = []) => ({ rows: toInt((await pglite.query(text, params)).rows) }),
    exec: (text) => pglite.exec(text),
    tx: (fn) => pglite.transaction((t) => fn(async (text, params = []) => ({ rows: (await t.query(text, params)).rows }))),
    close: () => pglite.close(),
  });
}

// Postgres error codes the API translates into friendly answers.
export const PG = {
  UNIQUE: '23505',
  FOREIGN_KEY: '23503',
  CHECK: '23514',
};
