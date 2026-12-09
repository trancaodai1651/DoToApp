import { constants, createWriteStream,type BigIntStats } from 'node:fs';
import { access, chmod, cp, link, lstat, mkdir, mkdtemp, open, opendir, readFile, realpath, rename, rm, rmdir, statfs, unlink, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { basename, dirname, join, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Transform, Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileName,filePath,location,MAX_FILE_BYTES,type FileMutation,type Location,type StorageEntry,type SyncEntry,type SyncFolderAnchor } from '../../packages/contracts/host-ops.js';
import { diskMounted,diskNavigationBoundary,diskNestedMount,diskPathAllowed,mounts,type DiskVolume } from './disks.js';

export class HostFault extends Error {
  constructor(message:string, readonly status=400) { super(message); }
}

export type ExportedRoot={id:string;label:string;path:string;writable:boolean;kind?:'local'|'replica'|'smb'|'webdav'|'disk';mountId?:string;volume?:DiskVolume};
export type FileRef={type:'file'|'directory';name:string;ref:string;size:number;rootKind:string};
const trashName='.dotoapp-trash';
const missing=(error:unknown)=>error instanceof Error&&'code' in error&&error.code==='ENOENT';
const exec=promisify(execFile);
export function objectRef(info:BigIntStats) {
  return [info.dev,info.ino,info.birthtimeNs,...(info.isDirectory()?[]:[info.size,info.ctimeNs,info.mtimeNs])].join(':');
}

export type PairDestination={
  path:string;
  entry:(relative:string,createDirectory?:boolean)=>Promise<string>;
  confirm:()=>Promise<void>;
};
export type RootRecovery={path:string;previous:string;ref:string;stage:string};

export class Storage {
  private serial:Promise<unknown>=Promise.resolve();
  private diskRoots:ExportedRoot[]=[];

  constructor(private readonly roots:ExportedRoot[]) {}

  setVolumes(volumes:DiskVolume[]) {
    this.diskRoots=volumes.map(volume=>({
      id:volume.id,label:volume.system?'Phân vùng chính · Dữ liệu':volume.mount,path:volume.mount,
      kind:'disk',volume,writable:true,
    }));
  }

  private rootsAndVolumes() {
    return [...this.roots,...this.diskRoots];
  }

  private alias(root:ExportedRoot,path:string) {
    return root.volume?this.roots.find(item=>item.path===path):undefined;
  }

  private volumeAccess(root:ExportedRoot,path:string,points:Awaited<ReturnType<typeof mounts>>) {
    return !root.volume||(diskPathAllowed(root.volume,path)&&!diskNestedMount(root.volume,path,points));
  }

  private async mounted(root:ExportedRoot) {
    if (root.volume) return diskMounted(root.volume,await mounts());
    if (root.kind!=='smb'&&root.kind!=='webdav') return true;
    const {stdout}=await exec('/usr/bin/findmnt',['-rn','--mountpoint',root.path,'-o','FSTYPE'],{timeout:3000})
      .catch(()=>({stdout:''}));
    return /^(fuse\.rclone|cifs|smb3|fuse\.davfs|davfs)$/m.test(stdout.trim());
  }

  async exports() {
    return Promise.all(this.rootsAndVolumes().map(async root=>{
      const {id,label,path,writable,kind='local'}=root;
      const online=await this.mounted(root);
      const empty={bsize:0,bavail:0,blocks:0};
      const {bsize,bavail,blocks}=online?await statfs(path).catch(()=>empty):empty;
      return {id,label,writable,kind,online,mountable:Boolean(root.mountId),capacity:bsize*blocks,available:bsize*bavail,
        mount:root.volume?.mount,device:root.volume?.device};
    }));
  }

  private root(id:string,writable=false) {
    const root=this.rootsAndVolumes().find(item=>item.id===id);
    if (!root) throw new HostFault('Không tìm thấy thư mục chia sẻ.',404);
    if (writable&&!root.writable) throw new HostFault('Thư mục chia sẻ chỉ đọc.',403);
    return root;
  }

  mountUnit(id:string) {
    const root=this.root(id);
    if ((root.kind!=='smb'&&root.kind!=='webdav')||!root.mountId)
      throw new HostFault('Nguồn này không có cấu hình gắn từ xa.',403);
    return 'dotoapp-remote@'+root.mountId+'.service';
  }

  private async resolve(value:Location,{newEntry=false,writable=false}={}) {
    const root=this.root(value.root,writable);
    if (!await this.mounted(root)) throw new HostFault('Nguồn lưu trữ chưa được gắn.',503);
    const base=await realpath(root.path);
    if (root.volume&&base!==root.path) throw new HostFault('Điểm gắn đã thay đổi.',409);
    const points=root.volume?await mounts():[];
    const assertVisible=(path:string)=>{
      if (this.alias(root,path)) throw new HostFault('Mở mục này từ vùng chia sẻ tương ứng.',403);
      if (!this.volumeAccess(root,path,points)) throw new HostFault('Vị trí nằm trong vùng được bảo vệ hoặc trên phân vùng khác.',403);
    };
    let current=base;
    const parts=value.path?value.path.split('/'):[];
    if (newEntry) parts.pop();
    for (const part of parts) {
      current=join(current,part);
      assertVisible(current);
      const info=await lstat(current);
      if (info.isSymbolicLink()||(!info.isDirectory()&&(!info.isFile()||info.nlink!==1)))
        throw new HostFault('Chỉ hỗ trợ thư mục và tệp thường trong vùng chia sẻ.',403);
    }
    if (!newEntry) {
      if (writable&&root.volume&&diskNavigationBoundary(root.volume,current))
        throw new HostFault('Thay đổi từng mục dữ liệu bên trong thư mục này.',403);
      return current;
    }
    if (!value.path||!(await lstat(current)).isDirectory()) throw new HostFault('Cần chọn thư mục đích hợp lệ.');
    const destination=join(current,basename(value.path));
    assertVisible(destination);
    try {
      await lstat(destination);
      throw new HostFault('Đã có mục ở vị trí này.',409);
    } catch(error) {
      if (!missing(error)) throw error;
    }
    return destination;
  }

  async list(value:Location & {q?:string;offset?:number;recursive?:'0'|'1'}) {
    const root=this.root(value.root);
    const points=root.volume?await mounts():[];
    const folder=await this.resolve(value);
    const writable=root.writable&&await access(folder,constants.W_OK|constants.X_OK).then(()=>true,()=>false);
    const entries:StorageEntry[]=[];
    let scanned=0;
    let truncated=false;
    const offset=value.offset??0;
    let matching=0;
    const needle=value.q?.normalize('NFC').toLocaleLowerCase('vi');
    const queue=[{disk:folder,path:value.path}];
    for (let index=0;index<queue.length&&entries.length<201;index++) {
      const current=queue[index]!;
      const directory=await opendir(current.disk).catch(error=>{if (index===0) throw error;return null;});
      if (!directory) continue;
      for await (const entry of directory) {
        if (++scanned>20_000) {truncated=true;break;}
        if (!fileName.safeParse(entry.name).success||(!entry.isDirectory()&&!entry.isFile())) continue;
        const disk=join(current.disk,entry.name);
        const virtual=current.path?current.path+'/'+entry.name:entry.name;
        const linked=this.alias(root,disk);
        if (!linked&&!this.volumeAccess(root,disk,points)) continue;
        const stat=await lstat(disk).catch(()=>undefined);
        if (!stat||(!stat.isDirectory()&&(!stat.isFile()||stat.nlink!==1))) continue;
        if (!linked&&needle&&stat.isDirectory()&&value.recursive==='1'&&virtual.length<1500&&!stat.isSymbolicLink()) {
          queue.push({disk,path:virtual});
        }
        if (needle&&!entry.name.normalize('NFC').toLocaleLowerCase('vi').includes(needle)) continue;
        if (matching++<offset) continue;
        entries.push({
          name:entry.name,path:virtual,type:stat.isDirectory()?'directory':'file',
          size:stat.size,modifiedAt:stat.mtime.toISOString(),mode:(stat.mode&0o777).toString(8).padStart(3,'0'),
          linkedRoot:linked?.id,
        });
        if (entries.length===201) break;
      }
      if (truncated) break;
    }
    const more=entries.length===201;
    if (more) entries.pop();
    entries.sort((left,right)=>left.type===right.type?left.name.localeCompare(right.name,'vi'):left.type==='directory'?-1:1);
    const syncable=this.syncEligible(root,folder);
    return {entries,scanned,truncated,writable,syncable,syncDestination:syncable&&writable,nextOffset:more?offset+entries.length:null};
  }

  private locked<T>(operation:()=>Promise<T>) {
    const result=this.serial.then(operation);
    this.serial=result.catch(()=>undefined);
    return result;
  }

  async download(value:Location,expected?:string,seal=false) {
    const path=await this.resolve(value);
    const handle=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
    try {
      const stat=await handle.stat({bigint:true});
      if (!stat.isFile()||stat.nlink!==1n) throw new HostFault('Chỉ tải xuống tệp thường.');
      if (expected&&objectRef(stat)!==expected) throw new HostFault('Tệp trong liên kết đã đổi.',410);
      const stream=handle.createReadStream({autoClose:!seal});
      if (!seal) return {name:basename(path),size:Number(stat.size),stream};
      // Withhold the last chunk until the open file still matches the manifest.
      const verified=Readable.from((async function*(){
        try {
          let tail:Buffer|undefined;
          for await (const chunk of stream) {
            if (tail) yield tail;
            tail=chunk;
          }
          if (objectRef(await handle.stat({bigint:true}))!==objectRef(stat))
            throw new HostFault('Tệp nguồn đang thay đổi.',409);
          if (tail) yield tail;
        } finally {stream.destroy();await handle.close();}
      })(),{objectMode:false});
      verified.once('close',()=>{stream.destroy();void handle.close().catch(()=>undefined);});
      return {name:basename(path),size:Number(stat.size),stream:verified};
    } catch(error) {
      await handle.close();
      throw error;
    }
  }

  async object(value:Location):Promise<FileRef> {
    const path=await this.resolve(value);
    const info=await lstat(path,{bigint:true});
    const directory=info.isDirectory();
    if (!directory&&(!info.isFile()||info.nlink!==1n)) throw new HostFault('Mục không hỗ trợ chia sẻ.',403);
    const root=this.root(value.root);
    return {type:directory?'directory':'file',name:value.path?basename(path):root.label,
      ref:objectRef(info),size:Number(info.size),rootKind:root.kind??'local'};
  }

  private syncEligible(root:ExportedRoot,path:string) {
    return root.volume?!diskNavigationBoundary(root.volume,path):root.writable&&(!root.kind||root.kind==='local');
  }

  private syncPathAllowed(root:ExportedRoot,path:string,points:Awaited<ReturnType<typeof mounts>>) {
    const volume=root.volume??{mount:root.path,system:false,home:''};
    return diskPathAllowed(volume,path)&&!diskNestedMount(volume,path,points)&&!this.alias(root,path);
  }

  private async syncFolder(value:Location,writable=false) {
    const root=this.root(value.root,writable);
    const path=await this.resolve(value);
    const points=await mounts();
    if (!this.syncEligible(root,path)||!this.syncPathAllowed(root,path,points)||await realpath(path)!==path)
      throw new HostFault('Chọn thư mục dữ liệu trên ổ hoặc trong vùng chia sẻ cục bộ có quyền ghi.',403);
    const info=await lstat(path,{bigint:true});
    if (!info.isDirectory()) throw new HostFault('Chỉ đồng bộ thư mục.',400);
    if (writable) await access(path,constants.R_OK|constants.W_OK|constants.X_OK);
    return {root,path,ref:objectRef(info),points};
  }

  async syncReference(value:Location,writable=false) {
    const {ref,path}=await this.syncFolder(value,writable);
    return {ref,scope:path};
  }

  async inspectSyncRoot(value:SyncFolderAnchor,receipt?:RootRecovery) {
    const root=this.root(value.root,true);
    if (!await this.mounted(root)) throw new HostFault('Ổ của cặp đang ngoại tuyến.',503);
    const points=await mounts();
    const path=join(root.path,value.path);
    if (!this.syncEligible(root,path)||!this.syncPathAllowed(root,path,points))
      throw new HostFault('Đường dẫn gốc nằm ngoài vùng được phép.',403);
    const device=value.ref.split(':')[0];
    const parts=value.path?value.path.split('/'):[];
    let current=root.path;
    for (let index=0;index<=parts.length;index++) {
      if (index) current=join(current,parts[index-1]!);
      const info=await lstat(current,{bigint:true}).catch(error=>{if(missing(error))return undefined;throw error;});
      if (!info&&index>0) {
        await access(dirname(current),constants.W_OK|constants.X_OK);
        return {root,path,points,missing:parts.slice(index-1),parent:dirname(current),ref:null};
      }
      if (!info||!info.isDirectory()||info.dev.toString()!==device||!this.syncPathAllowed(root,current,points)||
          await realpath(current)!==current)
        throw new HostFault('Vùng lưu trữ, thư mục cha hoặc đường dẫn gốc của cặp đã thay đổi.',409);
      if (index===parts.length) {
        const ref=objectRef(info);
        if (ref!==value.ref&&!(receipt?.path===path&&receipt.previous===value.ref&&receipt.ref===ref))
          throw new HostFault('Thư mục của cặp đã đổi. Tên gốc đang được một thư mục khác sử dụng.',409);
        return {root,path,points,missing:[],parent:dirname(path),ref};
      }
    }
    throw new HostFault('Không thể xác minh thư mục gốc.',409);
  }

  recoverSyncRoot(value:SyncFolderAnchor,receipt:RootRecovery|undefined,save:(entry:RootRecovery)=>Promise<void>) {
    return this.locked(async()=>{
      const state=await this.inspectSyncRoot(value,receipt);
      if (state.ref) return {ref:state.ref};
      const parent=dirname(state.path);
      let current=state.parent;
      for (const name of state.missing.slice(0,-1)) {
        current=join(current,name);
        if (!this.syncPathAllowed(state.root,current,state.points)) throw new HostFault('Thư mục cha nằm ngoài vùng được phép.',403);
        await mkdir(current,{mode:0o700}).catch(error=>{if(error.code!=='EEXIST')throw error;});
        if (!(await lstat(current)).isDirectory()||await realpath(current)!==current)
          throw new HostFault('Thư mục cha đã thay đổi.',409);
      }
      const latest=await this.inspectSyncRoot(value,receipt);
      if (latest.ref) return {ref:latest.ref};
      if (latest.parent!==parent) throw new HostFault('Chưa xác minh được thư mục cha.',409);
      const stage=receipt?.stage??await mkdtemp(join(parent,'.dotoapp-root-'));
      if (dirname(stage)!==parent||!basename(stage).startsWith('.dotoapp-root-'))
        throw new HostFault('Biên nhận dựng lại thư mục không hợp lệ.',409);
      let marked=Boolean(receipt);
      try {
        const stat=await lstat(stage,{bigint:true});
        const ref=objectRef(stat);
        if (!stat.isDirectory()||stat.dev.toString()!==value.ref.split(':')[0]||
            (receipt&&(receipt.path!==state.path||receipt.previous!==value.ref||receipt.ref!==ref)))
          throw new HostFault('Thư mục tạm không khớp yêu cầu khôi phục.',409);
        if (!receipt) await save({path:state.path,previous:value.ref,ref,stage});
        marked=true;
        await exec('/usr/bin/mv',['-nT','--',stage,state.path],{timeout:10_000});
        const installed=await this.inspectSyncRoot(value,{path:state.path,previous:value.ref,ref,stage});
        if (installed.ref!==ref) throw new HostFault('Chưa xác minh được thư mục vừa tạo.',409);
        return {ref};
      } finally {
        if (!marked) await rmdir(stage).catch(()=>undefined);
      }
    });
  }

  async missingVersionPaths(value:SyncFolderAnchor,paths:string[]) {
    const rootState=await this.inspectSyncRoot(value);
    if (!rootState.ref)
      return {absent:paths.filter(path=>filePath.safeParse([value.path,path].filter(Boolean).join('/')).success&&
        this.syncPathAllowed(rootState.root,join(rootState.path,path),rootState.points)),rootMissing:true};
    const selected=async()=>{
      const folder=await this.syncFolder({root:value.root,path:value.path});
      if (folder.ref!==value.ref) throw new HostFault('Thư mục của cặp đã đổi. Chưa thể kiểm tra tệp đã xóa.',409);
      return folder;
    };
    const folder=await selected();
    const absent:string[]=[];
    for (const path of paths) {
      const full=[value.path,path].filter(Boolean).join('/');
      if (!filePath.safeParse(full).success||!this.syncPathAllowed(folder.root,join(folder.path,path),folder.points)) continue;
      let current=folder.path;
      const parts=path.split('/');
      for (const [index,part] of parts.entries()) {
        current=join(current,part);
        if (!this.syncPathAllowed(folder.root,current,folder.points)) break;
        const info=await lstat(current).catch(error=>{
          if (missing(error)) return undefined;
          throw error;
        });
        if (!info) {
          absent.push(path);
          break;
        }
        if (index<parts.length-1&&!info.isDirectory()) break;
      }
    }
    await selected();
    return {absent,rootMissing:false};
  }

  withPairDestination<T>(value:SyncFolderAnchor,operation:(target:PairDestination)=>Promise<T>) {
    return this.locked(async ()=>{
      const selected=async()=>{
        const folder=await this.syncFolder({root:value.root,path:value.path},true);
        if (folder.ref!==value.ref) throw new HostFault('Thư mục đích đã đổi vị trí hoặc đã được thay thế.',409);
        return folder;
      };
      let folder=await selected();
      return operation({path:folder.path,confirm:async()=>{folder=await selected();},entry:async(relative,createDirectory=false)=>{
        if (!relative||!filePath.safeParse([value.path,relative].filter(Boolean).join('/')).success)
          throw new HostFault('Đường dẫn tệp quá dài hoặc không hợp lệ ở đích.',422);
        const parts=relative.split('/');
        let current=folder.path;
        for (const [index,part] of parts.entries()) {
          current=join(current,part);
          if (!this.syncPathAllowed(folder.root,current,folder.points))
            throw new HostFault('Đích chứa đường dẫn được bảo vệ hoặc điểm gắn khác.',403);
          if (index===parts.length-1&&!createDirectory) break;
          if (createDirectory) await mkdir(current,{mode:0o700}).catch(error=>{if(error.code!=='EEXIST')throw error;});
          if (!(await lstat(current)).isDirectory())
            throw new HostFault('Đích có mục trùng tên với thư mục nguồn.',409);
        }
        return current;
      }});
    });
  }

  async syncManifest(value:Location,ref:string) {
    const source=await this.syncFolder(value);
    if (source.ref!==ref) throw new HostFault('Thư mục nguồn đã đổi vị trí hoặc đã được thay thế.',409);
    const entries:SyncEntry[]=[];
    let visited=0,skipped=0;
    const directories=[{disk:source.path,path:''}];
    while (directories.length) {
      const current=directories.pop()!;
      if (await realpath(current.disk)!==current.disk)
        throw new HostFault('Đường dẫn nguồn đã đổi trong lúc đọc.',409);
      for await (const entry of await opendir(current.disk)) {
        if (++visited>20_000) throw new HostFault('Thư mục vượt 20.000 mục. Hãy chọn các thư mục con.',422);
        const disk=join(current.disk,entry.name);
        const path=current.path?current.path+'/'+entry.name:entry.name;
        if (!filePath.safeParse([value.path,path].filter(Boolean).join('/')).success||
            !this.syncPathAllowed(source.root,disk,source.points)) {
          skipped++;
          continue;
        }
        const info=await lstat(disk,{bigint:true});
        if (info.isDirectory()) {
          entries.push({path,type:'directory'});
          directories.push({disk,path});
        } else if (info.isFile()&&info.nlink===1n) {
          entries.push({path,type:'file',size:Number(info.size),ref:objectRef(info)});
        } else {
          skipped++;
        }
      }
    }
    if ((await this.syncFolder(value)).ref!==ref)
      throw new HostFault('Thư mục nguồn đã đổi trong lúc đọc.',409);
    return {entries,skipped};
  }

  upload(value:Location,stream:Readable,length:number) {
    if (!Number.isSafeInteger(length)||length<0||length>MAX_FILE_BYTES) throw new HostFault('Tệp tải lên tối đa 64 MiB.',413);
    return this.locked(async ()=>{
      const destination=await this.resolve(value,{newEntry:true,writable:true});
      const temp=join(dirname(destination),'.dotoapp-upload-'+randomUUID());
      let received=0;
      const limit=new Transform({transform(chunk:Buffer,_encoding,done){
        received+=chunk.length;
        if (received>length) {done(new HostFault('Kích thước tải lên không khớp.',413)); return;}
        done(null,chunk);
      }});
      try {
        await pipeline(stream,limit,createWriteStream(temp,{flags:'wx',mode:0o600}));
        if (received!==length) throw new HostFault('Chưa nhận đủ dữ liệu.');
        await link(temp,destination);
        return {size:received};
      } finally {
        await unlink(temp).catch(()=>undefined);
      }
    });
  }

  private async trashDirectory(id:string,writable:boolean) {
    const root=this.root(id,writable);
    if (!await this.mounted(root)) throw new HostFault('Nguồn lưu trữ chưa được gắn.',503);
    const base=await realpath(root.path);
    const directory=root.volume?.system?join(root.volume.home,'.dotoapp-disk-trash'):join(base,trashName);
    try { await mkdir(directory,{mode:0o700}); } catch(error) {
      if (!(error&&typeof error==='object'&&'code' in error&&error.code==='EEXIST')) throw error;
    }
    if (!(await lstat(directory)).isDirectory()) throw new HostFault('Thùng rác cần là thư mục thường.',409);
    return directory;
  }

  private async checkTree(source:string,sourceLocation:Location|undefined,target?:{location:Location;path:string}) {
    const from=sourceLocation?this.root(sourceLocation.root):undefined;
    const to=target?this.root(target.location.root):undefined;
    if (!from?.volume&&!to?.volume) return;
    const points=await mounts();
    const pending=[{source,target:target?.path}];
    let count=0;
    while (pending.length) {
      const item=pending.pop()!;
      if (++count>20_000) throw new HostFault('Thư mục quá lớn, hãy thao tác theo thư mục con.',422);
      if ((from&&(!this.volumeAccess(from,item.source,points)||this.alias(from,item.source)))||
          (item.target&&to&&(!this.volumeAccess(to,item.target,points)||this.alias(to,item.target))))
        throw new HostFault('Thư mục chứa vùng được bảo vệ. Hãy thao tác theo từng mục dữ liệu.',403);
      const stat=await lstat(item.source);
      if (stat.isFile()&&stat.nlink===1) continue;
      if (!stat.isDirectory()) throw new HostFault('Thư mục chứa liên kết hoặc tệp đặc biệt.',403);
      const dir=await opendir(item.source);
      for await (const entry of dir) {
        if (count+pending.length>=20_000)
          throw new HostFault('Thư mục quá lớn, hãy thao tác theo thư mục con.',422);
        pending.push({source:join(item.source,entry.name),target:item.target?join(item.target,entry.name):undefined});
      }
    }
  }

  async trashList(id:string) {
    if (!this.root(id).writable) return [];
    const directory=await opendir(await this.trashDirectory(id,false));
    const items:{ticket:string;path:string;at:string}[]=[];
    for await (const entry of directory) {
      if (!entry.isDirectory()||!/^[0-9a-f-]{36}$/.test(entry.name)) continue;
      const path=join(directory.path,entry.name);
      if (!(await lstat(join(path,'item')).catch(()=>undefined))) continue;
      const meta=JSON.parse(await readFile(join(path,'meta.json'),'utf8')) as {path:string;at:string};
      items.push({...meta,ticket:entry.name});
      if (items.length>=200) break;
    }
    return items.sort((a,b)=>b.at.localeCompare(a.at));
  }

  mutate(command:FileMutation) {
    if (!command.path&&command.operation!=='restore') throw new HostFault('Không được thay đổi gốc vùng chia sẻ.');
    return this.locked(async ()=>{
      if (command.operation==='mkdir') {
        await mkdir(await this.resolve(command,{newEntry:true,writable:true}),{mode:0o700});
        return {ok:true};
      }
      if (command.operation==='trash') {
        const file=await this.resolve(command,{writable:true});
        await this.checkTree(file,command);
        const ticket=randomUUID();
        const target=join(await this.trashDirectory(command.root,true),ticket);
        await mkdir(target,{mode:0o700});
        await writeFile(join(target,'meta.json'),JSON.stringify({path:command.path,at:new Date().toISOString()}),{flag:'wx',mode:0o600});
        await rename(file,join(target,'item'));
        return {ok:true,ticket};
      }
      if (command.operation==='restore') {
        const target=join(await this.trashDirectory(command.root,true),command.ticket);
        if (!(await lstat(target)).isDirectory()) throw new HostFault('Thùng rác không hợp lệ.');
        const metadata=JSON.parse(await readFile(join(target,'meta.json'),'utf8')) as { path:unknown };
        const original=location.parse({root:command.root,path:metadata.path});
        const destination=await this.resolve(original,{newEntry:true,writable:true});
        if (this.root(original.root).volume)
          await this.checkTree(join(target,'item'),undefined,{location:original,path:destination});
        await rename(join(target,'item'),destination);
        return {ok:true};
      }
      if (command.operation==='chmod') {
        const source=await this.resolve(command,{writable:true});
        const info=await lstat(source);
        if (info.isDirectory()&&!/^[1357]/.test(command.mode))
          throw new HostFault('Quyền chủ sở hữu phải cho phép mở thư mục.');
        await chmod(source,Number.parseInt(command.mode,8));
        return {ok:true};
      }
      const source=await this.resolve(command,{writable:command.operation==='move'});
      const target=await this.resolve(command.destination,{newEntry:true,writable:true});
      if (target.startsWith(source+sep)) throw new HostFault('Đích nằm trong thư mục nguồn.');
      await this.checkTree(source,command,command.operation==='extract'||command.operation==='archive'
        ?undefined:{location:command.destination,path:target});
      if (command.operation==='archive'||command.operation==='extract') {
        if (command.operation==='archive'&&!target.endsWith('.tar.gz')) throw new HostFault('Đặt tên tệp đích với đuôi .tar.gz.');
        if (command.operation==='extract'&&(!source.endsWith('.tar.gz')||!(await lstat(source)).isFile()))
          throw new HostFault('Chọn một tệp .tar.gz để giải nén.');
        const scratch=await mkdtemp(join(dirname(target),'.dotoapp-archive-'));
        const staging=join(scratch,'output');
        try {
          if (command.operation==='extract') await mkdir(staging,{mode:0o700});
          await exec('/usr/bin/python3',['apps/host-agent/archive.py',command.operation,source,staging],{timeout:18_000,maxBuffer:16_384});
          if (command.operation==='extract'&&this.root(command.destination.root).volume)
            await this.checkTree(staging,undefined,{location:command.destination,path:target});
          await rename(staging,target);
        } catch {
          throw new HostFault('Gói nén không hợp lệ, quá giới hạn hoặc vượt thời gian xử lý.',422);
        } finally {
          await rm(scratch,{recursive:true,force:true});
        }
      } else if (command.operation==='move') await rename(source,target);
      else {
        await cp(source,target,{recursive:true,force:false,errorOnExist:true,filter:async from=>{
          const stat=await lstat(from);
          return fileName.safeParse(basename(from)).success&&(stat.isDirectory()||(stat.isFile()&&stat.nlink===1));
        }});
        if ((await lstat(target)).isFile()) await chmod(target,0o600);
      }
      return {ok:true};
    });
  }
}
