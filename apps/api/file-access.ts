import { createHash,randomBytes,randomUUID } from 'node:crypto';
import { z } from 'zod';
import { filePath,location,nodeKey,type Location,type FileMutation,type StorageEntry } from '../../packages/contracts/host-ops.js';
import { audit,transaction,type Database } from './db.js';
import { RuleError } from './fault.js';
import type { User } from './identity.js';
import { HostOps } from './host-ops.js';

const account=z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9._@-]{1,79}$/);
export const grantInput=location.extend({
  node:nodeKey,principal:account,permission:z.enum(['READ','WRITE','DENY','REMOVE']),
}).strict();
export const linkInput=location.extend({node:nodeKey,minutes:z.number().int().min(10).max(10_080)}).strict();
export const keyInput=z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const statSchema=z.object({
  type:z.enum(['file','directory']),ref:z.string().min(1).max(256),name:z.string(),size:z.number(),rootKind:z.string(),
});
export type Permission='READ'|'WRITE'|'DENY';
type Grant=Location & {node:string;principal:string;permission:Permission};
type Link=Location & {id:string;node:string;name:string;kind:'file'|'directory';object_ref:string;expires_at:Date};
type Context=Location & {node:string};
const digest=(v:string)=>createHash('sha256').update(v).digest('hex');

export function contains(folder:string,path:string) {
  return !folder||path===folder||path.startsWith(folder+'/');
}

export function effective(grants:Pick<Grant,'path'|'permission'>[],path:string) {
  let found:Pick<Grant,'path'|'permission'>|undefined;
  for (const entry of grants) {
    if (contains(entry.path,path)&&(!found||entry.path.length>found.path.length)) found=entry;
  }
  return found?.permission??'DENY';
}

export class FileAccess {
  constructor(private readonly pool:Database,private readonly host:HostOps) {}

  async change<T>(action:()=>Promise<T>) {
    return transaction(this.pool,async client=>{
      const {rows:[lock]}=await client.query<{locked:boolean}>('SELECT pg_try_advisory_xact_lock(34281, 4) AS locked');
      if (!lock?.locked) throw new RuleError('Một thao tác tệp hoặc cập nhật quyền đang chạy. Hãy thử lại.',409);
      return action();
    });
  }

  async grants(user:User) {
    if (user.role==='ADMIN') return [];
    return (await this.pool.query<Grant>(`SELECT node,root,path,principal,permission
      FROM file_folder_grants WHERE principal=$1`,[user.login])).rows;
  }

  access(user:User,grants:Grant[],target:Context) {
    if (user.role==='ADMIN') return 'WRITE';
    const current=effective(grants.filter(row=>row.node===target.node&&row.root===target.root),target.path);
    return current==='WRITE'&&user.role==='VIEWER'?'READ':current;
  }

  require(user:User,grants:Grant[],target:Context,write=false) {
    const value=this.access(user,grants,target);
    if (value==='DENY'||(write&&value!=='WRITE')) throw new RuleError('Bạn thiếu quyền trên thư mục này.',403);
  }

  list(grants:Grant[],user:User,target:Context,entries:StorageEntry[]) {
    return entries.filter(entry=>this.access(user,grants,{...target,path:entry.path})!=='DENY');
  }

  private async guardedMove(target:Context) {
    const {rowCount}=await this.pool.query(`SELECT 1 FROM file_folder_grants WHERE node=$1 AND root=$2
      AND (path=$3 OR left(path,length($3)+1)=$3||'/') LIMIT 1`,
    [target.node,target.root,target.path]);
    if (rowCount) throw new RuleError('Thư mục này hoặc thư mục con còn quy tắc quyền. Điều chỉnh quy tắc trước khi chuyển hoặc bỏ vào rác.',409);
  }

  async mutate(user:User,node:string,command:FileMutation) {
    const grants=await this.grants(user);
    const target={node,root:command.root,path:command.path};
    if (command.operation==='restore'&&user.role!=='ADMIN') throw new RuleError('Khôi phục cần quyền quản trị.',403);
    const isSourceRead=command.operation==='copy'||command.operation==='archive'||command.operation==='extract';
    this.require(user,grants,target,!isSourceRead);
    if (command.operation==='move'||command.operation==='trash') await this.guardedMove(target);
    if ('destination' in command) {
      this.require(user,grants,{node,...command.destination},true);
      if (isSourceRead&&grants.some(rule=>rule.node===node&&rule.root===target.root&&
        contains(target.path,rule.path)&&rule.permission==='DENY')) {
        throw new RuleError('Thư mục nguồn có vùng con bị giới hạn quyền đọc.',403);
      }
    }
    if (command.operation==='chmod'&&user.role!=='ADMIN') throw new RuleError('Thay quyền hệ điều hành cần quản trị.',403);
  }

  async users() {
    return (await this.pool.query(`SELECT login,role FROM accounts WHERE active ORDER BY login LIMIT 500`)).rows;
  }

  async folderGrants(value:Context) {
    return (await this.pool.query(`SELECT principal,permission,updated_at FROM file_folder_grants
      WHERE node=$1 AND root=$2 AND path=$3 ORDER BY principal`,[value.node,value.root,value.path])).rows;
  }

