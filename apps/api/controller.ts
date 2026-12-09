import { existsSync } from 'node:fs';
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
import { Pilots } from './pilots.js';
import * as ops from '../../packages/contracts/host-ops.js';
import { audit,type Database } from './db.js';
import { RuleError } from './fault.js';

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

function token(req: Request) {
  const match = (req.headers.cookie ?? '').split(';').map(value=>value.trim()).find(value=>value.startsWith(cookie+'='));
  return match?.slice(cookie.length+1);
}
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

@Controller('api')
export class Api {
  constructor(@Inject('DB') private readonly pool: Database, @Inject(Identity) private readonly identity: Identity,
    @Inject(Inventory) private readonly inventory: Inventory, @Inject(Orders) private readonly orders: Orders,
    @Inject(Jobs) private readonly jobs: Jobs, @Inject(Proposals) private readonly proposals: Proposals,
    @Inject(Transfers) private readonly transfers: Transfers, @Inject(HostOps) private readonly hostOps: HostOps,
    @Inject(Pilots) private readonly pilots: Pilots) {}

  private async actor(req: Request, roles: contracts.Role[] = [...guestRoles]) {
    if (req.method!=='GET' && req.method!=='HEAD') writeOrigin(req);
    return this.identity.user(token(req),roles);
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

  @Post('pilots/preview')
  async previewPilot(@Req() req:Request,@Body() body:unknown) {
    await this.actor(req,operators);
    const {platform,shop,totals}=this.pilots.parse(body);
    return {platform,shop,totals};
  }

  @Post('pilots')
  async savePilot(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,operators);
    return this.pilots.save(user.login,body);
  }

  @Get('hosts')
  async hosts(@Req() req:Request) {
    await this.actor(req,admin);
    return this.hostOps.nodes();
  }

  @Get('hosts/:node/files')
  async hostFiles(@Req() req:Request,@Param('node') node:string,@Query() query:unknown) {
    await this.actor(req,admin);
    const value=ops.fileQuery.parse(query);
    const params=new URLSearchParams({root:value.root,path:value.path,q:value.q??'',offset:String(value.offset??0),recursive:value.recursive??'0'});
    return this.hostOps.json(ops.nodeKey.parse(node),'/files?'+params);
  }

  @Get('hosts/:node/trash')
  async hostTrash(@Req() req:Request,@Param('node') node:string,@Query('root') root:string) {
    await this.actor(req,admin);
    return this.hostOps.json(ops.nodeKey.parse(node),'/trash?'+new URLSearchParams({root:ops.nodeKey.parse(root)}));
  }

  @Get('hosts/:node/file')
  async hostDownload(@Req() req:Request,@Res() res:Response,@Param('node') node:string,@Query() query:unknown) {
    const user=await this.actor(req,admin);
    const value=ops.location.parse(query);
    const id=ops.nodeKey.parse(node);
    await audit(this.pool,user.login,'FILES_DOWNLOAD',id,value);
    const upstream=await this.hostOps.download(id,value);
    const name=value.path.split('/').at(-1)??'download';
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
    const user=await this.identity.user(token(req),admin);
    const value=ops.location.parse(query);
    const id=ops.nodeKey.parse(node);
    const size=Number(req.headers['content-length']);
    await audit(this.pool,user.login,'FILES_UPLOAD_REQUEST',id,{...value,size});
    return this.hostOps.upload(id,value,req,size);
  }

  @Post('hosts/:node/mutation')
  async hostMutation(@Req() req:Request,@Param('node') node:string,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    const value=ops.fileMutation.parse(body);
    const id=ops.nodeKey.parse(node);
    await audit(this.pool,user.login,'FILES_MUTATION_REQUEST',id,value);
    return this.hostOps.json(id,'/mutation',value);
  }

  @Post('hosts/copy')
  async hostCopy(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,admin);
    const value=ops.copyRequest.parse(body);
    await audit(this.pool,user.login,'FILES_COPY_REQUEST',value.to.node,value);
    return this.hostOps.copy(value.from,value.to);
  }

  @Get('hosts/:node/services')
  async hostServices(@Req() req:Request,@Param('node') node:string) {
    await this.actor(req,admin);
    return this.hostOps.json(ops.nodeKey.parse(node),'/services');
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
        EXISTS(SELECT 1 FROM schema_migrations WHERE name='003_shop_pilots.sql') AS schema_ready`);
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

  @Get('auth/me')
  me(@Req() req:Request) { return this.actor(req); }

  @Post('auth/password')
  @HttpCode(200)
  async updatePassword(@Req() req:Request,@Res({passthrough:true}) res:Response,@Body() body:unknown) {
    const user=await this.actor(req);
    await this.identity.changePassword(user,passwordChange.parse(body));
    res.clearCookie(cookie,cookieOptions());
    return {ok:true};
  }

  @Post('auth/logout')
  @HttpCode(200)
  async logout(@Req() req:Request,@Res({passthrough:true}) res:Response) {
    const user = await this.actor(req);
    await this.identity.logout(token(req)!,user.login);
    res.clearCookie(cookie,cookieOptions());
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
    await this.actor(req,operators);
    const {events,...meta}=this.orders.preview(contracts.importInput.parse(body));
    return { ...meta,total:events.length,preview:events.slice(0,10) };
  }

  @Post('orders/import')
  async import(@Req() req:Request,@Body() body:unknown) {
    const user=await this.actor(req,operators);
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
    const user=await this.actor(req,admin);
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
