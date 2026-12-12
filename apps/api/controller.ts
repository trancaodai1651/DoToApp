import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import * as contracts from '../../packages/contracts/index.js';
import { adsProposal, profit } from '../../packages/domain/index.js';
import { capabilities } from '../../packages/adapters/capabilities.js';
import { credentials, Identity, passwordChange } from './identity.js';
import { Inventory } from './inventory.js';
import { Orders } from './orders.js';
import { Jobs } from './jobs.js';
import { Proposals } from './proposals.js';
import { Transfers } from './transfers.js';
import { HostOps } from './host-ops.js';
import { FileAccess,grantInput,keyInput,linkInput } from './file-access.js';
import { FolderSyncs } from './folder-syncs.js';
import { Pilots } from './pilots.js';
import { ShopReports } from './shop-reports.js';
import { reportKind } from '../../packages/contracts/shop-report.js';
import { ShopBrowser } from './shop-browser.js';
import { browserAction,shopPlatform } from '../../packages/contracts/shop-browser.js';
import * as ops from '../../packages/contracts/host-ops.js';
import { clientDisplayRequest,screenRender,screenSettings,screenTrial,screenUpload } from '../../packages/contracts/usb-screen.js';
import { wirelessAction,wirelessNode } from '../../packages/contracts/wireless.js';
import { clusterNode,integrationAction,integrationName,switchWriter,type ClusterOverview } from '../../packages/contracts/infrastructure.js';
import { postgresBackup } from './backup-monitor.js';
import { mediaAction,mediaLink } from '../../packages/contracts/media-player.js';
import { audit,type Database } from './db.js';
import { RuleError } from './fault.js';
import { Commerce } from './commerce.js';
import { TikTokProductUpdates } from './tiktok-product-updates.js';
import { tiktokProductAction,tiktokProductClose,tiktokProductPreview } from '../../packages/contracts/tiktok-product-update.js';
import { marketplaceOrder,marketplaceOrderNote,shipmentKey } from '../../packages/contracts/marketplace-order.js';
import { archiveMarketplaceDraft,createMarketplaceDraft,createProductGroup,editMarketplaceDraft,marketplaceListing,readOrderNotices,saveCompetitor,removeCompetitor } from '../../packages/contracts/commerce.js';

const guestRoles = ['ADMIN','OPERATOR','VIEWER'] as const;
const operators: contracts.Role[] = ['ADMIN','OPERATOR'];
const admin: contracts.Role[] = ['ADMIN'];
const cookie = 'dotoapp_session';
const paging = z.object({
  q: z.string().max(120).default(''),
  state: z.string().max(40).default(''), kind: z.string().max(40).default(''), deficit: z.enum(['true','false']).default('false'),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
});
const evidence = z.string().trim().min(5).max(500);
const allocation = contracts.allocationInput.extend({ observedAt:contracts.isoTime,evidence });
const returned = z.object({ platform:contracts.platform,shop:contracts.id,orderId:contracts.id,evidence }).strict();
const review = z.object({ decision:z.enum(['APPROVE','CANCEL']),evidence }).strict();
const settle = z.object({ confirmedUnsold:z.literal(true),evidence }).strict();
const resolve = z.object({ resolution:z.enum(['RETRY','DISCARD']),evidence }).strict();

function cookieValue(req:Request,name:string) {
  const match=(req.headers.cookie??'').split(';').map(value=>value.trim()).find(value=>value.startsWith(name+'='));
  return match?.slice(name.length+1);
}
const token=(req:Request)=>cookieValue(req,cookie);
const desktopCookie='dotoapp_desktop_session';
const bearer=(req:Request)=>/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization??'')?.[1];
function sessionToken(req:Request) {
  const browserToken=token(req);
  return browserToken ? {token:browserToken,channel:'web' as const} : {
    token:bearer(req),channel:'desktop' as const,
  };
}
const publicLinkCookie='doto_file_link';
export function appOrigin() {
  return new URL(process.env.PUBLIC_ORIGIN ?? 'http://127.0.0.1:4300').origin;
}
function writeOrigin(req: Request) {
  if (req.headers.origin!==appOrigin() || !req.is('application/json'))
    throw new RuleError('Nguồn yêu cầu hoặc kiểu dữ liệu không hợp lệ.',403);
}
function cookieOptions() {
  return { httpOnly:true, sameSite:'strict' as const, path:'/api', secure:appOrigin().startsWith('https:') };
}
// Copies of the session cookie scoped to /n8n and /OpenClaw were issued by the retired path
// routes; logout and password changes still clear them.
const automationPaths={n8n:'/n8n',OpenClaw:'/OpenClaw'} as const;
function clearSessionCookies(res:Response) {
  for (const path of ['/api',...Object.values(automationPaths)]) res.clearCookie(cookie,{...cookieOptions(),path});
}

