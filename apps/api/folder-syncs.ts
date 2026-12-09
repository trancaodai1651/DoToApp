import { createHash,randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { PoolClient } from 'pg';
import { FOLDER_REPLICA_ROOT,SYNC_MANIFEST_LIMIT,syncFileRef,syncManifest,versionPaths,type DeletedVersionFile,
  type FolderSync,type FolderSyncAction,type Location,type SyncFolderAnchor,type FolderSyncConflict,type SyncDirection } from '../../packages/contracts/host-ops.js';
import { audit,transaction,type Database } from './db.js';
import { RuleError } from './fault.js';
import { HostOps } from './host-ops.js';
import { BidirectionalSync } from './bidirectional-sync.js';
import { ConflictResolution,conflictCopyPath } from './conflict-resolution.js';

type Job=Location & {id:string;node:string;target:string;sourceRef:string;destination:SyncFolderAnchor|null;direction:SyncDirection};
type Endpoint=Location & {node:string;scope:string|null;ref:string|null};
type Pair={id:string;source:Endpoint;destination:Endpoint|null;direction:SyncDirection};
const selection=z.object({ref:syncFileRef,scope:z.string().startsWith('/').max(4096).optional()});
const plan=z.object({missing:z.array(z.number().int().min(0).max(19_999)).max(20_000)});
const missingPaths=z.object({absent:versionPaths,rootMissing:z.boolean()});
const deletedPageSize=200;

export function syncFoldersOverlap(left:Endpoint,right:Endpoint) {
  if (left.node!==right.node) return false;
  if (left.ref&&left.ref===right.ref) return true;
  if ((!left.scope||!right.scope)&&left.root!==right.root) return false;
  const [a,b]=left.scope&&right.scope?[left.scope,right.scope]:[left.path,right.path];
  return a===b||!a||!b||a.startsWith(b+'/')||b.startsWith(a+'/');
}

export class FolderSyncs {
  private readonly bidirectional:BidirectionalSync;
  readonly resolution:ConflictResolution;
  constructor(private readonly pool:Database,private readonly host:HostOps) {
    this.bidirectional=new BidirectionalSync(host);
    this.resolution=new ConflictResolution(pool,host);
  }

  async list() {
    const {rows}=await this.pool.query<FolderSync>(`SELECT id,node,root,path,target,direction,summary.conflicts,
      summary.history AS "hasConflictHistory",GREATEST(summary.updated,(SELECT MAX(updated_at)
        FROM file_sync_restores WHERE sync_id=schedule.id)) AS "resolutionUpdatedAt",
      COALESCE(target_root,$1::text) AS "targetRoot",COALESCE(target_path,id::text) AS "targetPath",
      target_root IS NOT NULL AS paired,
      CASE WHEN NOT active THEN 'paused'
           WHEN started_at>COALESCE(finished_at,'-infinity') THEN 'running'
           WHEN last_error IS NOT NULL THEN 'error'
           WHEN direction='two-way' AND summary.conflicts>0 THEN 'conflict'
           WHEN last_success_at IS NOT NULL THEN 'ok' ELSE 'pending' END AS state,
      next_run_at AS "nextRunAt",started_at AS "startedAt",finished_at AS "finishedAt",
      last_success_at AS "lastSuccessAt",last_error AS "lastError",
      file_count AS "fileCount",byte_count AS "byteCount",skipped_count AS "skippedCount"
      FROM file_folder_syncs schedule
      CROSS JOIN LATERAL (SELECT COUNT(DISTINCT path) FILTER(WHERE resolved_at IS NULL)::int AS conflicts,
        COUNT(*) FILTER(WHERE kind IN ('file','type'))>0 AS history,MAX(resolution_updated_at) AS updated
        FROM file_sync_conflicts WHERE sync_id=schedule.id) summary
      ORDER BY node,path,target_path,id`,[FOLDER_REPLICA_ROOT]);
    return rows;
  }

  private async pairs(client:Pick<PoolClient,'query'>) {
    return (await client.query<Pair>(`SELECT id,direction,
      json_build_object('node',node,'root',root,'path',path,'ref',source_ref,'scope',source_scope) AS source,
      CASE WHEN target_root IS NOT NULL THEN json_build_object('node',target,'root',target_root,
        'path',target_path,'ref',target_ref,'scope',target_scope) END AS destination FROM file_folder_syncs`)).rows;
  }

  private async registryLock(client:PoolClient) {
    const lock=await client.query<{held:boolean}>('SELECT pg_try_advisory_xact_lock(34281,9) AS held');
    if (!lock.rows[0]?.held) throw new RuleError('Đang cập nhật lịch đồng bộ. Hãy thử lại.',409);
  }

  private verifyNoOverlap(pairs:Pair[],source:Endpoint,destination:Endpoint|null,direction:SyncDirection) {
    if (pairs.some(other=>(other.destination&&syncFoldersOverlap(source,other.destination))||
        ((direction==='two-way'||other.direction==='two-way')&&syncFoldersOverlap(source,other.source))||
        (destination&&(syncFoldersOverlap(destination,other.source)||
          (other.destination&&syncFoldersOverlap(destination,other.destination))))))
      throw new RuleError('Nguồn hoặc đích chồng lấn với lịch khác. Chọn thư mục riêng cho cặp này.',409);
  }

  async add(actor:string,value:Location & {node:string;destination?:Location;direction?:SyncDirection}) {
    const {node,root,path,destination,direction='one-way'}=value;
    const target=this.host.peer(node);
    if (direction==='two-way'&&!destination) throw new RuleError('Chọn cả hai thư mục cho lịch hai chiều.',400);
    const [origin,chosen]=await Promise.all([
      this.host.json(node,(direction==='two-way'?'/bidirectional-sync/ready?':'/folder-sync/source?')+
        new URLSearchParams({root,path})).then(result=>selection.parse(result)),
      destination?this.host.json(target,(direction==='two-way'?'/bidirectional-sync/ready?':'/paired-sync/target?')+
        new URLSearchParams(destination))
        .then(result=>selection.parse(result)):null,
    ]);
    if (destination&&(!origin.scope||!chosen?.scope))
      throw new RuleError('Hai máy cần cập nhật trước khi chọn thư mục đích.',503);
    const source:Endpoint={node,root,path,scope:origin.scope??null,ref:origin.ref};
    const receiver:Endpoint|null=destination&&chosen?{node:target,...destination,scope:chosen.scope??null,ref:chosen.ref}:null;
    return transaction(this.pool,async client=>{
      await this.registryLock(client);
      const rows=await this.pairs(client);
      this.verifyNoOverlap(rows,source,receiver,direction);
      if (rows.length>=500) throw new RuleError('Đã đạt giới hạn 500 lịch đồng bộ.',409);
      const id=randomUUID();
      const saved=await client.query(`INSERT INTO file_folder_syncs
        (id,node,root,path,source_ref,target,source_scope,target_root,target_path,target_ref,target_scope,direction)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT DO NOTHING RETURNING id`,
      [id,node,root,path,origin.ref,target,source.scope,receiver?.root,receiver?.path,receiver?.ref,receiver?.scope,direction]);
      if (!saved.rowCount) throw new RuleError('Cặp thư mục đã có lịch đồng bộ.',409);
      await audit(client,actor,'FOLDER_SYNC_ADD',id,{node,root,path,target,destination,direction});
      return {id};
    });
  }

  async conflicts(id:string,offset:number,path?:string) {
    const key=path===undefined?null:createHash('sha256').update(path).digest('hex');
    const {rows}=await this.pool.query<Omit<FolderSyncConflict,'copyPath'>>(`SELECT c.id,c.path,c.kind,c.filename,c.created_at AS "createdAt",
      c.resolved_at AS "resolvedAt",c.left_saved AS "leftSaved",c.right_saved AS "rightSaved",
      c.resolution_state AS "resolutionState",c.resolution_choice AS "resolutionChoice",c.resolution_error AS "resolutionError",
      latest.restore,
      (s.direction='two-way' AND c.resolved_at IS NULL AND c.kind='file' AND c.left_saved AND c.right_saved
        AND NOT EXISTS (SELECT 1 FROM file_sync_conflicts newer WHERE newer.sync_id=c.sync_id AND newer.path_key=c.path_key
          AND newer.resolved_at IS NULL AND (newer.created_at,newer.id)>(c.created_at,c.id))) AS "canResolve"
      FROM file_sync_conflicts c JOIN file_folder_syncs s ON s.id=c.sync_id
      LEFT JOIN LATERAL (SELECT json_build_object('id',r.id,'side',r.side,'state',r.state,'error',r.error) AS restore
        FROM file_sync_restores r WHERE r.conflict_id=c.id ORDER BY r.requested_at DESC,r.id DESC LIMIT 1) latest ON true
      WHERE c.sync_id=$1 AND (($3::text IS NULL AND c.kind<>'sync-version')
        OR (c.path_key=$3 AND (c.left_saved OR c.right_saved)))
      ORDER BY ($3 IS NULL AND c.resolved_at IS NOT NULL),c.created_at DESC,c.id DESC
      LIMIT 51 OFFSET $2`,[id,offset,key]);
    return {replicaRoot:FOLDER_REPLICA_ROOT,items:rows.slice(0,50).map(item=>({...item,copyPath:conflictCopyPath(item.path,item.id)})),
      nextOffset:rows.length>50?offset+50:null};
  }

  async deletedVersions(id:string,q:string,offset:number) {
    const pair=(await this.pairs(this.pool)).find(item=>item.id===id);
    if (!pair) throw new RuleError('Không tìm thấy cặp đồng bộ.',404);
    const {source,destination}=pair;
    if (pair.direction!=='two-way'||!source.ref||!destination?.ref)
      throw new RuleError('Chọn một cặp đồng bộ hai chiều.',409);
    const {rows}=await this.pool.query<Omit<DeletedVersionFile,'missing'>>(`SELECT path,COUNT(*)::int AS versions,MAX(created_at) AS "savedAt"
      FROM file_sync_conflicts WHERE sync_id=$1 AND (left_saved OR right_saved)
        AND ($2='' OR strpos(lower(path),lower($2))>0)
      GROUP BY path ORDER BY MAX(created_at) DESC,path
      LIMIT $3 OFFSET $4`,[id,q,deletedPageSize+1,offset]);
    const candidates=rows.slice(0,deletedPageSize);
    if (!candidates.length) return {items:[],nextOffset:null};
    const paths=candidates.map(item=>item.path);
    const absent=async(side:Endpoint)=>{
      const folder={root:side.root,path:side.path,ref:side.ref};
      const reply=missingPaths.parse(await this.host.json(side.node,'/sync-versions/missing',{folder,paths}));
      return {paths:new Set(reply.absent),rootMissing:reply.rootMissing};
    };
    const [left,right]=await Promise.all([absent(source),absent(destination)]);
    const items=candidates.flatMap<DeletedVersionFile>(item=>{
      const missingLeft=left.paths.has(item.path),missingRight=right.paths.has(item.path);
      return missingLeft||missingRight?[{...item,missing:missingLeft&&missingRight?'both':missingLeft?'left':'right'}]:[];
    });
    return {items,missingRoots:[...(left.rootMissing?[source.node]:[]),...(right.rootMissing?[destination.node]:[])],
      nextOffset:rows.length>deletedPageSize?offset+deletedPageSize:null};
  }

  async mode(actor:string,id:string,direction:SyncDirection) {
    const pair=(await this.pairs(this.pool)).find(item=>item.id===id);
    if (!pair?.destination) throw new RuleError('Chỉ đổi chế độ cho cặp đã chọn thư mục đích.',400);
    if (pair.direction===direction) return {ok:true};
    if (direction==='two-way') await Promise.all([pair.source,pair.destination].map(async endpoint=>{
      const probe=selection.parse(await this.host.json(endpoint.node,'/bidirectional-sync/ready?'+
        new URLSearchParams({root:endpoint.root,path:endpoint.path})));
      if (probe.ref!==endpoint.ref) throw new RuleError('Thư mục của cặp đã đổi. Hãy tạo lịch mới.',409);
    }));
    return transaction(this.pool,async client=>{
      const lock=await client.query<{held:boolean}>('SELECT pg_try_advisory_xact_lock(34281,8) AS held');
      if (!lock.rows[0]?.held) throw new RuleError('Một lượt đồng bộ đang hoàn tất. Hãy thử lại.',409);
      await this.registryLock(client);
      const rows=await this.pairs(client);
      const current=rows.find(item=>item.id===id);
      if (!current) throw new RuleError('Không tìm thấy lịch đồng bộ.',404);
      if (current.direction===direction) return {ok:true};
      if (await this.resolution.hasPending(client,id)) throw new RuleError('Hãy đợi xử lý xung đột của cặp hoàn tất.',409);
      this.verifyNoOverlap(rows.filter(item=>item.id!==id),current.source,current.destination,direction);
      await client.query(`UPDATE file_folder_syncs SET direction=$2,next_run_at=now(),last_error=NULL WHERE id=$1`,[id,direction]);
      await client.query('DELETE FROM file_sync_baselines WHERE sync_id=$1',[id]);
      await audit(client,actor,'FOLDER_SYNC_MODE',id,{direction});
      return {ok:true};
    });
  }

  async change(actor:string,id:string,action:FolderSyncAction) {
    return transaction(this.pool,async client=>{
      if (action==='remove') {
        const lock=await client.query<{held:boolean}>('SELECT pg_try_advisory_xact_lock(34281,8) AS held');
        if (!lock.rows[0]?.held) throw new RuleError('Một lượt đồng bộ đang hoàn tất. Hãy thử bỏ lịch sau.',409);
        if (await this.resolution.hasPending(client,id)) throw new RuleError('Hãy đợi xử lý xung đột của cặp hoàn tất.',409);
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
    if (job.direction==='two-way'&&destination)
      return this.bidirectional.run(client,id,{node,folder:{root,path,ref:sourceRef}},
        {node:target,folder:destination},signal,()=>this.active(client,id));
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
      if (await this.resolution.work(client,running)) return true;
      const {rows:[job]}=await client.query<Job>(`UPDATE file_folder_syncs SET started_at=now()
        WHERE id=(SELECT schedule.id FROM file_folder_syncs schedule WHERE active AND next_run_at<=now()
          AND NOT EXISTS (SELECT 1 FROM file_sync_restores r WHERE r.sync_id=schedule.id
            AND (r.left_root_missing OR r.right_root_missing) AND r.state IN ('queued','running','retry'))
          ORDER BY next_run_at,id LIMIT 1) AND active
        RETURNING id,node,root,path,target,direction,source_ref AS "sourceRef",CASE WHEN target_root IS NOT NULL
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