  async setGrant(actor:User,value:z.infer<typeof grantInput>) {
    if (value.permission!=='REMOVE') {
      const found=await this.stat(value);
      if (found.rootKind==='replica') throw new RuleError('Bản sao phục hồi dành cho quản trị viên.',403);
      if (found.rootKind==='disk') throw new RuleError('Cấp quyền từ một vùng chia sẻ đã đăng ký.',403);
      if (found.type!=='directory') throw new RuleError('Chỉ tạo quy tắc quyền ở cấp thư mục.',400);
      const {rows:[recipient]}=await this.pool.query('SELECT role FROM accounts WHERE active AND login=$1',[value.principal]);
      if (!recipient||recipient.role==='ADMIN') throw new RuleError('Hãy chọn tài khoản đang hoạt động thuộc vai trò vận hành hoặc chỉ đọc.',400);
      if (recipient.role==='VIEWER'&&value.permission==='WRITE') throw new RuleError('Vai trò chỉ đọc chỉ nhận quyền đọc.',400);
    }
    return transaction(this.pool,async client=>{
      const key=[value.node,value.root,value.path,value.principal];
      if (value.permission==='REMOVE') await client.query(`DELETE FROM file_folder_grants
        WHERE node=$1 AND root=$2 AND path=$3 AND principal=$4`,key);
      else await client.query(`INSERT INTO file_folder_grants(node,root,path,principal,permission)
        VALUES($1,$2,$3,$4,$5) ON CONFLICT(node,root,path,principal)
        DO UPDATE SET permission=excluded.permission,updated_at=now()`,[...key,value.permission]);
      await audit(client,actor.login,'FILE_FOLDER_GRANT',value.node,value);
      return {ok:true};
    });
  }

  private async stat(value:Context) {
    return statSchema.parse(await this.host.json(value.node,'/object?'+new URLSearchParams({root:value.root,path:value.path})));
  }

  async createLink(actor:User,value:z.infer<typeof linkInput>) {
    const entry=await this.stat(value);
    if (entry.rootKind==='replica') throw new RuleError('Hãy chia sẻ từ vùng lưu trữ nguồn.',403);
    if (entry.rootKind==='disk') throw new RuleError('Tạo liên kết từ một vùng chia sẻ đã đăng ký.',403);
    const key=randomBytes(32).toString('base64url'),id=randomUUID();
    return transaction(this.pool,async client=>{
      const {rows:[row]}=await client.query<{expires_at:Date}>(`INSERT INTO file_guest_links
        (id,token_hash,node,root,path,name,kind,object_ref,issuer,expires_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,now()+make_interval(mins=>$10)) RETURNING expires_at`,
      [id,digest(key),value.node,value.root,value.path,entry.name,entry.type,entry.ref,actor.login,value.minutes]);
      await audit(client,actor.login,'FILE_LINK_CREATED',id,{node:value.node,root:value.root,path:value.path,kind:entry.type,minutes:value.minutes});
      return {id,key,expiresAt:row!.expires_at};
    });
  }

  async links() {
    return (await this.pool.query(`SELECT id,node,root,path,name,kind,expires_at,created_at,revoked_at
      FROM file_guest_links ORDER BY created_at DESC LIMIT 100`)).rows;
  }

  async revoke(actor:User,id:string) {
    return transaction(this.pool,async client=>{
      await client.query('UPDATE file_guest_links SET revoked_at=now() WHERE id=$1 AND revoked_at IS NULL',[id]);
      await audit(client,actor.login,'FILE_LINK_REVOKED',id);
      return {ok:true};
    });
  }

  async findLink(key:string,id?:string) {
    const {rows:[link]}=await this.pool.query<Link>(`SELECT id,node,root,path,name,kind,object_ref,expires_at FROM file_guest_links
      WHERE token_hash=$1 AND ($2::uuid IS NULL OR id=$2::uuid) AND expires_at>now() AND revoked_at IS NULL`,
    [digest(key),id??null]);
    if (!link) throw new RuleError('Liên kết đã hết hạn, bị thu hồi hoặc không tồn tại.',404);
    const current=await this.stat(link);
    if (current.ref!==link.object_ref||current.type!==link.kind) throw new RuleError('Tệp hoặc thư mục đã được thay thế.',410);
    return link;
  }

  relative(link:Link,relative:string) {
    const rel=filePath.parse(relative);
    if (rel&&link.kind==='file') throw new RuleError('Liên kết chỉ cho phép mở một tệp.',404);
    return link.path&&rel?link.path+'/'+rel:rel||link.path;
  }

  private async privateBranches(link:Link) {
    if (link.kind!=='directory') return [];
    const {rows}=await this.pool.query<{path:string}>(`SELECT DISTINCT path FROM file_folder_grants
      WHERE node=$1 AND root=$2 AND path<>$3 AND ($3='' OR left(path,length($3)+1)=$3||'/')`,
    [link.node,link.root,link.path]);
    return rows.map(row=>row.path);
  }

  async downloadPath(link:Link,relative:string) {
    const path=this.relative(link,relative);
    if ((await this.privateBranches(link)).some(branch=>contains(branch,path)))
      throw new RuleError('Mục này thuộc thư mục có quyền riêng.',403);
    return path;
  }

  async browse(link:Link,relative:string,offset:number) {
    const path=this.relative(link,relative);
    if (link.kind==='file') return {name:link.name,kind:link.kind,entries:[],nextOffset:null};
    const privateBranches=await this.privateBranches(link);
    if (privateBranches.some(branch=>contains(branch,path)))
      throw new RuleError('Mục này thuộc thư mục có quyền riêng.',403);
    const query=new URLSearchParams({root:link.root,path,offset:String(offset),anchor:link.path,anchorRef:link.object_ref});
    const reply=await this.host.json(link.node,'/files?'+query) as unknown as {entries:StorageEntry[];nextOffset:number|null};
    return {name:link.name,kind:link.kind,nextOffset:reply.nextOffset,
      entries:reply.entries.filter(item=>!privateBranches.some(branch=>contains(branch,item.path))).map(item=>({
        name:item.name,type:item.type,size:item.size,modifiedAt:item.modifiedAt,
        path:link.path?item.path.slice(link.path.length+1):item.path,
      }))};
  }
}