@Controller('api')
export class Api {
  constructor(@Inject('DB') private readonly pool: Database, @Inject(Identity) private readonly identity: Identity,
    @Inject(Inventory) private readonly inventory: Inventory, @Inject(Orders) private readonly orders: Orders,
    @Inject(Jobs) private readonly jobs: Jobs, @Inject(Proposals) private readonly proposals: Proposals,
    @Inject(Transfers) private readonly transfers: Transfers, @Inject(HostOps) private readonly hostOps: HostOps,
    @Inject(Pilots) private readonly pilots: Pilots,@Inject(ShopReports) private readonly shopReports:ShopReports,
    @Inject(FileAccess) private readonly fileAccess:FileAccess,
    @Inject(FolderSyncs) private readonly folderSyncs:FolderSyncs,
    @Inject(ShopBrowser) private readonly shopBrowser:ShopBrowser,
    @Inject(Commerce) private readonly commerce:Commerce,
    @Inject(TikTokProductUpdates) private readonly tiktokUpdates:TikTokProductUpdates) {}

  private async actor(req: Request, roles: contracts.Role[] = [...guestRoles], desktopOnly=false) {
    if (req.method!=='GET' && req.method!=='HEAD') writeOrigin(req);
    const session=sessionToken(req);
    const user=await this.identity.user(session.token,roles,session.channel);
    if (desktopOnly&&session.channel!=='desktop')
      throw new RuleError('Hãy dùng DotoApp Desktop để đăng nhập shop hoặc đồng bộ dữ liệu sàn.',403);
    return user;
  }

  @Get('health/live')
  live() {
    return { status:'alive',version:process.env.RELEASE_SHA ?? 'local' };
  }

  @Get('pilots')
  async listPilots(@Req() req:Request) {
    await this.actor(req,operators);
    return this.pilots.list();
  }

  @Get('shop-browser')
  async listShopBrowser(@Req() req:Request) {
    return this.shopBrowser.list((await this.actor(req,admin)).login);
  }

  @Post('shop-browser')
  async createShopBrowser(@Req() req:Request,@Body() input:unknown) {
    const user=await this.actor(req,admin,true);
    return this.shopBrowser.create(user.login,z.object({platform:shopPlatform}).strict().parse(input).platform);
  }

  @Post('shop-browser/action')
  async actOnShopBrowser(@Req() req:Request,@Body() input:unknown) {
    const user=await this.actor(req,admin,true);
    return this.shopBrowser.action(user.login,browserAction.parse(input));
  }

  @Get('marketplace/products')
  async marketplaceProducts(@Req() req:Request,@Query() query:unknown) {
    await this.actor(req);
    const {q,state,limit,offset}=paging.parse(query);
    return this.commerce.products(q,state,limit,offset);
  }

  @Get('marketplace/product-detail')
  async marketplaceProductDetail(@Req() req:Request,@Query() query:unknown) {
    const user=await this.actor(req);
    return this.commerce.productDetail(marketplaceListing.parse(query),user.role==='ADMIN'?user.login:null);
  }

  @Get('marketplace/draft-shops')
  async marketplaceDraftShops(@Req() req:Request) {
    return this.commerce.draftShops((await this.actor(req,admin)).login);
  }

  @Get('marketplace/vouchers')
  async marketplaceVouchers(@Req() req:Request,@Query() query:unknown) {
    await this.actor(req);
    const {limit,offset}=paging.parse(query);
    return this.commerce.vouchers(limit,offset);
  }

  @Get('marketplace/product-drafts')
  async marketplaceDrafts(@Req() req:Request,@Query() query:unknown) {
    const user=await this.actor(req,admin);
    const {limit,offset}=paging.parse(query);
    return this.commerce.drafts(user.login,limit,offset);
  }

  @Post('marketplace/product-drafts')
  async createMarketplaceDraft(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    return this.commerce.draft(user.login,createMarketplaceDraft.parse(body));
  }

  @Get('marketplace/product-draft')
  async marketplaceDraftDetail(@Req() req:Request,@Query('id') id:unknown) {
    const user=await this.actor(req,admin);
    return this.commerce.draftDetail(user.login,z.uuid().parse(id));
  }

  @Get('marketplace/tiktok-product-update')
  async tiktokProductUpdate(@Req() req:Request,@Query('draftId') draftId:unknown) {
    const user=await this.actor(req,admin);
    return this.tiktokUpdates.state(user.login,z.uuid().parse(draftId));
  }

