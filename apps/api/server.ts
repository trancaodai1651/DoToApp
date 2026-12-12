import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ArgumentsHost, Catch, HttpException, Module, type ExceptionFilter } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import express, { type Response } from 'express';
import { z } from 'zod';
import { Api } from './controller.js';
import { type Database } from './db.js';
import { RuleError } from './fault.js';
import { Identity } from './identity.js';
import { Inventory } from './inventory.js';
import { Jobs } from './jobs.js';
import { Orders } from './orders.js';
import { Proposals } from './proposals.js';
import { Transfers } from './transfers.js';
import { HostOps } from './host-ops.js';
import { Pilots } from './pilots.js';
import { ShopReports } from './shop-reports.js';
import { FileAccess } from './file-access.js';
import { FolderSyncs } from './folder-syncs.js';
import { ShopBrowser } from './shop-browser.js';
import { Commerce } from './commerce.js';
import { TikTokProductUpdates } from './tiktok-product-updates.js';
import { isPagePath } from '../../packages/ui/routes.js';
import { consoleOrigin } from '../../packages/contracts/infrastructure.js';

@Catch()
class HttpErrors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const res=host.switchToHttp().getResponse<Response>();
    if (error instanceof z.ZodError) {
      res.status(400).json({message:'Kiểm tra lại dữ liệu nhập.',fields:error.issues.map(issue=>issue.path.join('.'))});
    } else if (error instanceof RuleError) {
      res.status(error.status).json({message:error.message});
    } else if (error instanceof HttpException) {
      res.status(error.getStatus()).json({message:'Yêu cầu không hợp lệ.'});
    } else {
      console.error('Lỗi API nội bộ.',error && typeof error==='object' && 'code' in error ? error.code : '');
      res.status(500).json({message:'DotoApp gặp lỗi xử lý yêu cầu.'});
    }
  }
}

export async function makeApp(pool: Database,frontend=fileURLToPath(new URL('../../web/',import.meta.url))) {
  const hostOps=new HostOps();
  @Module({
    controllers:[Api],
    providers:[
      {provide:'DB',useValue:pool},
      {provide:Identity,useValue:new Identity(pool)},
      {provide:Inventory,useValue:new Inventory(pool)},
      {provide:Orders,useValue:new Orders(pool)},
      {provide:Jobs,useValue:new Jobs(pool)},
      {provide:Proposals,useValue:new Proposals(pool)},
      {provide:Transfers,useValue:new Transfers(pool)},
      {provide:HostOps,useValue:hostOps},
      {provide:FileAccess,useValue:new FileAccess(pool,hostOps)},
      {provide:FolderSyncs,useValue:new FolderSyncs(pool,hostOps)},
      {provide:Pilots,useValue:new Pilots(pool)},
      {provide:ShopReports,useValue:new ShopReports(pool)},
      {provide:ShopBrowser,useValue:new ShopBrowser(pool,hostOps)},
      {provide:Commerce,useValue:new Commerce(pool)},
      {provide:TikTokProductUpdates,useValue:new TikTokProductUpdates(pool)},
    ],
  })
  class AppModule {}
  const app=await NestFactory.create(AppModule,{bodyParser:false,logger:['error','warn']});
  app.getHttpAdapter().getInstance().disable('x-powered-by');
  const frameSources=[...new Set((process.env.DOTO_AUTOMATION_FRAME_ORIGINS??'').split(/\s+/)
    .map(origin=>consoleOrigin(origin)).filter(Boolean))];
  app.use((req:express.Request,res:Response,next:express.NextFunction)=>{
    const framePolicy=isPagePath(req.path)&&frameSources.length?
      '; frame-src '+frameSources.join(' '):'';
    if (framePolicy) {
      const allowed=frameSources.map(origin=>'"'+origin+'"').join(' ');
      res.set('Permissions-Policy','local-network=(self '+allowed+'), local-network-access=(self '+allowed+')');
    }
    const scriptPolicy=isPagePath(req.path)?"script-src 'self' 'wasm-unsafe-eval'":"script-src 'self'";
    res.set({
      'Cache-Control':'private, no-store',
      'X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'none'; "+scriptPolicy+"; style-src 'self'; img-src 'self' data: blob: https:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'"+framePolicy,
    });
    next();
  });
  app.use(express.json({limit:'2mb'}));
  if (existsSync(join(frontend,'index.html'))) {
    app.use(express.static(frontend,{cacheControl:false,dotfiles:'deny'}));
    app.use((req:express.Request,res:Response,next:express.NextFunction)=>{
      if ((req.method==='GET'||req.method==='HEAD')&&isPagePath(req.path))
        res.sendFile('index.html',{root:frontend,cacheControl:false,dotfiles:'deny'});
      else next();
    });
  }
  app.useGlobalFilters(new HttpErrors());
  await app.init();
  return app;
}
