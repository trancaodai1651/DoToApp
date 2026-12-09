import { createHash,randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { SYNC_MANIFEST_LIMIT,syncFileRef,syncManifest,type SyncEntry,type SyncFolderAnchor } from '../../packages/contracts/host-ops.js';
import { RuleError } from './fault.js';
import { HostOps } from './host-ops.js';

type Side={node:string;folder:SyncFolderAnchor};
type Baseline={leftRef:string;rightRef:string};
type ArchivedBaseline=Baseline&{versionId:string|null};
type SavedConflict=Baseline&{id:string;path:string;leftSaved:boolean;rightSaved:boolean};
type Version=SyncEntry|undefined;
const fileRef=z.object({ref:syncFileRef});
const refOf=(value:SyncEntry)=>value.type==='file'?value.ref:'directory';
const pathKey=(path:string)=>createHash('sha256').update(path).digest('hex');

export function compareSyncVersions(left:string|undefined,right:string|undefined,prior:Baseline|undefined,open:boolean) {
  if (!right) return 'left';
  if (!left) return 'right';
  if (open||!prior) return 'compare';
  if (left===prior.leftRef) return right===prior.rightRef?'skip':'right';
  return right===prior.rightRef?'left':'compare';
}

export class BidirectionalSync {
  constructor(private readonly host:HostOps) {}

  private async conflict(client:PoolClient,id:string,path:string,left:SyncEntry,right:SyncEntry,
    known:SavedConflict|undefined,sides:[Side,Side],signal:AbortSignal) {
    const kind=left.type===right.type?'file':'type';
    const leftRef=refOf(left),rightRef=refOf(right);
    const match=known?.leftRef===leftRef&&known.rightRef===rightRef?known:undefined;
    const entry=match??(await client.query<SavedConflict>(`INSERT INTO file_sync_conflicts
      (id,sync_id,path_key,path,kind,left_ref,right_ref,filename) VALUES($1,$2,$3,$4,$5,$6,$7,$8)
      ON CONFLICT(sync_id,path_key,left_ref,right_ref) DO UPDATE SET resolved_at=NULL
      RETURNING id,path,left_ref AS "leftRef",right_ref AS "rightRef",
        left_saved AS "leftSaved",right_saved AS "rightSaved"`,
    [randomUUID(),id,pathKey(path),path,kind,leftRef,rightRef,path.split('/').at(-1)])).rows[0]!;
    for (const [index,value] of [left,right].entries()) {
      if (value.type!=='file'||(index===0?entry.leftSaved:entry.rightSaved)) continue;
      const side=sides[index]!;
      await this.host.json(side.node,'/bidirectional-sync/snapshot',
        {id:entry.id,source:side.folder,path,ref:value.ref},{signal,timeout:120_000});
      const column=index===0?'left_saved':'right_saved';
      await client.query(`UPDATE file_sync_conflicts SET ${column}=true WHERE id=$1`,[entry.id]);
    }
  }

  private async version(client:PoolClient,id:string,path:string,file:Extract<SyncEntry,{type:'file'}>,
    side:Side,index:0|1,signal:AbortSignal,equivalent?:string) {
    const leftRef=index===0?file.ref:equivalent??'missing';
    const rightRef=index===1?file.ref:equivalent??'missing';
    const {rows:[saved]}=await client.query<SavedConflict>(`INSERT INTO file_sync_conflicts
      (id,sync_id,path_key,path,kind,left_ref,right_ref,filename,resolved_at)
      VALUES($1,$2,$3,$4,'sync-version',$5,$6,$7,now())
      ON CONFLICT(sync_id,path_key,left_ref,right_ref) DO UPDATE SET path=EXCLUDED.path
      RETURNING id,left_saved AS "leftSaved",right_saved AS "rightSaved"`,
    [randomUUID(),id,pathKey(path),path,leftRef,rightRef,path.split('/').at(-1)]);
    if (!(index===0?saved!.leftSaved:saved!.rightSaved)) {
      await this.host.json(side.node,'/bidirectional-sync/snapshot',
        {id:saved!.id,source:side.folder,path,ref:file.ref},{signal,timeout:120_000});
      const column=index===0?'left_saved':'right_saved';
      await client.query(`UPDATE file_sync_conflicts SET ${column}=true WHERE id=$1`,[saved!.id]);
    }
    return saved!.id;
  }

  async run(client:PoolClient,id:string,left:Side,right:Side,signal:AbortSignal,active:()=>Promise<boolean>) {
    const sides:[Side,Side]=[left,right];
    const options={signal,limit:SYNC_MANIFEST_LIMIT};
    await Promise.all(sides.map(side=>this.host.json(side.node,'/sync-versions/ready',undefined,{signal})));
    const manifests=await Promise.all(sides.map(async side=>
      syncManifest.parse(await this.host.json(side.node,'/folder-sync/manifest?'+new URLSearchParams(side.folder),undefined,options))));
    if (!await active()) return null;
    const [leftEntries,rightEntries]=manifests.map(manifest=>new Map(manifest.entries.map(entry=>[entry.path,entry]))) as
      [Map<string,SyncEntry>,Map<string,SyncEntry>];
    const {rows:protectedPaths}=await client.query<{path:string;copyPath:string|null}>(`SELECT path,
      resolution_copy_path AS "copyPath" FROM file_sync_conflicts WHERE sync_id=$1
      AND resolution_state IN ('queued','running','retry')
      UNION ALL SELECT c.path,NULL FROM file_sync_restores r JOIN file_sync_conflicts c ON c.id=r.conflict_id
      WHERE r.sync_id=$1 AND r.state IN ('queued','running','retry')`,[id]);
    const reserved=new Set(protectedPaths.flatMap(item=>item.copyPath?[item.path,item.copyPath]:[item.path]));
    const paths=[...new Set([...leftEntries.keys(),...rightEntries.keys(),...reserved])];
    const mismatched=new Set(paths.filter(path=>{
      const a=leftEntries.get(path),b=rightEntries.get(path);
      return a&&b&&a.type!==b.type;
    }));
    function blocked(path:string) {
      for (let slash=path.lastIndexOf('/');slash>=0;slash=path.lastIndexOf('/',slash-1)) {
        if (mismatched.has(path.slice(0,slash))||reserved.has(path.slice(0,slash))) return true;
      }
      return false;
    }
    const dirs:[string[],string[]]=[[],[]];
    for (const path of paths) {
      if (reserved.has(path)||blocked(path)||mismatched.has(path)) continue;
      const a=leftEntries.get(path),b=rightEntries.get(path);
      if (a?.type==='directory'&&!b) dirs[1].push(path);
      if (b?.type==='directory'&&!a) dirs[0].push(path);
    }
    await Promise.all(sides.map((side,index)=>{
      const payload={id,destination:side.folder,dirs:dirs[index]!};
      if (Buffer.byteLength(JSON.stringify(payload))>SYNC_MANIFEST_LIMIT)
        throw new RuleError('Danh sách thư mục quá lớn. Hãy chọn các thư mục con.',422);
      return this.host.json(side.node,'/bidirectional-sync/bind',payload,options);
    }));

    const {rows:states}=await client.query<ArchivedBaseline&{path:string}>(`SELECT b.path,b.left_ref AS "leftRef",
      b.right_ref AS "rightRef",c.id AS "versionId" FROM file_sync_baselines b
      LEFT JOIN file_sync_conflicts c ON c.id=b.version_id
        AND ((c.left_saved AND c.left_ref=b.left_ref) OR (c.right_saved AND c.right_ref=b.right_ref))
      WHERE b.sync_id=$1`,[id]);
    const {rows:unresolved}=await client.query<SavedConflict>(`SELECT DISTINCT ON(path) id,path,left_ref AS "leftRef",
      right_ref AS "rightRef",left_saved AS "leftSaved",right_saved AS "rightSaved" FROM file_sync_conflicts
      WHERE sync_id=$1 AND resolved_at IS NULL ORDER BY path,created_at DESC,id DESC`,[id]);
    const baselines=new Map(states.map(value=>[value.path,value]));
    const conflicts=new Map(unresolved.map(value=>[value.path,value]));
    let files=0,bytes=0n;

    for (const path of paths) {
      signal.throwIfAborted();
      if (reserved.has(path)||blocked(path)) continue;
      const a:Version=leftEntries.get(path),b:Version=rightEntries.get(path);
      const known=conflicts.get(path);
      if (a&&b&&a.type!==b.type) {
        if (!await active()) return null;
        await this.conflict(client,id,path,a,b,known,sides,signal);
        continue;
      }
      if (a?.type==='directory'||b?.type==='directory') {
        if (known) await client.query('UPDATE file_sync_conflicts SET resolved_at=now() WHERE sync_id=$1 AND path=$2 AND resolved_at IS NULL',[id,path]);
        continue;
      }
      const prior=baselines.get(path);
      const decision=compareSyncVersions(a?.ref,b?.ref,prior,Boolean(known));
      if (decision==='skip'&&prior?.versionId) continue;
      if (!await active()) return null;
      let leftRef=a?.ref,rightRef=b?.ref;
      let versionId:string;
      if ((decision==='compare'||decision==='skip')&&a&&b) {
        if (decision==='compare') {
          if (known?.leftRef===a.ref&&known.rightRef===b.ref) {
            await this.conflict(client,id,path,a,b,known,sides,signal);
            continue;
          }
          const hashes=a.size===b.size?await Promise.all([
            this.host.hashVersion(left.node,left.folder,a,signal),this.host.hashVersion(right.node,right.folder,b,signal),
          ]):[];
          if (hashes.length===0||hashes[0]!==hashes[1]) {
            await this.conflict(client,id,path,a,b,known,sides,signal);
            continue;
          }
        }
        versionId=await this.version(client,id,path,a,left,0,signal,b.ref);
      } else {
        const index=decision==='left'?0:1;
        const from=sides[index],to=sides[index===0?1:0];
        const file=decision==='left'?a:b;
        if (!file) continue;
        const replaced=decision==='left'?b:a;
        if (!prior?.versionId&&replaced) await this.version(client,id,path,replaced,to,index===0?1:0,signal);
        const priorRef=index===0?prior?.leftRef:prior?.rightRef;
        versionId=(priorRef===file.ref?prior?.versionId:null)??await this.version(client,id,path,file,from,index,signal);
        const installed=fileRef.parse(await this.host.exchange(from.node,to.node,id,from.folder,file,
          decision==='left'?rightRef:leftRef,signal));
        if (decision==='left') rightRef=installed.ref;
        else leftRef=installed.ref;
        files++;
        bytes+=BigInt(file.size);
      }
      await client.query(`INSERT INTO file_sync_baselines(sync_id,path_key,path,left_ref,right_ref,version_id)
        VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(sync_id,path_key) DO UPDATE SET
        left_ref=EXCLUDED.left_ref,right_ref=EXCLUDED.right_ref,version_id=EXCLUDED.version_id`,
      [id,pathKey(path),path,leftRef,rightRef,versionId]);
      if (known) await client.query('UPDATE file_sync_conflicts SET resolved_at=now() WHERE sync_id=$1 AND path=$2 AND resolved_at IS NULL',[id,path]);
    }
    await client.query('DELETE FROM file_sync_baselines WHERE sync_id=$1 AND NOT(path=ANY($2::text[]))',[id,paths]);
    await client.query(`UPDATE file_sync_conflicts SET resolved_at=now()
      WHERE sync_id=$1 AND resolved_at IS NULL AND NOT(path=ANY($2::text[]))`,[id,paths]);
    return {files,bytes:bytes.toString(),skipped:manifests.reduce((count,manifest)=>count+manifest.skipped,0)};
  }
}
