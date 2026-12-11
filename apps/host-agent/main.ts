import { createServer } from 'node:https';
import type { IncomingMessage,ServerResponse } from 'node:http';
import { readFile,realpath,lstat } from 'node:fs/promises';
import { timingSafeEqual } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import { fileMutation,filePath,fileQuery,location,mountAction,nodeKey,serviceAction,FOLDER_REPLICA_ROOT,
  SYNC_MANIFEST_LIMIT,syncFileRef,syncPlan,syncTransfer,pairedSyncPlan,pairedSyncTransfer,
  bidirectionalBind,bidirectionalTransfer,bidirectionalSnapshot,missingVersionPaths,type Location } from '../../packages/contracts/host-ops.js';
import { HostFault,Storage } from './storage.js';
import { Services } from './services.js';
import { diskInventory } from './disks.js';
import { FolderReplicas } from './folder-replicas.js';
import { FolderPairs } from './folder-pairs.js';
import { browserWorker } from './shop-browser.js';
import { listScreenAssets,readAppFeed,readScreen,renderScreen,tryScreen,updateDeviceDisplay,uploadScreenAsset,writeScreen } from './usb-screen.js';
import { clientDisplayRequest,screenRender,screenSettings,screenTrial,screenUpload } from '../../packages/contracts/usb-screen.js';
import { wirelessAction } from '../../packages/contracts/wireless.js';
import { changeWireless,wirelessState } from './wireless.js';
import { hardware } from './hardware.js';
import { backupManifest,mirrorReceipts } from './backup-monitor.js';
import { mediaState,updateMedia } from './media-player.js';
import { mediaAction } from '../../packages/contracts/media-player.js';
import { clusterOverview,localPgOperation,pgOperation,startPgSwitch } from './postgres-ha.js';
import { integrationAction,integrationName,switchWriter } from '../../packages/contracts/infrastructure.js';
import { changeIntegration,integrationStatus } from './integrations.js';

const wirelessActor=z.string().regex(/^[a-f0-9]{64}$/);

const args=z.array(z.string()).min(1).max(16);
const config=z.object({
  host:z.string().min(1),port:z.number().int().min(1024).max(65535),id:nodeKey,
  cert:z.string(),key:z.string(),tokenFile:z.string(),
  peers:z.array(z.string()).min(1).max(12),
  roots:z.array(z.object({id:nodeKey,label:z.string(),path:z.string().startsWith('/'),writable:z.boolean(),
    kind:z.enum(['local','replica','smb','webdav']).optional(),mountId:nodeKey.optional()})).max(20),
  syncStatus:z.string().startsWith('/').optional(),
  services:z.array(z.object({
    id:nodeKey,label:z.string(),scope:z.enum(['system','user','managed']),unit:z.string().regex(/^[a-zA-Z0-9_.@:-]+$/),
    commands:z.object({status:args,stop:args,restart:args}).optional(),
  })).max(40).default([]),
}).strict().parse(JSON.parse(await readFile(z.string().min(1).parse(process.argv[2]),'utf8')));

for (const root of config.roots) {
  if (root.id.startsWith('disk-')) throw new Error('Mã vùng chia sẻ không được dùng tiền tố disk-.');
  if (await realpath(root.path)!==root.path||!(await lstat(root.path)).isDirectory()||root.path==='/')
    throw new Error('Vùng chia sẻ phải là thư mục tuyệt đối, trực tiếp trên máy chủ.');
  if (root.writable&&((await lstat(root.path)).mode&0o022)!==0)
    throw new Error('Vùng ghi phải chặn ghi từ group/other.');
}
const storage=new Storage(config.roots);
const replicas=new FolderReplicas(config.roots.find(root=>root.id===FOLDER_REPLICA_ROOT&&root.kind==='replica'&&!root.writable)?.path);
const pairs=new FolderPairs(storage,replicas);
const services=new Services(config.services);
const token=(await readFile(config.tokenFile,'utf8')).trim();
if (!/^[A-Za-z0-9_-]{40,128}$/.test(token)) throw new Error('Token máy chủ không hợp lệ.');
const expected=Buffer.from('Bearer '+token);
let inventory:Awaited<ReturnType<typeof diskInventory>>|undefined;
let scannedAt=0;
async function disks() {
  if (!inventory||Date.now()-scannedAt>5000) {
    const latest=await diskInventory();
    storage.setVolumes(latest.volumes);
    inventory=latest;
    scannedAt=Date.now();
  }
  return inventory;
}

const syncSchema=z.object({state:z.enum(['ok','error']),finishedAt:z.iso.datetime(),lastSuccess:z.iso.datetime().nullable()});

