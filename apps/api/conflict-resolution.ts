import { createHash,randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { filePath,FOLDER_REPLICA_ROOT,syncFileRef,type ConflictChoice,type Location,type ResolutionState,
  type RestoreSide,type SyncFolderAnchor } from '../../packages/contracts/host-ops.js';
import { audit,transaction,type Database } from './db.js';
import { RuleError } from './fault.js';
import { HostOps } from './host-ops.js';

type Side={node:string;folder:SyncFolderAnchor};
type Conflict={
  id:string;syncId:string;path:string;pathKey:string;filename:string;kind:'file'|'type'|'restore-backup'|'sync-version';direction:string;left:Side;right:Side;
  leftRef:string;rightRef:string;leftSaved:boolean;rightSaved:boolean;resolvedAt:Date|null;
  choice:ConflictChoice|null;state:ResolutionState|null;copyPath:string|null;
};
type Archive={side:Side;file:{path:string;type:'file';ref:string;size:number}};
type Destination={side:Side;path:string;original?:string;archive:Archive;originMatches:boolean};
type Restore={
  id:string;syncId:string;conflictId:string;side:RestoreSide;leftRef:string|null;rightRef:string|null;state:ResolutionState;
  leftRootMissing:boolean;rightRootMissing:boolean;
};

const object=z.object({type:z.enum(['directory','file']),size:z.number().int().nonnegative(),ref:syncFileRef});
const reply=z.object({ref:syncFileRef});
const pending=(state:ResolutionState|null)=>state==='queued'||state==='running'||state==='retry';
const conflictColumns=`c.id,c.sync_id AS "syncId",c.path,c.path_key AS "pathKey",c.filename,c.kind,s.direction,
  c.left_ref AS "leftRef",c.right_ref AS "rightRef",c.left_saved AS "leftSaved",c.right_saved AS "rightSaved",
  c.resolved_at AS "resolvedAt",c.resolution_choice AS choice,c.resolution_state AS state,c.resolution_copy_path AS "copyPath",
  json_build_object('node',s.node,'folder',json_build_object('root',s.root,'path',s.path,'ref',s.source_ref)) AS "left",
  json_build_object('node',s.target,'folder',json_build_object('root',s.target_root,'path',s.target_path,'ref',s.target_ref)) AS "right"`;
const restoreColumns=`id,sync_id AS "syncId",conflict_id AS "conflictId",side,left_ref AS "leftRef",right_ref AS "rightRef",state,
  left_root_missing AS "leftRootMissing",right_root_missing AS "rightRootMissing"`;
const rootReply=z.object({ref:syncFileRef.nullable()});
const statusError=(error:unknown)=>({
  state:error instanceof RuleError&&[400,403,404,409,410,422].includes(error.status)?'stale':'retry',
  message:error instanceof RuleError?error.message:'Chưa xác minh được kết quả trên cả hai máy.',
});

export function conflictCopyPath(path:string,id:string) {
  const split=path.lastIndexOf('/');
  const original=path.slice(split+1);
  const extension=/(?:\.tar)?\.[a-z0-9]{1,12}$/i.exec(original)?.[0]??'';
  const suffix=' - xung-dot-'+id.slice(0,12)+extension;
  let stem='';
  for (const letter of original.slice(0,original.length-extension.length)) {
    const length=stem.length+letter.length+suffix.length;
    if (length>220||Buffer.byteLength(stem+letter+suffix)>255) break;
    stem+=letter;
  }
  return path.slice(0,split+1)+(stem||'Ban-sao')+suffix;
}

const fileLocation=(folder:Location,path:string)=>({root:folder.root,path:[folder.path,path].filter(Boolean).join('/')});

export class ConflictResolution {
  constructor(private readonly pool:Database,private readonly host:HostOps) {}

  private async get(syncId:string,id:string,client:Pick<PoolClient,'query'>=this.pool) {
    const {rows:[item]}=await client.query<Conflict>(`SELECT ${conflictColumns}
      FROM file_sync_conflicts c JOIN file_folder_syncs s ON s.id=c.sync_id WHERE c.sync_id=$1 AND c.id=$2`,[syncId,id]);
    if (!item) throw new RuleError('Không tìm thấy xung đột.',404);
    return item;
  }

  private async object(node:string,location:Location,signal?:AbortSignal) {
    try {
      return object.parse(await this.host.json(node,'/object?'+new URLSearchParams(location),undefined,{signal}));
    } catch(error) {
      if (error instanceof RuleError&&error.status===404) return undefined;
      throw error;
    }
  }

  async versions(syncId:string,id:string) {
    const item=await this.get(syncId,id);
    const location={root:FOLDER_REPLICA_ROOT,path:id+'/'+item.filename};
    const results=await Promise.allSettled([
      item.leftSaved?this.object(item.left.node,location):undefined,
      item.rightSaved?this.object(item.right.node,location):undefined,
    ]);
    const sizes=results.map(result=>result.status==='fulfilled'&&result.value?.type==='file'?result.value.size:null);
    return {replicaRoot:FOLDER_REPLICA_ROOT,leftSize:sizes[0]??null,rightSize:sizes[1]??null};
  }

  private async lock(client:PoolClient) {
    const lock=await client.query<{held:boolean}>('SELECT pg_try_advisory_xact_lock(34281,8) AS held');
    if (!lock.rows[0]?.held) throw new RuleError('Một lượt đồng bộ đang chạy. Hãy thử lại sau.',409);
  }

  private async pathBusy(client:PoolClient,syncId:string,path:string) {
    const {rowCount}=await client.query(`SELECT 1 FROM file_sync_conflicts WHERE sync_id=$1 AND (path=$2 OR resolution_copy_path=$2)
      AND resolution_state IN ('queued','running','retry')
      UNION ALL SELECT 1 FROM file_sync_restores r JOIN file_sync_conflicts c ON c.id=r.conflict_id
      WHERE r.sync_id=$1 AND c.path=$2 AND r.state IN ('queued','running','retry') LIMIT 1`,[syncId,path]);
    return Boolean(rowCount);
  }

  async restore(actor:string,syncId:string,id:string,side:RestoreSide,requestId:string) {
    const initial=await this.get(syncId,id);
    const selected=side==='left'?initial.left:initial.right;
    if (!initial.resolvedAt||initial.direction!=='two-way'||!(side==='left'?initial.leftSaved:initial.rightSaved))
      throw new RuleError('Chọn một bản đã lưu trong lịch sử của cặp hai chiều.',409);
    const existing=(await this.pool.query<Restore>(`SELECT ${restoreColumns} FROM file_sync_restores WHERE id=$1`,[requestId])).rows[0];
    if (existing&&(existing.syncId!==syncId||existing.conflictId!==id||existing.side!==side))
      throw new RuleError('Yêu cầu khôi phục đã được dùng cho bản khác.',409);
    if (existing&&existing.state!=='retry') return {id:requestId};
    const endpoints=[initial.left,initial.right] as const;
    const roots=existing?null:await Promise.all(endpoints.map(endpoint=>this.restoreRoot(endpoint)));
    const live=roots?await Promise.all(endpoints.map((endpoint,index)=>roots[index]?.ref?
      this.object(endpoint.node,fileLocation(endpoint.folder,initial.path)):undefined)):null;
    if (live?.some(value=>value?.type==='directory'))
      throw new RuleError('Tên tệp gốc đang được một thư mục sử dụng. Hãy xử lý thư mục đó trước.',409);
    await this.archive(initial,selected);
    return transaction(this.pool,async client=>{
      await this.lock(client);
      const item=await this.get(syncId,id,client);
      if (!item.resolvedAt||item.direction!=='two-way')
        throw new RuleError('Cặp hoặc phiên bản đã thay đổi. Hãy mở lại lịch sử.',409);
      const current=(await client.query<Restore>(`SELECT ${restoreColumns} FROM file_sync_restores WHERE id=$1`,[requestId])).rows[0];
      if (current) {
        if (current.syncId!==syncId||current.conflictId!==id||current.side!==side)
          throw new RuleError('Yêu cầu khôi phục đã được dùng cho bản khác.',409);
        if (current.state==='retry') await client.query(`UPDATE file_sync_restores
          SET due_at=now(),state='queued',updated_at=now() WHERE id=$1`,[requestId]);
        return {id:requestId};
      }
      if (await this.pathBusy(client,syncId,item.path)) throw new RuleError('Đang xử lý một yêu cầu khác của tệp này.',409);
      if (!roots||[item.left,item.right].some((endpoint,index)=>endpoint.folder.ref!==endpoints[index]!.folder.ref))
        throw new RuleError('Thư mục của cặp vừa thay đổi. Hãy gửi lại yêu cầu.',409);
      const rebuilding=roots.some(root=>root.ref===null);
      if (rebuilding&&await this.hasPending(client,syncId))
        throw new RuleError('Hãy đợi yêu cầu đang chạy trước khi tạo lại thư mục của cặp.',409);
      await client.query(`INSERT INTO file_sync_restores
        (id,sync_id,conflict_id,path_key,side,left_ref,right_ref,left_root_missing,right_root_missing,state,due_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'queued',now())`,
      [requestId,syncId,id,item.pathKey,side,live?.[0]?.ref,live?.[1]?.ref,roots[0]!.ref===null,roots[1]!.ref===null]);
      await audit(client,actor,'FOLDER_RESTORE_REQUEST',requestId,{syncId,conflictId:id,side});
      return {id:requestId};
    });
  }

  private async restoreRoot(side:Side,id?:string,recover=false,signal?:AbortSignal) {
    return rootReply.parse(await this.host.json(side.node,'/sync-restore/root',{folder:side.folder,id,recover},{signal}));
  }

  private async prepareRoots(client:PoolClient,item:Conflict,restore:Restore,signal:AbortSignal) {
    const endpoints=[item.left,item.right] as const;
    const allowed=[restore.leftRootMissing,restore.rightRootMissing];
    const before=await Promise.all(endpoints.map(side=>this.restoreRoot(side,restore.id,false,signal)));
    if (before.some((state,index)=>!state.ref&&!allowed[index]))
      throw new RuleError('Thư mục gốc đã mất sau khi gửi yêu cầu. Hãy xác nhận lại.',409);
    for (const [index,side] of endpoints.entries()) {
      const ready=before[index]!.ref??(await this.restoreRoot(side,restore.id,true,signal)).ref;
      if (!ready) throw new RuleError('Chưa xác minh được thư mục gốc.',409);
      if (ready===side.folder.ref) continue;
      const column=index===0?'source_ref':'target_ref';
      const old=side.folder.ref;
      const saved=await client.query(`UPDATE file_folder_syncs SET ${column}=$2 WHERE id=$1 AND ${column}=$3`,
        [item.syncId,ready,old]);
      if (!saved.rowCount) throw new RuleError('Cặp vừa thay đổi. Hãy xem lại yêu cầu.',409);
      side.folder.ref=ready;
      await audit(client,'folder-sync-worker','FOLDER_ROOT_RECOVERED',restore.id,{syncId:item.syncId,node:side.node});
    }
  }

  async enqueue(actor:string,syncId:string,id:string,choice:ConflictChoice) {
    const initial=await this.get(syncId,id);
    if (initial.state==='done'&&initial.choice===choice) return {ok:true};
    await Promise.all([initial.left,initial.right].map(side=>this.host.json(side.node,'/sync-resolution/ready')));
    return transaction(this.pool,async client=>{
      await this.lock(client);
      const item=await this.get(syncId,id,client);
      if (pending(item.state)) {
        if (item.choice!==choice) throw new RuleError('Lựa chọn đã được gửi và đang chờ hoàn tất.',409);
        if (item.state==='retry') await client.query(`UPDATE file_sync_conflicts
          SET resolution_due_at=now(),resolution_state='queued',resolution_updated_at=now() WHERE id=$1`,[id]);
        return {ok:true};
      }
      if (item.state==='done'&&item.choice===choice) return {ok:true};
      if (item.resolvedAt||item.kind!=='file'||!item.leftSaved||!item.rightSaved||item.direction!=='two-way')
        throw new RuleError('Chỉ xử lý xung đột tệp đang mở, đã lưu đủ hai bản và thuộc cặp hai chiều.',409);
      const newer=await client.query(`SELECT 1 FROM file_sync_conflicts newer, file_sync_conflicts chosen
        WHERE chosen.id=$1 AND newer.sync_id=chosen.sync_id AND newer.path_key=chosen.path_key
          AND newer.resolved_at IS NULL AND (newer.created_at,newer.id)>(chosen.created_at,chosen.id) LIMIT 1`,[id]);
      if (newer.rowCount) throw new RuleError('Đã có xung đột mới hơn cho tệp này. Hãy mở phiên bản mới nhất.',409);
      const copyPath=choice==='both'?conflictCopyPath(item.path,id):null;
      if (await this.pathBusy(client,syncId,item.path)||(copyPath&&await this.pathBusy(client,syncId,copyPath)))
        throw new RuleError('Đang xử lý một yêu cầu khác của tệp này.',409);
      if (copyPath&&[item.left,item.right].some(side=>!filePath.safeParse(fileLocation(side.folder,copyPath).path).success))
        throw new RuleError('Đường dẫn quá dài để đặt thêm bản thứ hai cùng thư mục.',422);
      await client.query(`UPDATE file_sync_conflicts SET resolution_choice=$2,resolution_copy_path=$3,
        resolution_state='queued',resolution_error=NULL,resolution_due_at=now(),resolution_updated_at=now() WHERE id=$1`,
      [id,choice,copyPath]);
      await audit(client,actor,'FOLDER_CONFLICT_RESOLVE',id,{syncId,choice,copyPath});
      return {ok:true};
    });
  }

  async hasPending(client:PoolClient,id:string) {
    const {rowCount}=await client.query(`SELECT 1 FROM file_sync_conflicts WHERE sync_id=$1
      AND resolution_state IN ('queued','running','retry')
      UNION ALL SELECT 1 FROM file_sync_restores WHERE sync_id=$1 AND state IN ('queued','running','retry') LIMIT 1`,[id]);
    return Boolean(rowCount);
  }

  private async archive(item:Conflict,side:Side,signal?:AbortSignal):Promise<Archive> {
    const folder={root:FOLDER_REPLICA_ROOT,path:item.id};
    const [anchor,file]=await Promise.all([
      this.object(side.node,folder,signal),
      this.object(side.node,fileLocation(folder,item.filename),signal),
    ]);
    if (anchor?.type!=='directory'||file?.type!=='file')
      throw new RuleError('Không tìm thấy bản lưu xung đột. DotoApp chưa ghi đè tệp từ bản lưu đó.',404);
    return {side:{node:side.node,folder:{...folder,ref:anchor.ref}},
      file:{path:item.filename,type:'file',ref:file.ref,size:file.size}};
  }

  private async bind(item:Conflict,signal:AbortSignal,dirs:string[]=[]){
    await Promise.all([item.left,item.right].map(side=>this.host.json(side.node,'/bidirectional-sync/bind',
      {id:item.syncId,destination:side.folder,dirs},{signal})));
  }

  private async plan(outputs:Destination[],signal:AbortSignal) {
    const digests=new Map<Archive,Promise<string>>();
    return Promise.all(outputs.map(async output=>{
      const {side,path,archive,original,originMatches}=output;
      const live=await this.object(side.node,fileLocation(side.folder,path),signal);
      if (live?.ref===original) return {...output,ref:live?.ref,write:!originMatches};
      if (live?.type==='file'&&live.size===archive.file.size) {
        const expected=digests.get(archive)??this.host.hashVersion(archive.side.node,archive.side.folder,archive.file,signal);
        digests.set(archive,expected);
        const current={path,type:'file' as const,ref:live.ref,size:live.size};
        const [actual,wanted]=await Promise.all([this.host.hashVersion(side.node,side.folder,current,signal),expected]);
        if (actual===wanted) return {...output,ref:live.ref,write:false};
      }
      throw new RuleError('Tệp hiện hành hoặc tên bản thứ hai đã thay đổi. Hãy xem lại trước khi áp dụng.',409);
    }));
  }

  private async install(item:Conflict,checked:Awaited<ReturnType<ConflictResolution['plan']>>,signal:AbortSignal) {
    for (const output of checked) {
      signal.throwIfAborted();
      if (!output.write) continue;
      const source=output.archive;
      const result=reply.parse(await this.host.exchange(source.side.node,output.side.node,item.syncId,source.side.folder,
        source.file,output.ref,signal,output.path));
      output.ref=result.ref;
    }
    const installed=await Promise.all(checked.map(async output=>{
      const found=await this.object(output.side.node,fileLocation(output.side.folder,output.path),signal);
      if (found?.type!=='file'||found.ref!==output.ref)
        throw new RuleError('Tệp đã thay đổi khi xác minh kết quả trên hai máy.',409);
      return found.ref;
    }));
    signal.throwIfAborted();
    return installed;
  }

  private async complete(client:PoolClient,item:Conflict,paths:string[],installed:string[],finish:()=>Promise<unknown>) {
    const baselines=paths.map((path,index)=>({
      path,key:createHash('sha256').update(path).digest('hex'),left:installed[index*2],right:installed[index*2+1],
    }));
    await client.query('BEGIN');
    try {
      await client.query(`INSERT INTO file_sync_baselines(sync_id,path_key,path,left_ref,right_ref)
        SELECT $1,key,path,"left","right" FROM jsonb_to_recordset($2::jsonb) AS b(key text,path text,"left" text,"right" text)
        ON CONFLICT(sync_id,path_key) DO UPDATE SET left_ref=EXCLUDED.left_ref,right_ref=EXCLUDED.right_ref,version_id=NULL`,
      [item.syncId,JSON.stringify(baselines)]);
      await client.query(`UPDATE file_sync_conflicts SET resolved_at=now() WHERE sync_id=$1 AND path=$2 AND resolved_at IS NULL`,
        [item.syncId,item.path]);
      await finish();
      await client.query('COMMIT');
    } catch(error) {
      await client.query('ROLLBACK').catch(()=>undefined);
      throw error;
    }
  }

  private async apply(client:PoolClient,item:Conflict,signal:AbortSignal) {
    const sides=[item.left,item.right] as const;
    const [left,right]=await Promise.all([this.archive(item,item.left,signal),this.archive(item,item.right,signal)]);
    const winner=item.choice==='right'?right:left;
    await this.bind(item,signal);
    const outputs:Destination[]=[];
    if (item.copyPath) for (const side of sides) outputs.push({
      side,path:item.copyPath,archive:right,originMatches:false,
    });
    outputs.push(...sides.map((side,index)=>({side,path:item.path,
      original:index===0?item.leftRef:item.rightRef,archive:winner,originMatches:side.node===winner.side.node})));
    const checked=await this.plan(outputs,signal);
    const installed=await this.install(item,checked,signal);
    await this.complete(client,item,item.copyPath?[item.copyPath,item.path]:[item.path],installed,async()=>{
      await client.query(`UPDATE file_sync_conflicts SET resolution_state='done',resolution_error=NULL,
        resolution_due_at=NULL,resolution_updated_at=now() WHERE id=$1`,[item.id]);
      await audit(client,'folder-sync-worker','FOLDER_CONFLICT_APPLIED',item.id,{syncId:item.syncId,choice:item.choice});
    });
  }

  private async backup(client:PoolClient,item:Conflict,restore:Restore,signal:AbortSignal) {
    if (!restore.leftRef&&!restore.rightRef) return null;
    const {rows:[saved]}=await client.query<{id:string;leftSaved:boolean;rightSaved:boolean}>(`INSERT INTO file_sync_conflicts
      (id,sync_id,path_key,path,filename,kind,left_ref,right_ref,resolved_at)
      VALUES($1,$2,$3,$4,$5,'restore-backup',$6,$7,now())
      ON CONFLICT(sync_id,path_key,left_ref,right_ref) DO UPDATE SET path=EXCLUDED.path
      RETURNING id,left_saved AS "leftSaved",right_saved AS "rightSaved"`,
    [randomUUID(),item.syncId,item.pathKey,item.path,item.filename,restore.leftRef??'missing',restore.rightRef??'missing']);
    const versions=[
      {side:item.left,ref:restore.leftRef,saved:saved!.leftSaved,column:'left_saved'},
      {side:item.right,ref:restore.rightRef,saved:saved!.rightSaved,column:'right_saved'},
    ];
    for (const version of versions) {
      if (!version.ref||version.saved) continue;
      await this.host.json(version.side.node,'/bidirectional-sync/snapshot',
        {id:saved!.id,source:version.side.folder,path:item.path,ref:version.ref},{signal,timeout:120_000});
      await client.query(`UPDATE file_sync_conflicts SET ${version.column}=true WHERE id=$1`,[saved!.id]);
    }
    return saved!.id;
  }

  private async workRestore(client:PoolClient,signal:AbortSignal) {
    const {rows:[restore]}=await client.query<Restore>(`SELECT ${restoreColumns} FROM file_sync_restores
      WHERE state IN ('queued','running','retry') AND due_at<=now() ORDER BY due_at,id LIMIT 1`);
    if (!restore||signal.aborted) return false;
    await client.query(`UPDATE file_sync_restores SET state='running',updated_at=now() WHERE id=$1`,[restore.id]);
    try {
      const item=await this.get(restore.syncId,restore.conflictId,client);
      const selected=restore.side==='left'?item.left:item.right;
      const archive=await this.archive(item,selected,signal);
      await this.prepareRoots(client,item,restore,signal);
      await this.bind(item,signal);
      const checked=await this.plan([
        {side:item.left,path:item.path,original:restore.leftRef??undefined,archive,originMatches:false},
        {side:item.right,path:item.path,original:restore.rightRef??undefined,archive,originMatches:false},
      ],signal);
      // Keep the current files before the first write. On retry, their saved refs still
      // refer to these original snapshots, even when one host already has the restored file.
      const backupId=await this.backup(client,item,restore,signal);
      const separator=item.path.lastIndexOf('/');
      if (separator>=0) await this.bind(item,signal,[item.path.slice(0,separator)]);
      const installed=await this.install(item,checked,signal);
      await this.complete(client,item,[item.path],installed,async()=>{
        await client.query(`UPDATE file_sync_restores SET state='done',error=NULL,due_at=NULL,updated_at=now() WHERE id=$1`,[restore.id]);
        await audit(client,'folder-sync-worker','FOLDER_RESTORE_APPLIED',restore.id,
          {syncId:item.syncId,conflictId:item.id,side:restore.side,backupId});
      });
    } catch(error) {
      if (!signal.aborted) {
        const {state,message}=statusError(error);
        await client.query(`UPDATE file_sync_restores SET state=$2,error=$3,
          due_at=CASE WHEN $2='retry' THEN now()+interval '1 minute' END,updated_at=now() WHERE id=$1`,[restore.id,state,message]);
      }
    }
    return true;
  }

  async work(client:PoolClient,signal:AbortSignal) {
    if (await this.workRestore(client,signal)) return true;
    const {rows:[item]}=await client.query<Conflict>(`SELECT ${conflictColumns}
      FROM file_sync_conflicts c JOIN file_folder_syncs s ON s.id=c.sync_id
      WHERE c.resolution_state IN ('queued','running','retry') AND c.resolution_due_at<=now()
      ORDER BY c.resolution_due_at,c.id LIMIT 1`);
    if (!item||signal.aborted) return false;
    await client.query(`UPDATE file_sync_conflicts SET resolution_state='running',resolution_updated_at=now() WHERE id=$1`,[item.id]);
    try {
      await this.apply(client,item,signal);
    } catch(error) {
      if (!signal.aborted) {
        const {state,message}=statusError(error);
        await client.query(`UPDATE file_sync_conflicts SET resolution_state=$2,resolution_error=$3,
          resolution_due_at=CASE WHEN $2='retry' THEN now()+interval '1 minute' END,resolution_updated_at=now()
          WHERE id=$1`,[item.id,state,message]);
      }
    }
    return true;
  }
}
