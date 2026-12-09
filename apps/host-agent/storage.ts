import { constants, createWriteStream,type BigIntStats } from 'node:fs';
import { chmod, cp, link, lstat, mkdir, mkdtemp, open, opendir, readFile, realpath, rename, rm, statfs, unlink, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { basename, dirname, join, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileName,location,MAX_FILE_BYTES,type FileMutation,type Location,type StorageEntry } from '../../packages/contracts/host-ops.js';

export class HostFault extends Error {
  constructor(message:string, readonly status=400) { super(message); }
}

export type ExportedRoot={id:string;label:string;path:string;writable:boolean;kind?:'local'|'replica'|'smb'|'webdav';mountId?:string};
export type FileRef={type:'file'|'directory';name:string;ref:string;size:number;rootKind:string};
const trashName='.dotoapp-trash';
const missing=(error:unknown)=>error instanceof Error&&'code' in error&&error.code==='ENOENT';
const exec=promisify(execFile);
function objectRef(info:BigIntStats) {
  return [info.dev,info.ino,info.birthtimeNs,...(info.isDirectory()?[]:[info.size,info.ctimeNs,info.mtimeNs])].join(':');
}

export class Storage {
  private serial:Promise<unknown>=Promise.resolve();

  constructor(private readonly roots:ExportedRoot[]) {}

  private async mounted(root:ExportedRoot) {
    if (root.kind!=='smb'&&root.kind!=='webdav') return true;
    const {stdout}=await exec('/usr/bin/findmnt',['-rn','--mountpoint',root.path,'-o','FSTYPE'],{timeout:3000})
      .catch(()=>({stdout:''}));
    return /^(fuse\.rclone|cifs|smb3|fuse\.davfs|davfs)$/m.test(stdout.trim());
  }

  async exports() {
    return Promise.all(this.roots.map(async root=>{
      const {id,label,path,writable,kind='local'}=root;
      const online=await this.mounted(root);
      const empty={bsize:0,bavail:0,blocks:0};
      const {bsize,bavail,blocks}=online?await statfs(path).catch(()=>empty):empty;
      return {id,label,writable,kind,online,mountable:Boolean(root.mountId),capacity:bsize*blocks,available:bsize*bavail};
    }));
  }

  private root(id:string,writable=false) {
    const root=this.roots.find(item=>item.id===id);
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
    if (!await this.mounted(root)) throw new HostFault('Nguồn SMB/WebDAV chưa được gắn.',503);
    const base=await realpath(root.path);
    let current=base;
    const parts=value.path?value.path.split('/'):[];
    if (newEntry) parts.pop();
    for (const part of parts) {
      current=join(current,part);
      const info=await lstat(current);
      if (info.isSymbolicLink()||(!info.isDirectory()&&(!info.isFile()||info.nlink!==1)))
        throw new HostFault('Chỉ hỗ trợ thư mục và tệp thường trong vùng chia sẻ.',403);
    }
    if (!newEntry) return current;
    if (!value.path||!(await lstat(current)).isDirectory()) throw new HostFault('Cần chọn thư mục đích hợp lệ.');
    const destination=join(current,basename(value.path));
    try {
      await lstat(destination);
      throw new HostFault('Đã có mục ở vị trí này.',409);
    } catch(error) {
      if (!missing(error)) throw error;
    }
    return destination;
  }

  async list(value:Location & {q?:string;offset?:number;recursive?:'0'|'1'}) {
    const folder=await this.resolve(value);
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
        const stat=await lstat(disk).catch(()=>undefined);
        if (!stat||(!stat.isDirectory()&&(!stat.isFile()||stat.nlink!==1))) continue;
        if (needle&&stat.isDirectory()&&value.recursive==='1'&&virtual.length<1500&&!stat.isSymbolicLink()) {
          queue.push({disk,path:virtual});
        }
        if (needle&&!entry.name.normalize('NFC').toLocaleLowerCase('vi').includes(needle)) continue;
        if (matching++<offset) continue;
        entries.push({
          name:entry.name,path:virtual,type:stat.isDirectory()?'directory':'file',
          size:stat.size,modifiedAt:stat.mtime.toISOString(),mode:(stat.mode&0o777).toString(8).padStart(3,'0'),
        });
        if (entries.length===201) break;
      }
      if (truncated) break;
    }
    const more=entries.length===201;
    if (more) entries.pop();
    entries.sort((left,right)=>left.type===right.type?left.name.localeCompare(right.name,'vi'):left.type==='directory'?-1:1);
    return {entries,scanned,truncated,nextOffset:more?offset+entries.length:null};
  }

  private locked<T>(operation:()=>Promise<T>) {
    const result=this.serial.then(operation);
    this.serial=result.catch(()=>undefined);
    return result;
  }

  async download(value:Location,expected?:string) {
    const path=await this.resolve(value);
    const handle=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
    try {
      const stat=await handle.stat({bigint:true});
      if (!stat.isFile()||stat.nlink!==1n) throw new HostFault('Chỉ tải xuống tệp thường.');
      if (expected&&objectRef(stat)!==expected) throw new HostFault('Tệp trong liên kết đã đổi.',410);
      return {name:basename(path),size:Number(stat.size),stream:handle.createReadStream()};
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
    const base=await realpath(this.root(id,writable).path);
    const directory=join(base,trashName);
    try { await mkdir(directory,{mode:0o700}); } catch(error) {
      if (!(error&&typeof error==='object'&&'code' in error&&error.code==='EEXIST')) throw error;
    }
    if (!(await lstat(directory)).isDirectory()) throw new HostFault('Thùng rác cần là thư mục thường.',409);
    return directory;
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
      if (command.operation==='archive'||command.operation==='extract') {
        if (command.operation==='archive'&&!target.endsWith('.tar.gz')) throw new HostFault('Đặt tên tệp đích với đuôi .tar.gz.');
        if (command.operation==='extract'&&(!source.endsWith('.tar.gz')||!(await lstat(source)).isFile()))
          throw new HostFault('Chọn một tệp .tar.gz để giải nén.');
        const scratch=await mkdtemp(join(dirname(target),'.dotoapp-archive-'));
        const staging=join(scratch,'output');
        try {
          if (command.operation==='extract') await mkdir(staging,{mode:0o700});
          await exec('/usr/bin/python3',['apps/host-agent/archive.py',command.operation,source,staging],{timeout:18_000,maxBuffer:16_384});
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
