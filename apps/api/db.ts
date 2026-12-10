import pg from 'pg';
import type { PoolClient,PoolConfig } from 'pg';

const { Pool } = pg;

class WriterPool extends Pool {
  private readonly candidates:pg.Pool[];
  private preferred=0;

  constructor(config:PoolConfig,alternate:string) {
    super(config);
    this.candidates=[config,{...config,connectionString:alternate}].map(value=>
      new Pool(value).on('error',()=>undefined));
  }

  private async acquire() {
    for (const index of [this.preferred,1-this.preferred]) {
      let client:PoolClient|undefined;
      try {
        client=await this.candidates[index]!.connect();
        const {rows}=await client.query<{writer:boolean}>("SELECT NOT pg_is_in_recovery() AND current_setting('transaction_read_only')='off' AS writer");
        if (rows[0]?.writer) {this.preferred=index;return client;}
        client.release();
      } catch {client?.release(true);}
    }
    throw new Error('PostgreSQL chưa có máy chủ nhận ghi.');
  }

  override connect():Promise<PoolClient>;
  override connect(callback:(err:Error|undefined,client:PoolClient|undefined,done:(release?:boolean|Error)=>void)=>void):void;
  override connect(callback?:(err:Error|undefined,client:PoolClient|undefined,done:(release?:boolean|Error)=>void)=>void) {
    const task=this.acquire();
    if (!callback) return task;
    void task.then(client=>callback(undefined,client,client.release),error=>callback(error,undefined,()=>undefined));
  }

  override async end() {
    await Promise.all([super.end(),...this.candidates.map(pool=>pool.end())]);
  }
}

export function database() {
  if (!process.env.DATABASE_URL) throw new Error('Cần cấu hình DATABASE_URL.');
  const config:PoolConfig={
    connectionString: process.env.DATABASE_URL,
    max: 12, connectionTimeoutMillis: 4000, statement_timeout: 20_000, lock_timeout: 5000,
  };
  const alternate=process.env.DATABASE_FAILOVER_URL;
  return (alternate?new WriterPool(config,alternate):new Pool(config)).on('error', () => console.error('Mất kết nối PostgreSQL trong pool.'));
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
