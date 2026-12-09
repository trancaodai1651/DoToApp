import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { PoolClient } from 'pg';
import { FOLDER_REPLICA_ROOT,SYNC_MANIFEST_LIMIT,syncFileRef,syncManifest,type FolderSync,type FolderSyncAction,type Location } from '../../packages/contracts/host-ops.js';
import { audit,transaction,type Database } from './db.js';
import { RuleError } from './fault.js';
import { HostOps } from './host-ops.js';

type Job=Location & {id:string;node:string;target:string;sourceRef:string};
const selection=z.object({ref:syncFileRef});
const plan=z.object({missing:z.array(z.number().int().min(0).max(19_999)).max(20_000)});

export class FolderSyncs {
  constructor(private readonly pool:Database,private readonly host:HostOps) {}

  async list() {
    const {rows}=await this.pool.query<FolderSync>(`SELECT id,node,root,path,target,$1::text AS "targetRoot",
      CASE WHEN NOT active THEN 'paused'
           WHEN started_at>COALESCE(finished_at,'-infinity') THEN 'running'
           WHEN last_error IS NOT NULL THEN 'error'
           WHEN last_success_at IS NOT NULL THEN 'ok' ELSE 'pending' END AS state,
      next_run_at AS "nextRunAt",started_at AS "startedAt",finished_at AS "finishedAt",
      last_success_at AS "lastSuccessAt",last_error AS "lastError",
      file_count AS "fileCount",byte_count AS "byteCount",skipped_count AS "skippedCount"
      FROM file_folder_syncs ORDER BY node,path`,[FOLDER_REPLICA_ROOT]);
    return rows;
  }

  async add(actor:string,source:Location & {node:string}) {
    const {node,root,path}=source;
    const target=this.host.peer(node);
    const result=await this.host.json(node,'/folder-sync/source?'+new URLSearchParams({root,path}));
    const {ref}=selection.parse(result);
    return transaction(this.pool,async client=>{
      const lock=await client.query<{held:boolean}>('SELECT pg_try_advisory_xact_lock(34281,9) AS held');
      if (!lock.rows[0]?.held) throw new RuleError('Đang cập nhật lịch đồng bộ. Hãy thử lại.',409);
      const id=randomUUID();
      const saved=await client.query(`INSERT INTO file_folder_syncs(id,node,root,path,source_ref,target)
        SELECT $1,$2,$3,$4,$5,$6 WHERE (SELECT COUNT(*) FROM file_folder_syncs)<500
        ON CONFLICT(node,root,path) DO NOTHING RETURNING id`,[id,node,root,path,ref,target]);
      if (!saved.rowCount) throw new RuleError('Thư mục đã có lịch hoặc đã đạt giới hạn 500 thư mục.',409);
      await audit(client,actor,'FOLDER_SYNC_ADD',id,{node,root,path,target});
      return {id};
    });
  }

  async change(actor:string,id:string,action:FolderSyncAction) {
    return transaction(this.pool,async client=>{
      const result=action==='remove'
        ?await client.query('DELETE FROM file_folder_syncs WHERE id=$1 AND NOT active',[id])
        :await client.query(`UPDATE file_folder_syncs SET active=$2<>'pause',
          next_run_at=CASE WHEN $2='pause' THEN next_run_at ELSE now() END WHERE id=$1`,[id,action]);
      if (!result.rowCount&&action==='remove') throw new RuleError('Tạm dừng lịch trước khi bỏ đồng bộ.',409);
      if (!result.rowCount) throw new RuleError('Không tìm thấy lịch đồng bộ.',404);
      await audit(client,actor,'FOLDER_SYNC_CHANGE',id,{action});
      return {ok:true};
    });
  }

  private async active(client:PoolClient,id:string) {
    return (await client.query<{active:boolean}>('SELECT active FROM file_folder_syncs WHERE id=$1',[id])).rows[0]?.active===true;
  }

  private async transfer(client:PoolClient,job:Job,signal:AbortSignal) {
    const {id,node,target,root,path,sourceRef}=job;
    const options={limit:SYNC_MANIFEST_LIMIT,signal};
    const source=new URLSearchParams({root,path,ref:sourceRef});
    const {entries,skipped}=syncManifest.parse(await this.host.json(node,'/folder-sync/manifest?'+source,undefined,options));
    if (!await this.active(client,id)) return null;
    const payload={id,entries};
    if (Buffer.byteLength(JSON.stringify(payload))>SYNC_MANIFEST_LIMIT)
      throw new RuleError('Danh sách tệp quá lớn. Hãy chọn các thư mục con.',422);
    const {missing}=plan.parse(await this.host.json(target,'/folder-sync/plan',payload,options));
    let files=0,bytes=0n;
    for (const index of missing) {
      signal.throwIfAborted();
      if (!await this.active(client,id)) return null;
      const entry=entries[index];
      if (!entry||entry.type!=='file') throw new RuleError('Danh sách tệp đích không hợp lệ.',502);
      await this.host.syncFile(node,target,id,{root,path},entry,sourceRef,signal);
      files++;
      bytes+=BigInt(entry.size);
    }
    await this.host.json(target,'/folder-sync/finish',payload,options);
    return {files,bytes:bytes.toString(),skipped};
  }

  async work(signal:AbortSignal) {
    const client=await this.pool.connect();
    const lost=new AbortController();
    const cancel=()=>lost.abort();
    client.on('error',cancel);
    const running=AbortSignal.any([signal,lost.signal]);
    let locked=false;
    try {
      const lock=await client.query<{held:boolean}>('SELECT pg_try_advisory_lock(34281, 8) AS held');
      locked=lock.rows[0]?.held===true;
      if (!locked||running.aborted) return false;
      const {rows:[job]}=await client.query<Job>(`UPDATE file_folder_syncs SET started_at=now()
        WHERE id=(SELECT id FROM file_folder_syncs WHERE active AND next_run_at<=now()
          ORDER BY next_run_at,id LIMIT 1) AND active
        RETURNING id,node,root,path,target,source_ref AS "sourceRef"`);
      if (!job) return false;
      try {
        const result=await this.transfer(client,job,running);
        if (!running.aborted) await client.query(`UPDATE file_folder_syncs SET finished_at=now(),
          next_run_at=CASE WHEN next_run_at>started_at THEN next_run_at ELSE now()+interval '5 minutes' END,
          last_error=CASE WHEN $2::integer IS NULL THEN last_error ELSE NULL END,
          last_success_at=CASE WHEN $2::integer IS NULL THEN last_success_at ELSE now() END,
          file_count=COALESCE($2,file_count),byte_count=COALESCE($3,byte_count),skipped_count=COALESCE($4,skipped_count)
          WHERE id=$1`,[job.id,result?.files??null,result?.bytes??null,result?.skipped??null]);
      } catch(error) {
        if (!running.aborted) {
          const message=error instanceof RuleError?error.message:'Máy lưu trữ chưa hoàn thành lượt đồng bộ.';
          await client.query(`UPDATE file_folder_syncs SET finished_at=now(),last_error=$2,
            next_run_at=CASE WHEN next_run_at>started_at THEN next_run_at ELSE now()+interval '5 minutes' END
            WHERE id=$1`,[job.id,message]);
        }
      }
      return true;
    } finally {
      if (locked&&!lost.signal.aborted) {
        try {await client.query('SELECT pg_advisory_unlock(34281, 8)');} catch {lost.abort();}
      }
      client.removeListener('error',cancel);
      client.release(lost.signal.aborted);
    }
  }
}
