import { readFile } from 'node:fs/promises';
import pg from 'pg';

if (!process.env.DATABASE_URL) {
  // On the host, the first build can run before the database is connected.
  if (process.argv.includes('--if-set')) {
    console.warn('DATABASE_URL is not set, so no database was prepared.');
    process.exit(0);
  }
  console.error('Set DATABASE_URL first. Local development does not need this step.');
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  console.log('Database is up to date.');
} finally {
  await client.end();
}