async function replicaStatus() {
  if (!config.syncStatus) return null;
  try {
    return syncSchema.parse(JSON.parse(await readFile(config.syncStatus,'utf8')));
  } catch { return null; }
}

const anchors={anchor:filePath.optional(),anchorRef:z.string().max(256).optional()};
async function verifyAnchor(value:Location & {anchor?:string;anchorRef?:string}) {
  if (value.anchor===undefined&&value.anchorRef===undefined) return;
  if (!value.anchorRef||value.anchor===undefined||
      (value.anchor!==''&&value.path!==value.anchor&&!value.path.startsWith(value.anchor+'/'))) {
    throw new HostFault('Vị trí nằm ngoài thư mục chia sẻ.',403);
  }
  const entry=await storage.object({root:value.root,path:value.anchor});
  if (entry.type!=='directory'||entry.ref!==value.anchorRef)
    throw new HostFault('Thư mục trong liên kết đã đổi.',410);
}

function json(res:ServerResponse,status:number,value:unknown) {
  res.writeHead(status,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});
  res.end(JSON.stringify(value));
}

async function requestBody(req:IncomingMessage,limit=16_384) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HostFault('Yêu cầu JSON không hợp lệ.',415);
  const pieces:Buffer[]=[];
  let size=0;
  for await (const part of req) {
    const chunk=Buffer.from(part);
    size+=chunk.length;
    if (size>limit) throw new HostFault('Yêu cầu quá lớn.',413);
    pieces.push(chunk);
  }
  return JSON.parse(Buffer.concat(pieces).toString('utf8')) as unknown;
}