  @Post('marketplace/tiktok-product-update/preview')
  async previewTikTokProductUpdate(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,admin,true);
    return this.tiktokUpdates.preview(user.login,tiktokProductPreview.parse(body));
  }

  @Post('marketplace/tiktok-product-update/confirm')
  async confirmTikTokProductUpdate(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,admin,true);
    return this.tiktokUpdates.confirm(user.login,tiktokProductAction.parse(body).id);
  }

  @Post('marketplace/tiktok-product-update/recheck')
  async recheckTikTokProductUpdate(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,admin,true);
    return this.tiktokUpdates.recheck(user.login,tiktokProductAction.parse(body).id);
  }

  @Post('marketplace/tiktok-product-update/close')
  async closeTikTokProductUpdate(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,admin,true);
    const {id,evidence}=tiktokProductClose.parse(body);
    return this.tiktokUpdates.close(user.login,id,evidence);
  }

  @Post('marketplace/competitor')
  async marketplaceCompetitor(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    return this.commerce.saveCompetitor(user.login,saveCompetitor.parse(body));
  }

  @Post('marketplace/competitor/remove')
  async removeMarketplaceCompetitor(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    const {draftId,id}=removeCompetitor.parse(body);
    return this.commerce.removeCompetitor(user.login,draftId,id);
  }

  @Post('marketplace/product-drafts/edit')
  async editMarketplaceDraft(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    return this.commerce.editDraft(user.login,editMarketplaceDraft.parse(body));
  }

  @Post('marketplace/product-drafts/archive')
  async archiveMarketplaceDraft(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    return this.commerce.archiveDraft(user.login,archiveMarketplaceDraft.parse(body));
  }

  @Post('marketplace/product-groups')
  async createMarketplaceGroup(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    return this.commerce.group(user.login,createProductGroup.parse(body));
  }

  @Get('marketplace/orders')
  async marketplaceOrders(@Req() req:Request,@Query() query:unknown) {
    await this.actor(req);
    const {q,state,limit,offset}=paging.parse(query);
    return this.commerce.observedOrders(q,state,limit,offset);
  }

  @Get('marketplace/order-coverage')
  async marketplaceOrderCoverage(@Req() req:Request) {
    await this.actor(req);
    return this.commerce.orderCoverage();
  }

  @Get('marketplace/order-fulfillment')
  async marketplaceOrderFulfillment(@Req() req:Request,@Query() query:unknown) {
    await this.actor(req);
    return this.commerce.orderFulfillment(marketplaceOrder.parse(query));
  }

  @Post('marketplace/order-fulfillment/notes')
  async addMarketplaceOrderNote(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,operators);
    return this.commerce.addOrderNote(user.login,marketplaceOrderNote.parse(body));
  }

  @Post('marketplace/order-fulfillment/refresh')
  async refreshMarketplaceCarrier(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,operators,true);
    return this.commerce.refreshCarrierTracking(user.login,shipmentKey.parse(body));
  }

  @Get('order-notices')
  async orderNotices(@Req() req:Request) {
    return this.commerce.notices((await this.actor(req)).login);
  }

  @Post('order-notices')
  async markOrderNotices(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req);
    return this.commerce.markRead(user.login,readOrderNotices.parse(body).ids);
  }

  @Get('marketplace/reports')
  async listShopReports(@Req() req:Request,@Query() query:unknown) {
    await this.actor(req);
    const {kind,id,offset}=z.object({kind:reportKind,id:z.uuid().optional(),
      offset:z.coerce.number().int().min(0).max(5_000).default(0)}).strict().parse(query);
    return id?this.shopReports.page(kind,id,offset):this.shopReports.list(kind);
  }

  @Post('marketplace/reports')
  async saveShopReport(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,operators,true);
    return this.shopReports.save(user.login,body);
  }

  @Post('pilots/preview')
  async previewPilot(@Req() req:Request,@Body() body:unknown) {
    await this.actor(req,operators,true);
    const {platform,shop,totals}=this.pilots.parse(body);
    return {platform,shop,totals};
  }

  @Post('pilots')
  async savePilot(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,operators,true);
    return this.pilots.save(user.login,body);
  }

  @Get('hosts')
  async hosts(@Req() req:Request) {
    const user=await this.actor(req);
    const nodes=await this.hostOps.nodes();
    if (user.role==='ADMIN') return nodes;
    const grants=await this.fileAccess.grants(user);
    const bookmarks=grants.filter(grant=>grant.permission!=='DENY').map(({node,root,path})=>({node,root,path,
      permission:this.fileAccess.access(user,grants,{node,root,path})}));
    const rootInfo=z.object({roots:z.array(z.object({id:ops.nodeKey}).passthrough())}).passthrough();
    return nodes.filter(node=>bookmarks.some(value=>value.node===node.id)).map(node=>{
      const result=rootInfo.safeParse(node.info);
      const shared=bookmarks.filter(grant=>grant.node===node.id);
      return {...node,bookmarks:shared,info:result.success?{roots:result.data.roots.filter(root=>shared.some(grant=>grant.root===root.id))}:null};
    });
  }

  @Get('hosts/:node/files')
  async hostFiles(@Req() req:Request,@Param('node') node:string,@Query() query:unknown) {
    const user=await this.actor(req);
    const value=ops.fileQuery.parse(query);
    const target={node:ops.nodeKey.parse(node),root:value.root,path:value.path};
    const grants=await this.fileAccess.grants(user);
    this.fileAccess.require(user,grants,target);
    const params=new URLSearchParams({root:value.root,path:value.path,q:value.q??'',offset:String(value.offset??0),recursive:value.recursive??'0'});
    const result=await this.hostOps.json(target.node,'/files?'+params) as unknown as {entries:ops.StorageEntry[];nextOffset:number|null;truncated:boolean;writable?:boolean};
    return {...result,entries:this.fileAccess.list(grants,user,target,result.entries),
      writable:result.writable!==false&&this.fileAccess.access(user,grants,target)==='WRITE'};
  }

  @Get('hosts/:node/disks')
  async disks(@Req() req:Request,@Param('node') node:string) {
    await this.actor(req,admin);
    return this.hostOps.json(ops.nodeKey.parse(node),'/disks');
  }

  @Post('hosts/:node/mount')
  async mount(@Req() req:Request,@Param('node') node:string,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    const id=ops.nodeKey.parse(node);
    const value=ops.mountAction.parse(body);
    await audit(this.pool,user.login,'FILE_MOUNT_REQUEST',id,value);
    return this.hostOps.json(id,'/mount',value);
  }

  @Get('hosts/:node/trash')
  async hostTrash(@Req() req:Request,@Param('node') node:string,@Query('root') root:string) {
    await this.actor(req,admin);
    return this.hostOps.json(ops.nodeKey.parse(node),'/trash?'+new URLSearchParams({root:ops.nodeKey.parse(root)}));
  }

  @Get('hosts/:node/file')
  async hostDownload(@Req() req:Request,@Res() res:Response,@Param('node') node:string,@Query() query:unknown) {
    const user=await this.actor(req);
    const value=ops.location.parse(query);
    const id=ops.nodeKey.parse(node);
    this.fileAccess.require(user,await this.fileAccess.grants(user),{node:id,...value});
    await audit(this.pool,user.login,'FILES_DOWNLOAD',id,value);
    const upstream=await this.hostOps.download(id,value);
    await this.fileResponse(res,upstream,value.path.split('/').at(-1)??'download');
  }

  private async fileResponse(res:Response,upstream:Awaited<ReturnType<HostOps['download']>>,name:string) {
    const encoded=encodeURIComponent(name).replace(/['()*]/g,char=>'%'+char.charCodeAt(0).toString(16));
    res.setHeader('content-type','application/octet-stream');
    res.setHeader('content-disposition',"attachment; filename*=UTF-8''"+encoded);
    if (upstream.headers['content-length']) res.setHeader('content-length',upstream.headers['content-length']);
    await pipeline(upstream,res);
  }

  @Post('hosts/:node/file')
  async hostUpload(@Req() req:Request,@Param('node') node:string,@Query() query:unknown) {
    if (req.headers.origin!==appOrigin()||!req.is('application/octet-stream'))
      throw new RuleError('Nguồn tải lên không hợp lệ.',403);
    const user=await this.identity.user(token(req),undefined,'web');
    const value=ops.location.parse(query);
    const id=ops.nodeKey.parse(node);
    this.fileAccess.require(user,await this.fileAccess.grants(user),{node:id,...value},true);
    const size=Number(req.headers['content-length']);
    await audit(this.pool,user.login,'FILES_UPLOAD_REQUEST',id,{...value,size});
    return this.hostOps.upload(id,value,req,size);
  }

  @Post('hosts/:node/mutation')
  async hostMutation(@Req() req:Request,@Param('node') node:string,@Body() body:unknown) {
    const user=await this.actor(req);
    const value=ops.fileMutation.parse(body);
    const id=ops.nodeKey.parse(node);
    return this.fileAccess.change(async ()=>{
      await this.fileAccess.mutate(user,id,value);
      await audit(this.pool,user.login,'FILES_MUTATION_REQUEST',id,value);
      return this.hostOps.json(id,'/mutation',value);
    });
  }

  @Post('hosts/copy')
  async hostCopy(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req);
    const value=ops.copyRequest.parse(body);
    return this.fileAccess.change(async ()=>{
      const grants=await this.fileAccess.grants(user);
      this.fileAccess.require(user,grants,value.from);
      this.fileAccess.require(user,grants,value.to,true);
      await audit(this.pool,user.login,'FILES_COPY_REQUEST',value.to.node,value);
      return this.hostOps.copy(value.from,value.to);
    });
  }

  @Get('files/accounts')
  async fileAccounts(@Req() req:Request) {
    await this.actor(req,admin);
    return this.fileAccess.users();
  }

  @Get('files/syncs')
  async fileSyncs(@Req() req:Request) {
    await this.actor(req,admin);
    return this.folderSyncs.list();
  }

  @Post('files/syncs')
  async addFileSync(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    return this.folderSyncs.add(user.login,ops.folderSyncSource.parse(body));
  }

  @Post('files/syncs/:id')
  async changeFileSync(@Req() req:Request,@Param('id') id:string,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    const {action}=ops.folderSyncAction.parse(body);
    return this.folderSyncs.change(user.login,z.uuid().parse(id),action);
  }

  @Post('files/syncs/:id/mode')
  async fileSyncMode(@Req() req:Request,@Param('id') id:string,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    return this.folderSyncs.mode(user.login,z.uuid().parse(id),ops.folderSyncMode.parse(body).direction);
  }

  @Get('files/syncs/:id/conflicts')
  async fileSyncConflicts(@Req() req:Request,@Param('id') id:string,@Query('offset') offset:unknown) {
    await this.actor(req,admin);
    return this.folderSyncs.conflicts(z.uuid().parse(id),z.coerce.number().int().min(0).max(1_000_000).default(0).parse(offset));
  }

  @Get('files/syncs/:id/versions')
  async fileSyncVersions(@Req() req:Request,@Param('id') id:string,@Query('path') path:unknown,@Query('offset') offset:unknown) {
    await this.actor(req,admin);
    return this.folderSyncs.conflicts(z.uuid().parse(id),z.coerce.number().int().min(0).max(1_000_000).default(0).parse(offset),
      ops.filePath.min(1).parse(path));
  }

  @Get('files/syncs/:id/deleted')
  async deletedFileVersions(@Req() req:Request,@Param('id') id:string,@Query() query:unknown) {
    await this.actor(req,admin);
    const {q,offset}=ops.deletedVersionQuery.parse(query);
    return this.folderSyncs.deletedVersions(z.uuid().parse(id),q,offset);
  }

  @Get('files/syncs/:id/conflicts/:conflict/versions')
  async fileSyncConflictVersions(@Req() req:Request,@Param('id') id:string,@Param('conflict') conflict:string) {
    await this.actor(req,admin);
    return this.folderSyncs.resolution.versions(z.uuid().parse(id),z.uuid().parse(conflict));
  }

  @Post('files/syncs/:id/conflicts/:conflict/resolve')
  async resolveFileSyncConflict(@Req() req:Request,@Param('id') id:string,@Param('conflict') conflict:string,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    return this.folderSyncs.resolution.enqueue(user.login,z.uuid().parse(id),z.uuid().parse(conflict),
      ops.resolveFolderConflict.parse(body).choice);
  }

  @Post('files/syncs/:id/conflicts/:conflict/restore')
  async restoreFileSyncConflict(@Req() req:Request,@Param('id') id:string,@Param('conflict') conflict:string,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    const {side,requestId}=ops.restoreFolderConflict.parse(body);
    return this.folderSyncs.resolution.restore(user.login,z.uuid().parse(id),z.uuid().parse(conflict),side,requestId);
  }

  @Get('files/grants')
  async folderGrants(@Req() req:Request,@Query() query:unknown) {
    await this.actor(req,admin);
    return this.fileAccess.folderGrants(ops.location.extend({node:ops.nodeKey}).strict().parse(query));
  }

  @Post('files/grants')
  async setGrant(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    return this.fileAccess.change(()=>this.fileAccess.setGrant(user,grantInput.parse(body)));
  }

  @Get('files/links')
  async fileLinks(@Req() req:Request) {
    await this.actor(req,admin);
    return this.fileAccess.links();
  }

  @Post('files/links')
  async fileLink(@Req() req:Request,@Body() body:unknown) {
    return this.fileAccess.createLink(await this.actor(req,admin),linkInput.parse(body));
  }

  @Post('files/links/:id/revoke')
  async revokeLink(@Req() req:Request,@Param('id') id:string) {
    return this.fileAccess.revoke(await this.actor(req,admin),z.uuid().parse(id));
  }

  @Post('shared/access')
  @HttpCode(200)
  async sharedAccess(@Req() req:Request,@Res({passthrough:true}) res:Response,@Body() body:unknown) {
    writeOrigin(req);
    const {key}=z.object({key:keyInput}).strict().parse(body);
    const link=await this.fileAccess.findLink(key);
    res.cookie(publicLinkCookie,key,{
      ...cookieOptions(),path:'/api/shared/'+link.id,maxAge:Math.max(1,link.expires_at.getTime()-Date.now()),
    });
    return {id:link.id,name:link.name,kind:link.kind,expiresAt:link.expires_at};
  }

  private sharedLink(req:Request,id:string) {
    const key=keyInput.safeParse(cookieValue(req,publicLinkCookie));
    if (!key.success) throw new RuleError('Hãy mở liên kết chia sẻ trước.',401);
    return this.fileAccess.findLink(key.data,z.uuid().parse(id));
  }

  @Get('shared/:id')
  async sharedFiles(@Req() req:Request,@Param('id') id:string,@Query() query:unknown) {
    const value=z.object({path:ops.filePath.default(''),offset:paging.shape.offset}).strict().parse(query);
    return this.fileAccess.browse(await this.sharedLink(req,id),value.path,value.offset);
  }

  @Get('shared/:id/download')
  async sharedDownload(@Req() req:Request,@Res() res:Response,@Param('id') id:string,@Query('path') path?:string) {
    const link=await this.sharedLink(req,id);
    const location=await this.fileAccess.downloadPath(link,path??'');
    const stream=await this.hostOps.download(link.node,{root:link.root,path:location},
      link.kind==='file'?link.object_ref:undefined,link.kind==='directory'?{path:link.path,ref:link.object_ref}:undefined);
    await this.fileResponse(res,stream,location.split('/').at(-1)||link.name);
  }

  @Get('hosts/:node/services')
  async hostServices(@Req() req:Request,@Param('node') node:string) {
    await this.actor(req,admin);
    return this.hostOps.json(ops.nodeKey.parse(node),'/services');
  }

  @Get('hosts/:node/hardware')
  async hostHardware(@Req() req:Request,@Param('node') node:string) {
    await this.actor(req,admin);
    return this.hostOps.json(ops.nodeKey.parse(node),'/hardware');
  }

  @Get('infrastructure/postgres')
  async postgresTopology(@Req() req:Request) {
    await this.actor(req,admin);
    return this.hostOps.json('master','/pg/cluster');
  }

  @Get('infrastructure/integrations')
  async integrations(@Req() req:Request) {
    await this.actor(req,admin);
    const nodes=clusterNode.options;
    return Promise.all(nodes.map(async node=>({node,services:await Promise.all(integrationName.options.map(async name=>{
      try {return await this.hostOps.json(node,'/integration?name='+name,undefined,{timeout:5500});}
      catch {return {name,state:'unavailable',ready:false};}
    }))})));
  }

  @Post('infrastructure/integrations/:node/:name')
  async updateIntegration(@Req() req:Request,@Param('node') node:string,@Param('name') name:string,@Body() body:unknown) {
    const actor=await this.actor(req,admin);
    const id=clusterNode.parse(node), app=integrationName.parse(name), value=integrationAction.parse(body);
    if (value.action==='start') {
      const cluster=await this.hostOps.json('master','/pg/cluster') as ClusterOverview;
      if (cluster.nodes[id].role!=='primary'||(cluster.job&&!['complete','failed'].includes(cluster.job.phase))) {
        throw new RuleError('Chờ chuyển quyền ghi hoàn tất rồi khởi động trên máy ghi.',409);
      }
    }
    await audit(this.pool,actor.login,'HOST_INTEGRATION_ACTION',id,{app,action:value.action});
    return this.hostOps.json(id,'/integration?name='+app,value,{timeout:9000});
  }

  @Get('infrastructure/postgres-backup')
  async backupOverview(@Req() req:Request) {
    await this.actor(req,admin);
    return postgresBackup(this.hostOps);
  }

  @Get('hosts/:node/media')
  async hostPlayer(@Req() req:Request,@Param('node') node:string,@Query('frame') frame?:string) {
    await this.actor(req,admin);
    return this.hostOps.json(wirelessNode.parse(node),frame==='1'?'/media/frame':'/media');
  }

  @Post('hosts/:node/media')
  async changeHostPlayer(@Req() req:Request,@Param('node') node:string,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    const id=wirelessNode.parse(node), value=mediaAction.parse(body);
    if (value.action==='open'&&!mediaLink(value.link)) throw new RuleError('Chỉ hỗ trợ liên kết YouTube, Spotify và SoundCloud công khai.',400);
    if (value.action==='open'||value.action==='output'||value.action==='stop'||value.action==='spotifyStart'||value.action==='spotifyRestart'||
        value.action.startsWith('receiver')) {
      await audit(this.pool,user.login,'HOST_MEDIA_ACTION',id,{action:value.action,
        ...(value.action==='open'?{provider:mediaLink(value.link)?.provider}:{}),
        ...(value.action==='receiverOpen'?{seconds:value.seconds}:{}),
        ...(value.action==='receiverReply'?{accept:value.accept}:{})});
    }
    return this.hostOps.json(id,'/media',value,{timeout:19_000});
  }

  @Post('infrastructure/postgres')
  async changePostgresWriter(@Req() req:Request,@Body() body:unknown) {
    const administrator=await this.actor(req,admin);
    const value=switchWriter.parse(body);
    if (!process.env.DATABASE_FAILOVER_URL) throw new RuleError('Chưa cấu hình hai địa chỉ PostgreSQL trên DotoApp.',503);
    await audit(this.pool,administrator.login,'POSTGRES_SWITCH_REQUEST',value.target);
    return this.hostOps.json('master','/pg/switch',value);
  }

  @Get('hosts/:node/wireless')
  async wireless(@Req() req:Request,@Param('node') node:string) {
    const user=await this.actor(req,admin);
    const actor=createHash('sha256').update(user.login).digest('hex');
    return this.hostOps.json(wirelessNode.parse(node),'/wireless?actor='+actor);
  }

  @Post('hosts/:node/wireless')
  async updateWireless(@Req() req:Request,@Param('node') node:string,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    const id=wirelessNode.parse(node);
    const value=wirelessAction.parse(body);
    const actor=createHash('sha256').update(user.login).digest('hex');
    await audit(this.pool,user.login,'WIRELESS_REQUEST',id,{action:value.action});
    return this.hostOps.json(id,'/wireless',{actor,value});
  }

  @Get('usb-screens/:node')
  async usbScreen(@Req() req:Request,@Param('node') node:string) {
    await this.actor(req,admin);
    return this.hostOps.json(ops.nodeKey.parse(node),'/usb-screen');
  }

  @Post('usb-screens/:node')
  async updateUsbScreen(@Req() req:Request,@Param('node') node:string,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    const id=ops.nodeKey.parse(node);
    const settings=screenSettings.parse(body);
    const result=await this.hostOps.json(id,'/usb-screen',settings);
    await audit(this.pool,user.login,'USB_SCREEN_UPDATED',id,{layout:settings.layout,enabled:settings.enabled});
    return result;
  }

  @Post('usb-screens/:node/device')
  async shareDeviceDisplay(@Req() req:Request,@Param('node') node:string,@Body() body:unknown) {
    writeOrigin(req);
    const desktopToken=bearer(req);
    if (!desktopToken||token(req)) throw new RuleError('Chỉ ứng dụng DotoApp desktop được chiếu thông số.',403);
    const user=await this.identity.user(desktopToken,admin);
    const id=wirelessNode.parse(node),value=clientDisplayRequest.parse(body);
    const result=await this.hostOps.json(id,'/usb-screen/device',value,{timeout:4500});
    if (value.action==='start') await audit(this.pool,user.login,'USB_DEVICE_SHARE_STARTED',id,{mode:value.sample.mode});
    return result;
  }

  @Get('usb-screens/:node/assets')
  async usbAssets(@Req() req:Request,@Param('node') node:string) {
    await this.actor(req,admin);
    return this.hostOps.json(ops.nodeKey.parse(node),'/usb-screen/assets');
  }

  @Post('usb-screens/:node/render')
  async renderUsbScreen(@Req() req:Request,@Param('node') node:string,@Body() body:unknown) {
    await this.actor(req,admin);
    return this.hostOps.json(ops.nodeKey.parse(node),'/usb-screen/render',screenRender.parse(body),{timeout:5500});
  }

  @Post('usb-screens/:node/trial')
  async trialUsbScreen(@Req() req:Request,@Param('node') node:string,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    const id=ops.nodeKey.parse(node);
    const trial=screenTrial.parse(body);
    const result=await this.hostOps.json(id,'/usb-screen/trial',trial);
    await audit(this.pool,user.login,trial.settings?'USB_SCREEN_TRIAL_STARTED':'USB_SCREEN_TRIAL_STOPPED',id);
    return result;
  }

  @Post('usb-screens/:node/assets')
  async uploadUsbAsset(@Req() req:Request,@Param('node') node:string,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    const id=ops.nodeKey.parse(node);
    const result=await this.hostOps.json(id,'/usb-screen/assets',screenUpload.parse(body));
    await audit(this.pool,user.login,'USB_SCREEN_ASSET_UPLOADED',id);
    return result;
  }

  @Post('hosts/:node/services')
  async hostService(@Req() req:Request,@Param('node') node:string,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    const value=ops.serviceAction.parse(body);
    const id=ops.nodeKey.parse(node);
    await audit(this.pool,user.login,'SERVICE_ACTION_REQUEST',id,value);
    const result=await this.hostOps.json(id,'/service',value);
    await audit(this.pool,user.login,'SERVICE_ACTION_ACCEPTED',id,value);
    return result;
  }

  @Get('health/ready')
  async ready() {
    if (process.env.DRAIN_FILE && existsSync(process.env.DRAIN_FILE)) throw new RuleError('Node tạm ngừng nhận traffic.',503);
    try {
      const { rows } = await this.pool.query(`SELECT NOT pg_is_in_recovery() AS writable,
        EXISTS(SELECT 1 FROM schema_migrations WHERE name='004_file_access.sql') AS schema_ready`);
      if (rows[0]?.writable && rows[0]?.schema_ready) return { ...this.live(),status:'ready' };
    } catch {
      // Return a readiness signal without exposing DB topology.
    }
    throw new RuleError('Cơ sở dữ liệu chưa sẵn sàng.',503);
  }

  @Post('auth/login')
  @HttpCode(200)
  async signIn(@Req() req:Request,@Res({passthrough:true}) res:Response,@Body() body:unknown) {
    writeOrigin(req);
    const session = await this.identity.login(credentials.parse(body),req.ip ?? 'local');
    res.cookie(cookie,session.token,{...cookieOptions(),maxAge:session.lifetimeSeconds*1000});
    return session.user;
  }

  @Post('auth/desktop/login')
  @HttpCode(200)
  async signInDesktop(@Req() req:Request,@Res({passthrough:true}) res:Response,@Body() body:unknown) {
    // Browser JavaScript cannot omit fetch metadata on a JSON POST or read the native cookie.
    if (!req.is('application/json')||req.headers.origin!==undefined||req.headers.cookie!==undefined||
        req.headers.authorization!==undefined||Object.keys(req.headers).some(name=>name.startsWith('sec-fetch-')))
      throw new RuleError('Đăng nhập Desktop cần kết nối ứng dụng.',403);
    const session=await this.identity.login(credentials.parse(body),req.ip??'local','desktop');
    res.cookie(desktopCookie,session.token,{...cookieOptions(),maxAge:session.lifetimeSeconds*1000});
    return session.user;
  }

  @Get('auth/me')
  me(@Req() req:Request) { return this.actor(req); }

  @Post('auth/password')
  @HttpCode(200)
  async updatePassword(@Req() req:Request,@Res({passthrough:true}) res:Response,@Body() body:unknown) {
    const user=await this.actor(req);
    await this.identity.changePassword(user,passwordChange.parse(body));
    clearSessionCookies(res);
    return {ok:true};
  }

  @Post('auth/logout')
  @HttpCode(200)
  async logout(@Req() req:Request,@Res({passthrough:true}) res:Response) {
    const user = await this.actor(req);
    await this.identity.logout(sessionToken(req).token!,user.login);
    clearSessionCookies(res);
    return { ok:true };
  }

  @Get('stock')
  async stock(@Req() req:Request,@Query() query:unknown) {
    await this.actor(req);
    const {q,limit,offset,deficit}=paging.parse(query);
    return this.inventory.list(q,limit,offset,deficit==='true');
  }

  @Get('dashboard')
  async dashboard(@Req() req:Request) {
    const user=await this.actor(req);
    const { rows }=await this.pool.query(`SELECT
      (SELECT count(*)::int FROM stock) AS sku,
      (SELECT count(*)::int FROM stock s WHERE on_hand < held_orders+held_campaigns+safety+in_transfer+
        COALESCE((SELECT sum(free) FROM allocations a WHERE a.sku=s.sku),0)) AS deficits,
      (SELECT count(*)::int FROM shop_orders WHERE state='OPEN') AS open,
      (SELECT count(*)::int FROM jobs WHERE ($1 OR actor=$2) AND state IN ('READY','RUNNING','RETRYABLE')) AS pending,
      (SELECT count(*)::int FROM jobs WHERE ($1 OR actor=$2) AND state='NEEDS_RECONCILIATION') AS attention`,
    [user.role==='ADMIN',user.login]);
    return rows[0];
  }

  @Post('stock')
  async addStock(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,operators);
    return this.inventory.create(user.login,contracts.productInput.parse(body));
  }

  @Post('stock/count')
  async count(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,operators);
    return this.inventory.count(user.login,contracts.stockInput.parse(body));
  }

  @Post('stock/allocate')
  async allocate(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    return this.inventory.allocate(user.login,allocation.parse(body));
  }

  @Get('mappings')
  async mappingList(@Req() req:Request,@Query() query:unknown) {
    await this.actor(req);
    const {limit,offset}=paging.parse(query);
    return this.inventory.mappings(limit,offset);
  }

  @Get('stock/transfers')
  async listTransfers(@Req() req:Request,@Query() query:unknown) {
    await this.actor(req);
    const {limit,offset}=paging.parse(query);
    return this.transfers.list(limit,offset);
  }

  @Post('stock/transfers')
  async transfer(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    return this.transfers.create(user.login,contracts.transferInput.parse(body));
  }

  @Post('stock/transfers/:id')
  async updateTransfer(@Req() req:Request,@Param('id') id:string,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    return this.transfers.update(user.login,z.uuid().parse(id),contracts.transferUpdate.parse(body));
  }

  @Post('mappings')
  async map(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,operators);
    return this.inventory.map(user.login,contracts.mappingInput.parse(body));
  }

  @Get('orders')
  async listOrders(@Req() req:Request,@Query() query:unknown) {
    await this.actor(req);
    const {q,state,limit,offset}=paging.parse(query);
    return this.orders.list(q,state,limit,offset);
  }

  @Get('orders/freshness')
  async freshness(@Req() req:Request) {
    await this.actor(req);
    return this.orders.watermarks();
  }

  @Post('orders/preview')
  async preview(@Req() req:Request,@Body() body:unknown) {
    await this.actor(req,operators,true);
    const {events,...meta}=this.orders.preview(contracts.importInput.parse(body));
    return { ...meta,total:events.length,preview:events.slice(0,10) };
  }

  @Post('orders/import')
  async import(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,operators,true);
    return this.orders.enqueue(user.login,contracts.importInput.parse(body));
  }

  @Post('orders/return')
  async receive(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,operators);
    const value=returned.parse(body);
    return this.orders.receiveReturn(user.login,value.platform,value.shop,value.orderId,value.evidence);
  }

  @Get('jobs')
  async jobList(@Req() req:Request,@Query() query:unknown) {
    const user=await this.actor(req);
    const {state,limit,offset}=paging.parse(query);
    return this.jobs.list(user,state,limit,offset);
  }

  @Post('jobs/:id/resolve')
  async resolveJob(@Req() req:Request,@Param('id') id:string,@Body() body:unknown) {
    const user=await this.actor(req,admin,true);
    const value=resolve.parse(body);
    return this.jobs.resolve(user.login,z.uuid().parse(id),value.resolution,value.evidence);
  }

  @Get('proposals')
  async proposalList(@Req() req:Request,@Query() query:unknown) {
    await this.actor(req);
    const {kind,limit,offset}=paging.parse(query);
    return this.proposals.list(kind,limit,offset);
  }

  @Post('proposals/campaign')
  async campaign(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,operators);
    return this.proposals.campaign(user.login,contracts.campaignInput.parse(body));
  }

  @Post('proposals/profit')
  async ledger(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,operators);
    const value=contracts.profitInput.parse(body);
    return this.proposals.save(user.login,'PROFIT',value,profit(value));
  }

  @Post('proposals/ads')
  async ads(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,operators);
    const value=contracts.adsInput.parse(body);
    return this.proposals.save(user.login,'ADS',value,adsProposal(value));
  }

  @Post('proposals/seo')
  async seo(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,operators);
    return this.proposals.save(user.login,'SEO',contracts.seoInput.parse(body),{mode:'FACT_REVIEW_REQUIRED'});
  }

  @Post('proposals/content')
  async content(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,operators);
    return this.proposals.save(user.login,'CONTENT',contracts.contentInput.parse(body),{mode:'manual-export'});
  }

  @Post('proposals/:id/review')
  async review(@Req() req:Request,@Param('id') id:string,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    const value=review.parse(body);
    return this.proposals.review(user.login,z.uuid().parse(id),value.decision,value.evidence);
  }

  @Post('proposals/:id/finish')
  async finish(@Req() req:Request,@Param('id') id:string,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    const value=settle.parse(body);
    return this.proposals.finishCampaign(user.login,z.uuid().parse(id),value.confirmedUnsold,value.evidence);
  }

  @Get('providers')
  async providerList(@Req() req:Request) {
    await this.actor(req,admin);
    return this.proposals.providers();
  }

  @Post('providers')
  async saveProvider(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    const value=contracts.providerInput.parse(body);
    return this.proposals.saveProvider(user.login,value.id,value);
  }

  @Get('capabilities')
  async modes(@Req() req:Request) {
    await this.actor(req);
    return capabilities;
  }

  @Get('audit')
  async auditList(@Req() req:Request,@Query() query:unknown) {
    await this.actor(req,admin);
    const {limit,offset}=paging.parse(query);
    return (await this.pool.query('SELECT * FROM audit ORDER BY id DESC LIMIT $1 OFFSET $2',[limit,offset])).rows;
  }
}
