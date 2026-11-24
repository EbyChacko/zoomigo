import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import pg from 'pg';
import { databaseConnection } from '../lib/database-connection.mjs';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required.');

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const schema = await readFile(
  path.join(projectRoot, 'db', 'postgres-schema.sql'),
  'utf8',
);
const client = new pg.Client(databaseConnection(databaseUrl));

await client.connect();
try {
  await client.query('BEGIN');
  await client.query(schema);
  await client.query('COMMIT');
  console.log('Zoomigo PostgreSQL schema is ready.');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