const server=createServer({
  cert:await readFile(config.cert),key:await readFile(config.key),minVersion:'TLSv1.2',
},async (req,res)=>{
  try {
    if (!req.socket.remoteAddress||!config.peers.includes(req.socket.remoteAddress))
      return json(res,403,{message:'Địa chỉ chưa được cấp quyền.'});
    const actual=Buffer.from(req.headers.authorization??'');
    if (actual.length!==expected.length||!timingSafeEqual(actual,expected)) return json(res,401,{message:'Yêu cầu chưa xác thực.'});
    const url=new URL(req.url??'/','https://dotoapp-agent.local');
    const query=Object.fromEntries(url.searchParams);
    const route=req.method+' '+url.pathname;
    if (query.root?.startsWith('disk-')) await disks();
    switch (route) {
      case 'GET /backup/manifest': return json(res,200,await backupManifest());
      case 'GET /backup/receipts': return json(res,200,await mirrorReceipts());
      case 'GET /media': return json(res,200,await mediaState());
      case 'GET /media/frame': return json(res,200,await mediaState(true));
      case 'POST /media': return json(res,200,await updateMedia(mediaAction.parse(await requestBody(req,2048))));
      case 'GET /hardware': return json(res,200,await hardware());
      case 'GET /integration': return json(res,200,await integrationStatus(integrationName.parse(query.name)));
      case 'POST /integration': return json(res,202,await changeIntegration(integrationName.parse(query.name),
        integrationAction.parse(await requestBody(req,1024)).action));
      case 'GET /pg/status': return json(res,200,await localPgOperation('status'));
      case 'POST /pg/operation': {
        const value=z.object({operation:pgOperation}).strict().parse(await requestBody(req,1024));
        return json(res,200,await localPgOperation(value.operation));
      }
      case 'GET /pg/cluster':
      case 'POST /pg/switch': {
        if (config.id!=='master') throw new HostFault('Hãy truy cập máy điều phối chuyển quyền ghi.',409);
        return route==='GET /pg/cluster'?json(res,200,await clusterOverview()):
          json(res,202,await startPgSwitch(switchWriter.parse(await requestBody(req,1024)).target));
      }
      case 'GET /wireless': return json(res,200,await wirelessState(wirelessActor.parse(query.actor)));
      case 'POST /wireless': {
        const value=z.object({actor:wirelessActor,value:wirelessAction}).strict().parse(await requestBody(req,2048));
        return json(res,200,await changeWireless(value.value,value.actor));
      }
      case 'GET /usb-screen': return json(res,200,await readScreen());
      case 'POST /usb-screen/device': return json(res,200,await updateDeviceDisplay(clientDisplayRequest.parse(await requestBody(req,2048))));
      case 'GET /usb-screen/app-feed': return json(res,200,await readAppFeed());
      case 'POST /usb-screen/render': return json(res,200,await renderScreen(screenRender.parse(await requestBody(req,16*1024))));
      case 'POST /usb-screen': return json(res,200,await writeScreen(screenSettings.parse(await requestBody(req,64*1024))));
      case 'POST /usb-screen/trial': {
        const value=screenTrial.parse(await requestBody(req,64*1024));
        return json(res,200,await tryScreen(value.settings,value.app));
      }
      case 'GET /usb-screen/assets': return json(res,200,await listScreenAssets());
      case 'POST /usb-screen/assets': return json(res,201,await uploadScreenAsset(screenUpload.parse(await requestBody(req,2*1024*1024))));
      case 'GET /shop-browser/ready':
      case 'POST /shop-browser/action': {
        const response=await browserWorker(req.method==='POST'?await requestBody(req,8192):undefined);
        res.writeHead(response.statusCode??502,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});
        await pipeline(response,res);
        return;
      }
      case 'GET /info': {
        await disks().catch(()=>undefined);
        return json(res,200,{id:config.id,roots:await storage.exports(),sync:await replicaStatus()});
      }
      case 'GET /disks': {
        const {blockdevices}=await disks();
        return json(res,200,{blockdevices});
      }
      case 'GET /folder-sync/source':
        return json(res,200,await storage.syncReference(location.parse(query)));
      case 'GET /paired-sync/target':
        return json(res,200,await storage.syncReference(location.parse(query),true));
      case 'GET /bidirectional-sync/ready':
        return json(res,200,await storage.syncReference(location.parse(query),true));
      case 'GET /sync-resolution/ready':
        return json(res,200,{ok:true});
      case 'GET /sync-restore/ready':
        return json(res,200,{ok:true});
      case 'POST /sync-restore/root': {
        const {folder,id,recover}=z.object({folder:location.extend({ref:syncFileRef}),
          id:z.uuid().optional(),recover:z.boolean().default(false)}).strict().parse(await requestBody(req));
        if (folder.root.startsWith('disk-')) await disks();
        if (id) return json(res,200,await pairs.recoverRoot(id,folder,recover));
        if (recover) throw new HostFault('Thiếu mã yêu cầu khôi phục.');
        const state=await storage.inspectSyncRoot(folder);
        return json(res,200,{ref:state.ref});
      }
      case 'GET /sync-versions/ready':
        return json(res,200,{ok:true});
      case 'POST /sync-versions/missing': {
        const {folder,paths}=missingVersionPaths.parse(await requestBody(req,2*1024*1024));
        if (folder.root.startsWith('disk-')) await disks();
        return json(res,200,await storage.missingVersionPaths(folder,paths));
      }
      case 'POST /bidirectional-sync/bind': {
        const {id,destination,dirs}=bidirectionalBind.parse(await requestBody(req,SYNC_MANIFEST_LIMIT));
        if (destination.root.startsWith('disk-')) await disks();
        return json(res,200,await pairs.bind(id,destination,dirs));
      }
      case 'PUT /bidirectional-sync/file': {
        const {id,path,expected:targetRef}=bidirectionalTransfer.parse(query);
        await disks().catch(()=>undefined);
        if (req.headers['content-type']!=='application/octet-stream')
          throw new HostFault('Chỉ nhận tải tệp dạng nhị phân.',415);
        return json(res,200,await pairs.exchange(id,path,targetRef,req,Number(req.headers['content-length'])));
      }
      case 'POST /bidirectional-sync/snapshot': {
        req.socket.setTimeout(130_000);
        const {id,source,path,ref}=bidirectionalSnapshot.parse(await requestBody(req));
        if (source.root.startsWith('disk-')) await disks();
        const file=location.parse({root:source.root,path:[source.path,path].filter(Boolean).join('/')});
        const anchored={...file,anchor:source.path,anchorRef:source.ref};
        await verifyAnchor(anchored);
        const content=await storage.download(file,ref,true);
        try {
          return json(res,200,await replicas.snapshot(id,content.name,content.stream,content.size,async()=>{
            await verifyAnchor(anchored);
            if ((await storage.object(file)).ref!==ref) throw new HostFault('Phiên bản xung đột đã đổi khi lưu.',409);
          }));
        } finally {content.stream.destroy();}
      }
      case 'POST /paired-sync/plan': {
        const {id,destination,entries}=pairedSyncPlan.parse(await requestBody(req,SYNC_MANIFEST_LIMIT));
        if (destination.root.startsWith('disk-')) await disks();
        return json(res,200,await pairs.plan(id,destination,entries));
      }
      case 'PUT /paired-sync/file': {
        const {id,path,ref}=pairedSyncTransfer.parse(query);
        await disks().catch(()=>undefined);
        if (req.headers['content-type']!=='application/octet-stream')
          throw new HostFault('Chỉ nhận tải tệp dạng nhị phân.',415);
        return json(res,200,await pairs.upload(id,path,ref,req,Number(req.headers['content-length'])));
      }
      case 'GET /folder-sync/manifest': {
        const {ref,...source}=location.extend({ref:syncFileRef}).parse(query);
        const manifest=await storage.syncManifest(source,ref);
        const body=JSON.stringify(manifest);
        if (Buffer.byteLength(body)>SYNC_MANIFEST_LIMIT)
          throw new HostFault('Danh sách tệp quá lớn. Hãy chọn các thư mục con.',422);
        res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});
        res.end(body);
        return;
      }
      case 'POST /folder-sync/plan':
      case 'POST /folder-sync/finish': {
        const {id,entries}=syncPlan.parse(await requestBody(req,SYNC_MANIFEST_LIMIT));
        const result=route.endsWith('/plan')?await replicas.plan(id,entries):await replicas.finish(id,entries);
        return json(res,200,result);
      }
      case 'PUT /folder-sync/file': {
        const {id,path}=syncTransfer.parse(query);
        if (req.headers['content-type']!=='application/octet-stream')
          throw new HostFault('Chỉ nhận tải tệp dạng nhị phân.',415);
        return json(res,200,await replicas.upload(id,path,req,Number(req.headers['content-length'])));
      }
      case 'GET /files': {
        const value=fileQuery.extend(anchors).parse(query);
        await verifyAnchor(value);
        const listing=await storage.list(value);
        await verifyAnchor(value);
        return json(res,200,listing);
      }
      case 'GET /trash': return json(res,200,await storage.trashList(nodeKey.parse(query.root)));
      case 'GET /services': return json(res,200,await services.list());
      case 'GET /object': return json(res,200,await storage.object(location.parse(query)));
      case 'GET /file': {
        const value=location.extend({...anchors,ref:z.string().max(256).optional(),seal:z.literal('1').optional()}).parse(query);
        await verifyAnchor(value);
        const file=await storage.download(value,value.ref,value.seal==='1');
        try { await verifyAnchor(value); }
        catch (error) {file.stream.destroy();throw error;}
        res.writeHead(200,{'content-type':'application/octet-stream','content-length':file.size,
          'x-doto-filename':encodeURIComponent(file.name),'cache-control':'no-store','x-content-type-options':'nosniff'});
        await pipeline(file.stream,res);
        return;
      }
      case 'PUT /file':
        if (req.headers['content-type']!=='application/octet-stream')
          throw new HostFault('Chỉ nhận tải tệp dạng nhị phân.',415);
        return json(res,200,await storage.upload(location.parse(query),req,Number(req.headers['content-length'])));
      case 'POST /mutation': {
        const value=fileMutation.parse(await requestBody(req));
        if (value.root.startsWith('disk-')||('destination' in value&&value.destination.root.startsWith('disk-')))
          await disks();
        return json(res,200,await storage.mutate(value));
      }
      case 'POST /service': {
        const choice=serviceAction.parse(await requestBody(req));
        return json(res,200,await services.change(choice.id,choice.action));
      }
      case 'POST /mount': {
        const choice=mountAction.parse(await requestBody(req));
        return json(res,200,await services.mount(storage.mountUnit(choice.root),choice.action));
      }
      default: return json(res,404,{message:'Không tìm thấy chức năng.'});
    }
  } catch(error) {
    if (res.headersSent||res.destroyed) {res.destroy(); return;}
    const code=error instanceof Error&&'code' in error?error.code:undefined;
    if (error instanceof HostFault) return json(res,error.status,{message:error.message});
    if (error instanceof z.ZodError||error instanceof SyntaxError) return json(res,400,{message:'Yêu cầu không hợp lệ.'});
    if (code==='ENOENT') return json(res,404,{message:'Mục không tồn tại.'});
    if (code==='EEXIST') return json(res,409,{message:'Tên này đã tồn tại.'});
    if (code==='EXDEV') return json(res,409,{message:'Hãy sao chép sang ổ đích trước khi chuyển vào thùng rác.'});
    if (code==='EACCES'||code==='EPERM') return json(res,403,{message:'Tài khoản dịch vụ thiếu quyền hệ điều hành.'});
    json(res,500,{message:'Lỗi lưu trữ trên máy chủ.'});
  }
});
server.requestTimeout=0;
server.headersTimeout=10_000;
server.setTimeout(30_000,socket=>socket.destroy());
server.listen(config.port,config.host);
