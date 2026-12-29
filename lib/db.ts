import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export type Row = Record<string, unknown>;
export type Db = { query: (sql: string, params?: unknown[]) => Promise<Row[]> };

/** Postgres when DATABASE_URL is set. In development without one, a local database kept in .data/. */
async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = (await import('pg')).default;
    const pool = new Pool({ connectionString: url, max: 5 });
    pool.on('error', (e) => console.error('Idle database connection failed', e.message));
    return { query: async (sql, params) => (await pool.query(sql, params)).rows };
  }
  if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL is not set');
  await mkdir('.data', { recursive: true });
  return local(path.resolve('.data/pg'));
}

/** An embedded database. No folder means in memory, for tests. */
export async function local(folder?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const pg = new PGlite(folder);
  await pg.exec(await readFile(path.resolve('db/schema.sql'), 'utf8'));
  return { query: async (sql, params) => (await pg.query<Row>(sql, params)).rows };
}

// Kept on globalThis so that a dev reload does not open a second connection.
const store = globalThis as { rarermeDb?: Promise<Db> };
export function db(): Promise<Db> {
  store.rarermeDb ??= connect().catch((e) => {
    store.rarermeDb = undefined;
    throw e;
  });
  return store.rarermeDb;
}
