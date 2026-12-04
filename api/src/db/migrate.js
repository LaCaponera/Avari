// Atomic migrations: each file in db/migrations runs inside its own
// transaction together with the row that records it. A failing migration
// leaves the database exactly as it was. Files run once, in name order.
//
//   npm run migrate        (uses DATABASE_URL)

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = path.resolve(here, '../../db/migrations');

export async function migrate({ log = () => {} } = {}) {
  await db().query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version varchar(100) PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const { rows } = await db().query('SELECT version FROM schema_migrations');
  const done = new Set(rows.map((r) => r.version));
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
  const applied = [];
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
    await db().tx(async (q) => {
      // Migration files are trusted, versioned source (no user input): they
      // may hold several statements, so they run through the simple protocol.
      for (const statement of splitStatements(sql)) await q(statement);
      await q('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
    });
    applied.push(file);
    log(`migrated ${file}`);
  }
  return applied;
}

// Splits a migration file into statements on semicolons at the end of a line,
// ignoring comment-only chunks.
function splitStatements(sql) {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);
}

// CLI: node src/db/migrate.js
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { connectPostgres } = await import('./index.js');
  if (!process.env.DATABASE_URL) {
    console.error('Missing DATABASE_URL');
    process.exit(1);
  }
  await connectPostgres(process.env.DATABASE_URL);
  const applied = await migrate({ log: console.log });
  console.log(applied.length ? `Applied ${applied.length} migration(s).` : 'Database is up to date.');
  await db().close();
}
