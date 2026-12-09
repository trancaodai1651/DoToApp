import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { database, transaction, type Database } from './db.js';

export async function migrate(pool: Database) {
  const directory = new URL('../../../apps/api/migrations/', import.meta.url);
  // Resolve from checkout root in both compiled and source entry points.
  const source = import.meta.url.includes('/dist/') ? directory : new URL('./migrations/', import.meta.url);
  const names = (await readdir(source)).filter(name => /^\d+_.+\.sql$/.test(name)).sort();
  if (!names.length) throw new Error('Không tìm thấy migration.');
  await transaction(pool, async client => {
    await client.query('SELECT pg_advisory_xact_lock(64921, 1)');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY, digest text NOT NULL)');
    for (const name of names) {
      const sql = await readFile(new URL(name, source), 'utf8');
      const digest = createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex');
      const { rows } = await client.query('SELECT digest FROM schema_migrations WHERE name=$1', [name]);
      if (rows.length) {
        if (rows[0].digest !== digest) throw new Error('Migration đã chạy bị sửa: ' + name);
        continue;
      }
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations VALUES ($1,$2)', [name, digest]);
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = database();
  try {
    await migrate(pool);
    console.log('Migration hoàn tất.');
  } finally {
    await pool.end();
  }
}
