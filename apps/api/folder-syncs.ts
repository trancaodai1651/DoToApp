import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { PoolClient } from 'pg';
import { FOLDER_REPLICA_ROOT,SYNC_MANIFEST_LIMIT,syncFileRef,syncManifest,type FolderSync,type FolderSyncAction,type Location,
  type SyncFolderAnchor } from '../../packages/contracts/host-ops.js';
import { audit,transaction,type Database } from './db.js';
import { RuleError } from './fault.js';
import { HostOps } from './host-ops.js';

type Job=Location & {id:string;node:string;target:string;sourceRef:string;destination:SyncFolderAnchor|null};
type Endpoint=Location & {node:string;scope:string|null;ref:string|null};
type Pair={source:Endpoint;destination:Endpoint|null};
const selection=z.object({ref:syncFileRef,scope:z.string().startsWith('/').max(4096).optional()});
const plan=z.object({missing:z.array(z.number().int().min(0).max(19_999)).max(20_000)});

export function syncFoldersOverlap(left:Endpoint,right:Endpoint) {
  if (left.node!==right.node) return false;
  if (left.ref&&left.ref===right.ref) return true;
  if ((!left.scope||!right.scope)&&left.root!==right.root) return false;
  const [a,b]=left.scope&&right.scope?[left.scope,right.scope]:[left.path,right.path];
  return a===b||!a||!b||a.startsWith(b+'/')||b.startsWith(a+'/');
}

export class FolderSyncs {
  constructor(private readonly pool:Database,private readonly host:HostOps) {}

  async list() {
    const {rows}=await this.pool.query<FolderSync>(`SELECT id,node,root,path,target,
      COALESCE(target_root,$1::text) AS "targetRoot",COALESCE(target_path,id::text) AS "targetPath",
      target_root IS NOT NULL AS paired,
      CASE WHEN NOT active THEN 'paused'
           WHEN started_at>COALESCE(finished_at,'-infinity') THEN 'running'
           WHEN last_error IS NOT NULL THEN 'error'
           WHEN last_success_at IS NOT NULL THEN 'ok' ELSE 'pending' END AS state,
      next_run_at AS "nextRunAt",started_at AS "startedAt",finished_at AS "finishedAt",
      last_success_at AS "lastSuccessAt",last_error AS "lastError",
      file_count AS "fileCount",byte_count AS "byteCount",skipped_count AS "skippedCount"
      FROM file_folder_syncs ORDER BY node,path,target_path,id`,[FOLDER_REPLICA_ROOT]);
    return rows;
  }

  async add(actor:string,value:Location & {node:string;destination?:Location}) {
    const {node,root,path,destination}=value;
    const target=this.host.peer(node);
    const [origin,chosen]=await Promise.all([
      this.host.json(node,'/folder-sync/source?'+new URLSearchParams({root,path})).then(result=>selection.parse(result)),
      destination?this.host.json(target,'/paired-sync/target?'+new URLSearchParams(destination))
        .then(result=>selection.parse(result)):null,
    ]);
    if (destination&&(!origin.scope||!chosen?.scope))
      throw new RuleError('Hai máy cần cập nhật trước khi chọn thư mục đích.',503);
    const source:Endpoint={node,root,path,scope:origin.scope??null,ref:origin.ref};
    const receiver:Endpoint|null=destination&&chosen?{node:target,...destination,scope:chosen.scope??null,ref:chosen.ref}:null;
    return transaction(this.pool,async client=>{
      const lock=await client.query<{held:boolean}>('SELECT pg_try_advisory_xact_lock(34281,9) AS held');
      if (!lock.rows[0]?.held) throw new RuleError('Đang cập nhật lịch đồng bộ. Hãy thử lại.',409);
      const {rows}=await client.query<Pair>(`SELECT
        json_build_object('node',node,'root',root,'path',path,'ref',source_ref,'scope',source_scope) AS source,
        CASE WHEN target_root IS NOT NULL THEN json_build_object('node',target,'root',target_root,
          'path',target_path,'ref',target_ref,'scope',target_scope) END AS destination
        FROM file_folder_syncs`);
      if (rows.some(existing=>(existing.destination&&syncFoldersOverlap(source,existing.destination))||
          (receiver&&(syncFoldersOverlap(receiver,existing.source)||
            (existing.destination&&syncFoldersOverlap(receiver,existing.destination))))))
        throw new RuleError('Nguồn hoặc đích chồng lấn với một lịch đồng bộ. Chọn thư mục đích riêng cho cặp này.',409);
      if (rows.length>=500) throw new RuleError('Đã đạt giới hạn 500 lịch đồng bộ.',409);
      const id=randomUUID();
      const saved=await client.query(`INSERT INTO file_folder_syncs
        (id,node,root,path,source_ref,target,source_scope,target_root,target_path,target_ref,target_scope)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT DO NOTHING RETURNING id`,
      [id,node,root,path,origin.ref,target,source.scope,receiver?.root,receiver?.path,receiver?.ref,receiver?.scope]);
      if (!saved.rowCount) throw new RuleError('Cặp thư mục đã có lịch đồng bộ.',409);
      await audit(client,actor,'FOLDER_SYNC_ADD',id,{node,root,path,target,destination});
      return {id};
    });
  }

  async change(actor:string,id:string,action:FolderSyncAction) {
    return transaction(this.pool,async client=>{
      if (action==='remove') {
        const lock=await client.query<{held:boolean}>('SELECT pg_try_advisory_xact_lock(34281,8) AS held');
        if (!lock.rows[0]?.held) throw new RuleError('Một lượt đồng bộ đang hoàn tất. Hãy thử bỏ lịch sau.',409);
      }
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
    const {id,node,target,root,path,sourceRef,destination}=job;
    const options={limit:SYNC_MANIFEST_LIMIT,signal};
    const source=new URLSearchParams({root,path,ref:sourceRef});
    const {entries,skipped}=syncManifest.parse(await this.host.json(node,'/folder-sync/manifest?'+source,undefined,options));
    if (!await this.active(client,id)) return null;
    const payload=destination?{id,entries,destination}:{id,entries};
    if (Buffer.byteLength(JSON.stringify(payload))>SYNC_MANIFEST_LIMIT)
      throw new RuleError('Danh sách tệp quá lớn. Hãy chọn các thư mục con.',422);
    const {missing}=plan.parse(await this.host.json(target,destination?'/paired-sync/plan':'/folder-sync/plan',payload,options));
    let files=0,bytes=0n;
    for (const index of missing) {
      signal.throwIfAborted();
      if (!await this.active(client,id)) return null;
      const entry=entries[index];
      if (!entry||entry.type!=='file') throw new RuleError('Danh sách tệp đích không hợp lệ.',502);
      await this.host.syncFile(node,target,id,{root,path},entry,sourceRef,signal,Boolean(destination));
      files++;
      bytes+=BigInt(entry.size);
    }
    if (!destination) await this.host.json(target,'/folder-sync/finish',payload,options);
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
        RETURNING id,node,root,path,target,source_ref AS "sourceRef",CASE WHEN target_root IS NOT NULL
          THEN json_build_object('root',target_root,'path',target_path,'ref',target_ref) END AS destination`);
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
