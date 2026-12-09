import { createHash,randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { link,lstat,mkdir,readFile,realpath,rename,statfs,unlink,writeFile } from 'node:fs/promises';
import { dirname,join } from 'node:path';
import { Transform,type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { SyncEntry } from '../../packages/contracts/host-ops.js';
import { HostFault } from './storage.js';

const stateName='.dotoapp-sync-state';
const reserve=5n*1024n**3n;
const stat=(path:string)=>lstat(path).catch(error=>{
  if (error.code==='ENOENT') return undefined;
  throw error;
});
const fingerprint=(entry:Extract<SyncEntry,{type:'file'}>)=>
  createHash('sha256').update(entry.ref).digest('hex');

export async function replicaSpace(path:string,bytes:bigint) {
  const {bsize,bavail}=await statfs(path,{bigint:true});
  if (bsize*bavail<bytes+reserve) throw new HostFault('Máy đích cần giữ trống ít nhất 5 GiB sau khi đồng bộ.',507);
}

export async function receiveReplica<T>(folder:string,stream:Readable,length:number,commit:(file:string)=>Promise<T>) {
  if (!Number.isSafeInteger(length)||length<0) throw new HostFault('Kích thước tệp đồng bộ không hợp lệ.',400);
  await replicaSpace(folder,BigInt(length));
  const temporary=join(folder,'.dotoapp-sync-'+randomUUID());
  let bytes=0;
  const limit=new Transform({transform(chunk:Buffer,_encoding,done){
    bytes+=chunk.length;
    if (bytes>length) {done(new HostFault('Kích thước tệp đồng bộ đã đổi.',409));return;}
    done(null,chunk);
  }});
  try {
    await pipeline(stream,limit,createWriteStream(temporary,{flags:'wx',mode:0o600}));
    if (bytes!==length) throw new HostFault('Chưa nhận đủ dữ liệu đồng bộ.',409);
    return await commit(temporary);
  } finally {
    await unlink(temporary).catch(()=>undefined);
  }
}

export async function writeReplicaState(target:string,state:unknown) {
  const temporary=join(dirname(target),'.dotoapp-sync-'+randomUUID());
  try {
    await writeFile(temporary,JSON.stringify(state),{flag:'wx',mode:0o600});
    await rename(temporary,target);
  } finally {
    await unlink(temporary).catch(()=>undefined);
  }
}

export class FolderReplicas {
  constructor(private readonly root?:string) {}

  private async ready() {
    if (!this.root) throw new HostFault('Máy đích chưa có vùng bản sao thư mục.',503);
    const info=await lstat(this.root);
    if (!info.isDirectory()||info.uid!==process.getuid?.()||(info.mode&0o077)!==0||
        await realpath(this.root)!==this.root)
      throw new HostFault('Vùng bản sao đích cần do agent sở hữu và có quyền 0700.',503);
    return this.root;
  }

  private async directory(path:string) {
    try {await mkdir(path,{mode:0o700});} catch(error) {
      if (!(error instanceof Error&&'code' in error&&error.code==='EEXIST')) throw error;
    }
    const info=await lstat(path);
    if (!info.isDirectory()||info.uid!==process.getuid?.()||(info.mode&0o022)!==0)
      throw new HostFault('Bản sao có tệp trùng tên với thư mục nguồn.',409);
  }

  private async job(id:string) {
    const path=join(await this.ready(),id);
    await this.directory(path);
    return path;
  }

  async pairState(id:string) {
    const folder=join(await this.ready(),'.dotoapp-pairs');
    await this.directory(folder);
    const path=join(folder,id);
    await this.directory(path);
    return path;
  }

  private async target(base:string,path:string) {
    const parts=path.split('/');
    let parent=base;
    for (const part of parts.slice(0,-1)) {
      parent=join(parent,part);
      await this.directory(parent);
    }
    return join(parent,parts.at(-1)!);
  }

  async plan(id:string,entries:SyncEntry[]) {
    const base=await this.job(id);
    const file=join(base,stateName);
    const info=await stat(file);
    const previous=info?.isFile()&&info.nlink===1?new Map<string,string>(JSON.parse(await readFile(file,'utf8'))):new Map<string,string>();
    const missing:number[]=[];
    let bytes=0n;
    for (const [index,entry] of entries.entries()) {
      const target=await this.target(base,entry.path);
      if (entry.type==='directory') {
        await this.directory(target);
        continue;
      }
      const current=await stat(target);
      if (current&&(!current.isFile()||current.nlink!==1))
        throw new HostFault('Bản sao có thư mục hoặc liên kết trùng tên với tệp nguồn.',409);
      if (current?.size===entry.size&&previous.get(entry.path)===fingerprint(entry)) continue;
      bytes+=BigInt(entry.size);
      missing.push(index);
    }
    await replicaSpace(base,bytes);
    return {missing};
  }

  async upload(id:string,path:string,stream:Readable,length:number) {
    const target=await this.target(await this.job(id),path);
    const current=await stat(target);
    if (current&&(!current.isFile()||current.nlink!==1)) throw new HostFault('Đích đồng bộ không phải tệp thường.',409);
    await receiveReplica(dirname(target),stream,length,temporary=>rename(temporary,target));
    return {ok:true};
  }

  async finish(id:string,entries:SyncEntry[]) {
    const base=await this.job(id);
    const state=entries.flatMap(entry=>entry.type==='file'?[[entry.path,fingerprint(entry)]]:[]);
    await writeReplicaState(join(base,stateName),state);
    return {ok:true};
  }

  async snapshot(id:string,name:string,stream:Readable,length:number,verify:()=>Promise<void>) {
    const base=await this.job(id);
    const target=join(base,name);
    const saved=await stat(target);
    if (saved) {
      if (!saved.isFile()||saved.nlink!==1||saved.size!==length)
        throw new HostFault('Bản lưu xung đột có nội dung không hợp lệ.',409);
      return {ok:true};
    }
    await receiveReplica(base,stream,length,async temporary=>{
      await verify();
      await link(temporary,target);
    });
    return {ok:true};
  }
}
