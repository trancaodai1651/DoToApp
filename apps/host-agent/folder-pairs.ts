import { createHash } from 'node:crypto';
import { constants,type BigIntStats } from 'node:fs';
import { link,lstat,open,readFile,rename,unlink } from 'node:fs/promises';
import { dirname,join } from 'node:path';
import type { Readable } from 'node:stream';
import { syncFolderAnchor,type SyncEntry,type SyncFolderAnchor } from '../../packages/contracts/host-ops.js';
import { type FolderReplicas,receiveReplica,replicaSpace,writeReplicaState } from './folder-replicas.js';
import { HostFault,objectRef,type RootRecovery,type Storage } from './storage.js';

type FileState={source:string;destination:string};

function conflict(path:string) {
  return new HostFault('Tệp đích đã có nội dung khác hoặc đã được chỉnh sửa: '+path.slice(0,190),409);
}

async function currentFile(target:string,path:string) {
  const info=await lstat(target,{bigint:true}).catch(error=>{
    if (error.code==='ENOENT') return undefined;
    throw error;
  });
  if (info&&(!info.isFile()||info.nlink!==1n)) throw conflict(path);
  return info;
}

function fileStateFile(state:string,path:string) {
  return join(state,createHash('sha256').update(path).digest('hex')+'.json');
}

async function fileState(path:string):Promise<FileState|undefined> {
  try {return JSON.parse(await readFile(path,'utf8')) as FileState;}
  catch(error) {
    if (!(error instanceof Error&&'code' in error&&error.code==='ENOENT')) throw error;
    return undefined;
  }
}

async function digest(path:string,expected:BigIntStats) {
  const handle=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try {
    const before=await handle.stat({bigint:true});
    if (objectRef(before)!==objectRef(expected)||!before.isFile()||before.nlink!==1n)
      throw new HostFault('Tệp đích đã đổi trong lúc kiểm tra.',409);
    const hash=createHash('sha256');
    for await(const piece of handle.createReadStream({autoClose:false})) hash.update(piece);
    if (objectRef(await handle.stat({bigint:true}))!==objectRef(expected))
      throw new HostFault('Tệp đích đã đổi trong lúc kiểm tra.',409);
    return hash.digest('hex');
  } finally {await handle.close();}
}

export class FolderPairs {
  constructor(private readonly storage:Storage,private readonly replicas:FolderReplicas) {}

  async recoverRoot(id:string,folder:SyncFolderAnchor,recover:boolean) {
    const path=join(await this.replicas.pairState(id),'root-recovery.json');
    const receipt=await readFile(path,'utf8').then(value=>JSON.parse(value) as RootRecovery).catch(error=>{
      if (error.code==='ENOENT') return undefined;
      throw error;
    });
    return recover?this.storage.recoverSyncRoot(folder,receipt,entry=>writeReplicaState(path,entry)):
      this.storage.inspectSyncRoot(folder,receipt).then(state=>({ref:state.ref}));
  }

  async plan(id:string,destination:SyncFolderAnchor,entries:SyncEntry[]) {
    return this.storage.withPairDestination(destination,async target=>{
      const state=await this.replicas.pairState(id);
      const missing:number[]=[];
      let bytes=0n;
      for (const [index,entry] of entries.entries()) {
        const path=await target.entry(entry.path,entry.type==='directory');
        if (entry.type==='directory') continue;
        const local=await currentFile(path,entry.path);
        const previous=await fileState(fileStateFile(state,entry.path));
        if (local&&previous?.destination===objectRef(local)&&previous.source===entry.ref) continue;
        if (local&&local.size!==BigInt(entry.size)&&previous?.destination!==objectRef(local))
          throw conflict(entry.path);
        missing.push(index);
        bytes+=BigInt(entry.size);
      }
      await replicaSpace(target.path,bytes);
      await target.confirm();
      await writeReplicaState(join(state,'binding.json'),destination);
      return {missing};
    });
  }

  async upload(id:string,path:string,sourceRef:string,stream:Readable,size:number) {
    if (!Number.isSafeInteger(size)||size<0) throw new HostFault('Kích thước tệp đồng bộ không hợp lệ.',400);
    const state=await this.replicas.pairState(id);
    const destination=syncFolderAnchor.parse(JSON.parse(await readFile(join(state,'binding.json'),'utf8')));
    return this.storage.withPairDestination(destination,async scope=>{
      const target=await scope.entry(path);
      const metadata=fileStateFile(state,path);
      const current=await currentFile(target,path);
      const previous=await fileState(metadata);
      const managed=current&&previous?.destination===objectRef(current);
      if (current&&!managed&&current.size!==BigInt(size)) throw conflict(path);
      await receiveReplica(dirname(target),stream,size,async temporary=>{
        const incoming=await lstat(temporary,{bigint:true});
        if (current&&!managed&&await digest(target,current)!==await digest(temporary,incoming)) throw conflict(path);
        await scope.confirm();
        if (await scope.entry(path)!==target) throw conflict(path);
        const actual=await currentFile(target,path);
        if ((actual&&objectRef(actual))!==(current&&objectRef(current))) throw conflict(path);
        if (managed) {
          await rename(temporary,target);
        } else if (!current) {
          await link(temporary,target);
          await unlink(temporary);
        }
        const installed=await currentFile(target,path);
        const expected=current&&!managed?current:incoming;
        if (!installed||installed.dev!==expected.dev||installed.ino!==expected.ino||
            installed.size!==expected.size||installed.mtimeNs!==expected.mtimeNs) throw conflict(path);
        await writeReplicaState(metadata,{source:sourceRef,destination:objectRef(installed)});
      });
      return {ok:true};
    });
  }

  async bind(id:string,destination:SyncFolderAnchor,dirs:string[]) {
    return this.storage.withPairDestination(destination,async scope=>{
      await replicaSpace(scope.path,0n);
      for (const dir of dirs) await scope.entry(dir,true);
      await scope.confirm();
      const state=await this.replicas.pairState(id);
      await writeReplicaState(join(state,'two-way.json'),destination);
      return {ok:true};
    });
  }

  async exchange(id:string,path:string,expected:string|undefined,stream:Readable,size:number) {
    const state=await this.replicas.pairState(id);
    const destination=syncFolderAnchor.parse(JSON.parse(await readFile(join(state,'two-way.json'),'utf8')));
    return this.storage.withPairDestination(destination,async scope=>{
      const target=await scope.entry(path);
      async function check() {
        const actual=await currentFile(target,path);
        if ((actual&&objectRef(actual))!==expected) throw conflict(path);
      }
      await check();
      return receiveReplica(dirname(target),stream,size,async temporary=>{
        const incoming=await lstat(temporary,{bigint:true});
        await scope.confirm();
        if (await scope.entry(path)!==target) throw conflict(path);
        await check();
        if (expected) await rename(temporary,target);
        else {await link(temporary,target);await unlink(temporary);}
        const installed=await currentFile(target,path);
        if (!installed||installed.dev!==incoming.dev||installed.ino!==incoming.ino||
            installed.size!==incoming.size||installed.mtimeNs!==incoming.mtimeNs) throw conflict(path);
        return {ref:objectRef(installed)};
      });
    });
  }
}
