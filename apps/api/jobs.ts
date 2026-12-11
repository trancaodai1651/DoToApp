import { randomUUID } from 'node:crypto';
import { audit, transaction, type Database } from './db.js';
import { RuleError } from './fault.js';
import { applyImport } from './orders.js';
import type { User } from './identity.js';

export class Jobs {
  constructor(private readonly pool: Database) {}

  async list(user: User, state: string, limit: number, offset: number) {
    return (await this.pool.query(`SELECT id,kind,state,actor,attempts,result,owner,created_at,updated_at,
      payload->>'platform' AS platform,payload->>'shop' AS shop FROM jobs
      WHERE ($1='' OR state=$1) AND ($2 OR actor=$3)
      ORDER BY created_at DESC,id LIMIT $4 OFFSET $5`,[state,user.role==='ADMIN',user.login,limit,offset])).rows;
  }

  async resolve(actor: string, id: string, resolution: 'RETRY' | 'DISCARD', evidence: string) {
    return transaction(this.pool, async client => {
      const state = resolution==='RETRY'?'READY':'FAILED';
      const updated = await client.query(`UPDATE jobs SET state=$2,attempts=0,available_at=now(),
        updated_at=now(),result=$3 WHERE id=$1 AND state='NEEDS_RECONCILIATION' AND kind='ORDER_IMPORT'`,
      [id,state,{resolution,evidence}]);
      if (!updated.rowCount) throw new RuleError('Chỉ xử lý tác vụ nhập đang cần đối soát.');
      await audit(client,actor,'IMPORT_'+resolution,id,{evidence});
      return { id,state };
    });
  }

  async markOrderWorkerAlive(node: string) {
    await this.pool.query(`INSERT INTO periodic_maintenance(task,last_run)
      VALUES ('order_import_worker:' || $1,statement_timestamp())
      ON CONFLICT(task) DO UPDATE SET last_run=GREATEST(periodic_maintenance.last_run,EXCLUDED.last_run)`,[node]);
  }

  async work(owner: string, preferredNode?: string) {
    const token = randomUUID();
    const claimed = await this.pool.query<{ id:string; attempts:number }>(`WITH candidate AS (
      SELECT id FROM jobs WHERE kind='ORDER_IMPORT' AND (
        (state IN ('READY','RETRYABLE') AND available_at<=now()) OR (state='RUNNING' AND lease_until<=now()))
        AND attempts<5
        AND ($3::text IS NULL OR NOT EXISTS (
          SELECT 1 FROM periodic_maintenance
          WHERE task='order_import_worker:' || $3 AND last_run>now()-interval '15 seconds'
        ) OR EXISTS (
          SELECT 1 FROM jobs primary_job
          WHERE primary_job.kind='ORDER_IMPORT' AND primary_job.state='RUNNING'
            AND primary_job.lease_until>now() AND split_part(primary_job.owner,':',1)=$3
        ))
        ORDER BY created_at,id FOR UPDATE SKIP LOCKED LIMIT 1
    )
    UPDATE jobs j SET state='RUNNING',owner=$1,lease_token=$2,lease_until=now()+interval '60 seconds',
      attempts=j.attempts+1,updated_at=now() FROM candidate c WHERE j.id=c.id RETURNING j.id,j.attempts`,[owner,token,preferredNode??null]);
    const claim = claimed.rows[0];
    if (!claim) {
      await this.pool.query(`UPDATE jobs SET state='NEEDS_RECONCILIATION',
        result='{"message":"Hết lượt chạy; cần kiểm tra tệp và thử lại."}',updated_at=now(),owner=NULL,lease_token=NULL,lease_until=NULL
        WHERE kind='ORDER_IMPORT' AND state='RUNNING' AND lease_until<=now() AND attempts>=5`);
      return false;
    }
    const beat = setInterval(() => {
      void this.pool.query(`UPDATE jobs SET lease_until=now()+interval '60 seconds'
        WHERE id=$1 AND lease_token=$2 AND state='RUNNING' AND lease_until>now()`,[claim.id,token]).catch(()=>undefined);
    },15_000);
    try {
      await transaction(this.pool, async client => {
        // The complete internal import and its acknowledgement commit together.
        const { rows } = await client.query(`SELECT * FROM jobs
          WHERE id=$1 AND lease_token=$2 AND state='RUNNING' AND lease_until>now() FOR UPDATE`,[claim.id,token]);
        const job = rows[0];
        if (!job) return;
        const result = await applyImport(client,job.payload);
        await client.query(`UPDATE jobs SET state='SUCCEEDED',result=$2,updated_at=now(),
          owner=NULL,lease_token=NULL,lease_until=NULL WHERE id=$1`,[claim.id,result]);
        await audit(client,job.actor,'IMPORT_SUCCEEDED',claim.id,result);
      });
    } catch (error) {
      const permanent = error instanceof RuleError || claim.attempts>=5;
      await transaction(this.pool, async client => {
        const updated = await client.query(`UPDATE jobs SET state=$3,result=$4,updated_at=now(),
          available_at=now()+make_interval(secs=>$5),owner=NULL,lease_token=NULL,lease_until=NULL
          WHERE id=$1 AND lease_token=$2 AND state='RUNNING' RETURNING actor`, [claim.id,token,
          permanent?'NEEDS_RECONCILIATION':'RETRYABLE',
          {message:error instanceof RuleError?error.message:'Lỗi xử lý dữ liệu; kiểm tra kết nối và thử lại.'},
          2**claim.attempts]);
        if (updated.rows[0]) await audit(client,updated.rows[0].actor,'IMPORT_INTERRUPTED',claim.id);
      });
    } finally {
      clearInterval(beat);
    }
    return true;
  }
}
