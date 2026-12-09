import pg from 'pg';
import type { PoolClient } from 'pg';

const { Pool } = pg;

export function database() {
  if (!process.env.DATABASE_URL) throw new Error('Cần cấu hình DATABASE_URL.');
  return new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 12, connectionTimeoutMillis: 4000, statement_timeout: 20_000, lock_timeout: 5000,
  }).on('error', () => console.error('Mất kết nối PostgreSQL trong pool.'));
}

export type Database = ReturnType<typeof database>;

export async function transaction<T>(pool: Database, action: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const value = await action(client);
    await client.query('COMMIT');
    return value;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export function audit(client: Pick<PoolClient,'query'>, actor: string, action: string, subject: string, details = {}) {
  return client.query('INSERT INTO audit(actor,action,subject,details) VALUES ($1,$2,$3,$4)', [actor, action, subject, details]);
}
