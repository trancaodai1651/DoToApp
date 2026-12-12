import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { mkdtemp,rmdir,unlink,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import pg from 'pg';
import { request as apiRequest } from 'playwright';
import { database } from '../apps/api/db.js';
import { setAccount } from '../apps/api/identity.js';
import { migrate } from '../apps/api/migrate.js';
import { makeApp } from '../apps/api/server.js';
import { Jobs } from '../apps/api/jobs.js';
import { ShopBrowser } from '../apps/api/shop-browser.js';
import { HostOps } from '../apps/api/host-ops.js';
import { observationOrderState } from '../packages/adapters/tiktok-observations.js';
import { draftPath,isPagePath,listingPath,orderPage,orderPath,productPage } from '../packages/ui/routes.js';
import { activeIntegrationConsole,privateConsoleUrl,reconcileRejoin,rejoinFailureMessage,rejoinLimitMs,type ClusterOverview,type IntegrationStatus,type SwitchProgress } from '../packages/contracts/infrastructure.js';

test('Giao diện tích hợp theo máy ghi duy nhất và không mở qua Funnel',()=>{
  const host='alpha.example.ts.net';
  const route=host+':8443';
  const serve={TCP:{8443:{HTTPS:true}},Web:{[route]:{Handlers:{'/':{Proxy:'http://127.0.0.1:5678'}}}}};
  const url=privateConsoleUrl('n8n',host+'.',serve);
  assert.equal(url,'https://'+route+'/');
  assert.equal(privateConsoleUrl('n8n',host,{...serve,AllowFunnel:{[route]:true}}),undefined);
  assert.equal(privateConsoleUrl('openclaw',host,serve),undefined);
  assert.equal(privateConsoleUrl('n8n','alpha.example.org',serve),undefined);
  const running:IntegrationStatus={name:'n8n',ready:true,state:'running',writer:true,consoleUrl:url};
  const stopped:IntegrationStatus={name:'n8n',ready:false,state:'stopped',writer:false};
  assert.equal(activeIntegrationConsole('n8n',[{services:[running]},{services:[stopped]}]),url);
  const other={...running,consoleUrl:'https://beta.example.ts.net:8443/'};
  assert.equal(activeIntegrationConsole('n8n',[{services:[stopped]},{services:[other]}]),other.consoleUrl);
  assert.equal(activeIntegrationConsole('n8n',[{services:[running]},{services:[other]}]),undefined);
  assert.equal(activeIntegrationConsole('n8n',[{services:[{...running,writer:false}]}]),undefined);
});

test('Chuyển PostgreSQL theo trạng thái standby thực tế sau khi mất phản hồi',()=>{
  const job:SwitchProgress={target:'backup',from:'master',phase:'rejoining',at:'2026-12-11T00:00:00.000Z',message:'Đang đồng bộ'};
  const at=Date.parse(job.at);
  const nodes:ClusterOverview['nodes']={backup:{role:'primary',cluster:'123456',streaming:true},
    master:{role:'standby',cluster:'123456',streaming:false,promotionReady:true}};
  assert.equal(reconcileRejoin(job,nodes,at+240_000)?.phase,'rejoining');
  assert.equal(reconcileRejoin(job,{...nodes,master:{role:'unknown'}},at+rejoinLimitMs)?.phase,'rejoining');
  assert.equal(reconcileRejoin(job,nodes,at+rejoinLimitMs)?.phase,'failed');
  nodes.master.streaming=true;
  assert.equal(reconcileRejoin(job,nodes,at+rejoinLimitMs+1000)?.phase,'complete');
  assert.equal(reconcileRejoin({...job,phase:'failed',message:rejoinFailureMessage},nodes,at)?.phase,'complete');
  assert.equal(reconcileRejoin({...job,phase:'failed',message:'Lỗi trước khi chuyển'},nodes,at)?.phase,'failed');
  assert.ok(isPagePath('/tu-dong-hoa'));
});

test('URL sản phẩm có thể mở trực tiếp và không bắt nhầm tuyến API hoặc tài nguyên',()=>{
  const draft=randomUUID();
  const path=listingPath({platform:'TIKTOK_SHOP',shop:'Cửa hàng & A',product:'Mẫu/123'});
  assert.deepEqual(productPage(path+'/doi-thu'),{kind:'listing',listing:{platform:'TIKTOK_SHOP',shop:'Cửa hàng & A',product:'Mẫu/123'},compare:true});
  assert.deepEqual(productPage(draftPath(draft)),{kind:'draft',id:draft,compare:false});
  const order={platform:'TIKTOK_SHOP',shop:'Shop A & B',order_id:'ORD/0001'};
  assert.deepEqual(orderPage(orderPath(order)),order);
  assert.ok(isPagePath(orderPath(order)));
  assert.equal(observationOrderState('Đang chờ vận chuyển'),'PENDING_SHIPMENT');
  assert.equal(observationOrderState('Đang chờ gửi hàng'),'PENDING_SHIPMENT');
  for(const page of ['/kho-don/tu-san/','/san-pham/sku',path,draftPath(draft)+'/doi-thu']) assert.ok(isPagePath(page));
  for(const page of ['/api/san-pham','/assets/san-pham.js','/san-pham/shop/SHOPEE/%99/1','/san-pham/khong-ton-tai']) assert.ok(!isPagePath(page));
});

class BrowserHosts extends HostOps {
  calls:string[]=[];
  constructor(private readonly owner:string) {super('');}
  override async browserNodes() {return [this.owner];}
  override async json(node:string,route:string) {this.calls.push(node+route);return {ok:true};}
}

test('pool chọn đầu mối PostgreSQL có quyền ghi và hỗ trợ transaction', {
  skip:!process.env.TEST_DATABASE_URL,timeout:15_000,
},async()=>{
  const prior=process.env.DATABASE_URL,priorAlternate=process.env.DATABASE_FAILOVER_URL;
  const readonly=new URL(process.env.TEST_DATABASE_URL!);
  readonly.searchParams.set('options','-c default_transaction_read_only=on');
  process.env.DATABASE_URL=readonly.href;
  process.env.DATABASE_FAILOVER_URL=process.env.TEST_DATABASE_URL!;
  const pool=database();
  try {
    const {rows}=await pool.query('SHOW transaction_read_only');
    assert.equal(rows[0].transaction_read_only,'off');
    const client=await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('CREATE TEMP TABLE switch_fixture(value integer) ON COMMIT DROP');
      await client.query('INSERT INTO switch_fixture VALUES (1)');
      assert.equal((await client.query('SELECT value FROM switch_fixture')).rows[0].value,1);
      await client.query('ROLLBACK');
    } finally {client.release();}
  } finally {
    await pool.end();
    if (prior===undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL=prior;
    if (priorAlternate===undefined) delete process.env.DATABASE_FAILOVER_URL; else process.env.DATABASE_FAILOVER_URL=priorAlternate;
  }
});

test('HTTP, PostgreSQL và hai worker giữ nhất quán tồn combo, trạng thái và phân quyền', {
  skip:!process.env.TEST_DATABASE_URL,timeout:50_000,
},async()=>{
  const url=new URL(process.env.TEST_DATABASE_URL!);
  const management=new pg.Pool({connectionString:url.href});
  const name='doto_test_'+randomUUID().replaceAll('-','');
  await management.query('CREATE DATABASE '+name);
  url.pathname='/'+name;
  process.env.DATABASE_URL=url.href;
  process.env.PUBLIC_ORIGIN='http://127.0.0.1:4300';
  const pool=database();
  const frontend=await mkdtemp(join(tmpdir(),'.dotoapp-frontend-'));
  await writeFile(join(frontend,'index.html'),'<!doctype html><title>DotoApp</title>');
  let app:Awaited<ReturnType<typeof makeApp>>|undefined;
  try {
    await migrate(pool);
    await migrate(pool);
    const password='integration-only fixture!';
    await setAccount(pool,'operator',password,'ADMIN');
    await setAccount(pool,'reader',password,'VIEWER');
    app=await makeApp(pool,frontend);
    await app.listen(0,'127.0.0.1');
    const port=(app.getHttpServer().address() as AddressInfo).port;
    const origin='http://127.0.0.1:'+port,base=origin+'/api';
    const page=await fetch(origin+'/san-pham/ban-nhap/'+randomUUID()+'/doi-thu');
    assert.equal(page.status,200);
    assert.match(await page.text(),/<title>DotoApp<\/title>/);
    assert.equal((await fetch(origin+'/api/khong-co-tuyen')).status,404);
    assert.equal((await fetch(origin+'/assets/khong-co.js')).status,404);
    let session='';
    const request=(path:string,body?:unknown,config:{origin?:string;cookie?:string;bearer?:string}={})=>fetch(base+path,{
      method:body===undefined?'GET':'POST',headers:{
        ...(config.bearer?{authorization:'Bearer '+config.bearer}:{cookie:config.cookie??session}),
        ...(body===undefined?{}:{origin:config.origin??process.env.PUBLIC_ORIGIN!,'content-type':'application/json'})},
      body:body===undefined?undefined:JSON.stringify(body),
    });
    const login=async(account:string)=>{
      const response=await request('/auth/login',{login:account,password});
      assert.equal(response.status,200);
      assert.match(response.headers.get('set-cookie')!,/HttpOnly.*SameSite=Strict/);
      return response.headers.get('set-cookie')!.split(';')[0]!;
    };
    const get=async(path:string)=>{
      const response=await request(path);
      assert.equal(response.status,200);
      assert.equal(response.headers.get('cache-control'),'private, no-store');
      return response.json();
    };
    const post=async(path:string,body:unknown,expected=201,bearer?:string)=>{
      const response=await request(path,body,{bearer});
      const data=await response.json();
      assert.equal(response.status,expected,JSON.stringify(data));
      return data;
    };
    assert.equal((await request('/stock')).status,401);
    assert.equal((await request('/auth/login',{login:'operator',password},{origin:'https://different.invalid'})).status,403);
    await get('/health/ready');
    session=await login('operator');
    const readonly=await login('reader');
    const native=await apiRequest.newContext();
    const desktopLogin=await native.post(base+'/auth/desktop/login',{data:{login:'operator',password}});
    const desktopCookie=desktopLogin.headers()['set-cookie'];
    const desktopStatus=desktopLogin.status();
    await native.dispose();
    assert.equal(desktopStatus,200);
    assert.match(desktopCookie!,/^dotoapp_desktop_session=.*HttpOnly/);
    const desktop=desktopCookie!.split(';')[0]!.split('=')[1]!;
    const desktopPost=(path:string,body:unknown,expected?:number)=>post(path,body,expected,desktop);
    assert.equal((await request('/auth/me',undefined,{bearer:desktop})).status,200);
    assert.equal((await request('/auth/desktop/login',{login:'operator',password})).status,403);
    assert.equal((await request('/orders/preview',{})).status,403);
    assert.equal((await request('/orders/preview',{},{bearer:session.split('=')[1]})).status,401);
    assert.equal((await request('/orders/preview',{},{cookie:'dotoapp_session='+desktop})).status,401);
    const ads={kind:'ADS',platform:'TIKTOK_SHOP',shop:'DEMO',from:'2026-12-01',to:'2026-12-05',
      rows:[{campaignId:'1000',campaign:'Mẫu',spend:'1.000',roas:'0'},{campaignId:'1001',spend:'0'}]};
    assert.equal((await request('/marketplace/reports',ads)).status,403);
    const uploads=await Promise.all([desktopPost('/marketplace/reports',ads),
      desktopPost('/marketplace/reports',{...ads,rows:[ads.rows[1],{roas:'0',spend:'1.000',campaign:'Mẫu',campaignId:'1000'}]})]);
    assert.equal(uploads[0].id,uploads[1].id);
    assert.equal(uploads.filter(value=>value.duplicate).length,1);
    assert.equal((await get('/marketplace/reports?kind=ADS')).length,1);
    assert.equal((await get('/marketplace/reports?kind=ADS&id='+uploads[0].id)).count,2);
    const flash={...ads,kind:'FLASH_SALE',platform:'SHOPEE',rows:[{productId:'123',promotionPrice:'24.000',sold:'0'}]};
    const savedFlash=await desktopPost('/marketplace/reports',flash);
    const reportDetails=await get('/marketplace/reports?kind=FLASH_SALE&id='+savedFlash.id);
    assert.deepEqual(reportDetails.rows,flash.rows);
    await desktopPost('/marketplace/reports',{...ads,kind:'FLASH_SALE'},400);
    await desktopPost('/marketplace/reports',{...ads,rows:[{campaignId:'1000',phone:'0900000000'}]},400);
    const report=`Order ID,SKU ID,Order Status,Created Time,RTS Time,Shipped Time,Delivered Time,Quantity,Tracking ID,Shipping Provider Name,Buyer Phone,Product Name,Variation,Seller SKU,Order Amount,Shipping Fee After Discount,SKU Subtotal After Discount,Payment Method,Warehouse Name
ORDER-OLD,ITEM,Đã giao,2026-10-03 08:20:00,2026-10-03 09:20:00,2026-10-03 10:10:00,2026-10-04 15:30:00,1,TEST-TRACK-OLD,J&T Express,0900000000,Ly gốm,Đỏ,LY-DO,220000,20000,50000,COD,Kho mẫu
ORDER-OLD,ITEM-2,Đã giao,2026-10-03 08:20:00,2026-10-03 09:20:00,2026-10-03 10:10:00,2026-10-04 15:30:00,3,TEST-TRACK-OLD,J&T Express,0900000000,Ly gốm,Xanh,LY-XANH,220000,20000,150000,COD,Kho mẫu
ORDER-NEW,ITEM,Đã gửi,04/10/2026 08:40,,2026-10-04 10:00:00,,1,TEST-TRACK-NEW,SPX,0900000001,Ly gốm,Đỏ,LY-DO,50000,0,50000,COD,Kho mẫu`;
    const exportInput={platform:'TIKTOK_SHOP',shop:'FIXTUREVN',csv:report};
    assert.equal((await desktopPost('/pilots/preview',exportInput)).totals.withOrderTime,2);
    await desktopPost('/pilots',exportInput);
    assert.equal((await desktopPost('/pilots',exportInput)).duplicate,true);
    await pool.query(`INSERT INTO shop_tiktok_observations(shop,module,remote_id,data,observed_at) VALUES
      ('FIXTUREVN','ORDERS','ORDER-OLD','{"status":"Đang vận chuyển","orderState":"IN_TRANSIT"}',now()-interval '2 hours'),
      ('FIXTUREVN','ORDERS','ORDER-UNKNOWN','{"status":"Đã giao","orderState":"DELIVERED"}',now())`);
    await pool.query(`UPDATE shop_tiktok_observations SET data='{"status":"Đã giao","orderState":"DELIVERED"}',observed_at=now()
      WHERE remote_id='ORDER-OLD'`);
    await pool.query(`UPDATE shop_tiktok_observations SET observed_at=now() WHERE remote_id='ORDER-OLD'`);
    const sorted=await get('/marketplace/orders');
    assert.deepEqual(sorted.map((order:{order_id:string})=>order.order_id),['ORDER-NEW','ORDER-OLD','ORDER-UNKNOWN']);
    assert.equal(sorted[0].placed_at,'2026-10-04T01:40:00.000Z');
    assert.equal(sorted[2].placed_at,null);
    assert.equal((await get('/marketplace/orders?limit=1&offset=1'))[0].order_id,'ORDER-OLD');
    const fulfillment=await get('/marketplace/order-fulfillment?platform=TIKTOK_SHOP&shop=FIXTUREVN&order=ORDER-OLD');
    assert.deepEqual(fulfillment.shipments,[{trackingCode:'TEST-TRACK-OLD',carrier:'J&T Express'}]);
    assert.equal(fulfillment.itemSource,'EXPORT');
    assert.deepEqual(fulfillment.summary,{total:'220000',shipping:'20000',itemsTotal:'200000',payment:'COD',warehouse:'Kho mẫu'});
    const notePath='/marketplace/order-fulfillment/notes';
    const note={platform:'TIKTOK_SHOP',shop:'FIXTUREVN',order:'ORDER-OLD',noteId:randomUUID(),note:'Kiểm gói hàng'};
    assert.equal((await request(notePath,note,{cookie:readonly})).status,403);
    const savedNote=await post(notePath,note);
    assert.deepEqual(await post(notePath,note),savedNote);
    await post(notePath,{...note,note:'Nội dung khác'},409);
    await post(notePath,{...note,shop:'OTHER'},404);
    assert.deepEqual((await get('/marketplace/order-fulfillment?platform=TIKTOK_SHOP&shop=FIXTUREVN&order=ORDER-OLD')).notes.map((x:{note:string})=>x.note),[note.note]);
    assert.deepEqual(fulfillment.items,[
      {sku:'ITEM-2',name:'Ly gốm',variation:'Xanh',sellerSku:'LY-XANH',quantity:3},
      {sku:'ITEM',name:'Ly gốm',variation:'Đỏ',sellerSku:'LY-DO',quantity:1},
    ]);
    assert.deepEqual((await get('/marketplace/orders?q=test-track-old')).map((order:{order_id:string})=>order.order_id),['ORDER-OLD']);
    const refreshPath='/marketplace/order-fulfillment/refresh';
    const shipment={platform:'TIKTOK_SHOP',shop:'FIXTUREVN',order:'ORDER-OLD',trackingCode:'TEST-TRACK-OLD'};
    assert.equal((await request(refreshPath,shipment,{cookie:readonly})).status,403);
    await desktopPost(refreshPath,{...shipment,trackingCode:'TEST-TRACK-NEW'},404);
    await desktopPost(refreshPath,shipment,409);
    const {testCarrier}=await import('./tracking-fixture.js');
    await testCarrier(pool,()=>desktopPost(refreshPath,shipment),()=>desktopPost(refreshPath,shipment,502),
      ()=>get('/marketplace/order-fulfillment?platform=TIKTOK_SHOP&shop=FIXTUREVN&order=ORDER-OLD'));
    assert.deepEqual(fulfillment.milestones.map((event:{kind:string})=>event.kind),['READY','SHIPPED','DELIVERED']);
    assert.deepEqual(fulfillment.observations.map((event:{state:string})=>event.state),['IN_TRANSIT','DELIVERED']);
    assert.doesNotMatch(JSON.stringify(fulfillment),/0900000000/);
    const anotherShop=await request('/marketplace/order-fulfillment?platform=TIKTOK_SHOP&shop=OTHER&order=ORDER-OLD');
    assert.equal(anotherShop.status,404);
    await desktopPost('/pilots',{...exportInput,csv:report.replaceAll('08:20:00','08:30:00')},409);
    await desktopPost('/pilots/preview',{...exportInput,csv:report.replace('04/10/2026 08:40','31/02/2026 08:40')},400);
    const snapshots=await pool.query('SELECT count(*)::int AS total FROM shop_pilot_snapshots');
    assert.equal(snapshots.rows[0].total,1);
    const draftId=randomUUID(),variantId=randomUUID(),competitorId=randomUUID();
    const product={id:draftId,title:'Ly gốm mẫu',description:'Ly gốm 300 ml dùng thử trong bộ kiểm tra.',priceVnd:48_000,quantity:12,
      images:['https://example.test/ly.jpg'],details:{category:'Nhà cửa / Ly',brand:'Mẫu',origin:'Việt Nam',organization:'Hợp tác xã mẫu',
        organizationAddress:'Địa chỉ tổng hợp',weightGrams:400,maxPerOrder:4,variants:[{id:variantId,name:'Đỏ / 300 ml',sku:'LY-DO',
          quantity:12,image:'https://example.test/ly-do.jpg'}]},targets:[]};
    await post('/marketplace/product-drafts',{...product,quantity:11},400);
    await post('/marketplace/product-drafts',product);
    assert.equal((await request('/marketplace/product-draft?id='+draftId,undefined,{cookie:readonly})).status,403);
    const draft=await get('/marketplace/product-draft?id='+draftId);
    assert.deepEqual(draft.details,product.details);
    const competitor={draftId,id:competitorId,platform:'SHOPEE',shopName:'Gian hàng mẫu',title:'Ly gốm cùng loại',category:'Nhà cửa / Ly',
      sameProduct:true,url:'https://shopee.vn/example-i.1.2',observedDate:'2026-12-10',priceVnd:50_000,shippingVnd:0,rating:4.8,sales:20};
    assert.equal((await request('/marketplace/competitor',competitor,{cookie:readonly})).status,403);
    await post('/marketplace/competitor',competitor);
    assert.equal((await get('/marketplace/product-draft?id='+draftId)).competitors[0].priceVnd,50_000);
    const {targets,...editable}=product;
    await post('/marketplace/product-drafts/edit',{...editable,version:1,details:{...product.details,brand:'Mẫu mới'}});
    await post('/marketplace/product-drafts/edit',{...editable,version:1},409);
    const {details,...legacy}=editable;
    await post('/marketplace/product-drafts/edit',{...legacy,version:2,quantity:10},409);
    await post('/marketplace/product-drafts/edit',{...legacy,version:2,title:'Ly gốm đã chỉnh'});
    assert.equal((await get('/marketplace/product-draft?id='+draftId)).details.brand,'Mẫu mới');
    await post('/marketplace/competitor/remove',{draftId,id:competitorId});
    assert.deepEqual((await get('/marketplace/product-draft?id='+draftId)).competitors,[]);
    assert.equal((await request('/shop-browser',undefined,{cookie:readonly})).status,403);
    assert.equal((await request('/shop-browser',{platform:'SHOPEE'},{origin:'https://different.invalid'})).status,403);
    assert.deepEqual(await get('/shop-browser'),{available:false,sessions:[]});
    assert.equal((await request('/infrastructure/integrations',undefined,{cookie:readonly})).status,403);
    assert.equal((await request('/infrastructure/integrations/backup/n8n',{action:'start'},{cookie:readonly})).status,403);
    const workerA=new BrowserHosts('alpha'),workerB=new BrowserHosts('beta');
    const firstApi=new ShopBrowser(pool,workerA),secondApi=new ShopBrowser(pool,workerB);
    const shopSession=await firstApi.create('operator','SHOPEE');
    assert.equal((await secondApi.create('operator','SHOPEE')).id,shopSession.id);
    const frame={action:'frame',id:shopSession.id,controller:randomUUID()} as const;
    await assert.rejects(()=>secondApi.action('reader',frame),{status:404});
    await secondApi.action('operator',frame);
    assert.deepEqual(workerB.calls,['alpha/shop-browser/action']);
    await secondApi.action('operator',{action:'cancel',id:shopSession.id});
    await assert.rejects(()=>firstApi.action('operator',frame),{status:404});
    const item={name:'Áo',unit:'cái',warehouse:'K1',cost:10000,onHand:20,safety:1,components:[]};
    assert.equal((await request('/stock',{...item,sku:'AO'},{cookie:readonly})).status,403);
    await post('/stock',{...item,sku:'AO'});
    await post('/stock',{...item,sku:'COMBO',onHand:0,safety:0,components:[{sku:'AO',quantity:2}]});
    await post('/mappings',{platform:'SHOPEE',shop:'SHOP',product:'P',variant:'V',sku:'COMBO',warehouse:'K1',unit:'cái'});
    assert.equal((await get('/stock?q=ao'))[0].unallocated,19);
    await post('/stock/allocate',{sku:'AO',platform:'SHOPEE',shop:'SHOP',quantity:18,version:1,
      observedAt:new Date(Date.now()-10000).toISOString(),evidence:'Đối chiếu ảnh chụp đã ẩn dữ liệu'});
    await post('/stock/count',{sku:'AO',onHand:20,safety:0,version:1,reason:'Dữ liệu cũ'},409);
    const header='order_id,status,updated_at,product_id,variant_id,quantity\n';
    const observedAt=new Date(Date.now()-5000).toISOString();
    const times=[30000,29000,28000].map(ms=>new Date(Date.now()-ms).toISOString());
    const event=(id:string,state:string,time:string,quantity=3,variant='V')=>[id,state,time,'P',variant,quantity].join(',')+'\n';
    const input=(data:string)=>({platform:'SHOPEE',shop:'SHOP',observedAt,csv:header+data});
    const initial=input(event('D1','OPEN',times[0]!));
    assert.equal((await desktopPost('/orders/preview',initial)).total,1);
    const first=await desktopPost('/orders/import',initial);
    const duplicate=await desktopPost('/orders/import',initial);
    assert.equal(first.id,duplicate.id);
    const jobs=new Jobs(pool);
    await jobs.markOrderWorkerAlive('worker-A');
    assert.equal(await jobs.work('worker-B:1','worker-A'),false);
    const worked=await Promise.all([jobs.work('worker-A'),jobs.work('worker-B')]);
    assert.equal(worked.filter(Boolean).length,1);
    assert.equal((await get('/stock?q=AO'))[0].held_orders,6);
    const losing=input(event('D2','OPEN',times[1]!,1)+event('D3','OPEN',times[1]!,1,'missing'));
    const problem=await desktopPost('/orders/import',losing);
    await pool.query(`UPDATE jobs SET state='RUNNING',owner='worker-A:1',lease_until=now()-interval '1 second'
      WHERE id=$1`,[first.id]);
    assert.equal(await jobs.work('worker-B:1','worker-A'),false);
    await pool.query(`UPDATE jobs SET state='RUNNING',lease_until=now()+interval '60 seconds',
      owner='worker-A:1' WHERE id=$1`,[first.id]);
    assert.equal(await jobs.work('worker-B:1','worker-A'),true);
    await pool.query(`UPDATE jobs SET state='SUCCEEDED',owner=NULL,lease_until=NULL WHERE id=$1`,[first.id]);
    assert.equal((await get('/orders')).length,1);
    assert.equal((await get('/jobs')).find((job:{id:string})=>job.id===problem.id).state,'NEEDS_RECONCILIATION');
    const snapshot=(await get('/stock?q=AO'))[0];
    await post('/stock/allocate',{sku:'AO',platform:'SHOPEE',shop:'SHOP',quantity:13,version:snapshot.version,
      observedAt,evidence:'Đã kiểm lại tồn trên sàn'},409);
    const interrupted=await desktopPost('/orders/import',input(event('D1','SHIPPED',times[2]!)));
    const abandonedToken=randomUUID();
    await pool.query(`UPDATE jobs SET state='RUNNING',owner='worker-A:1',lease_token=$2,
      lease_until=now()+interval '60 seconds',attempts=1 WHERE id=$1`,[interrupted.id,abandonedToken]);
    await pool.query(`UPDATE periodic_maintenance SET last_run=now()-interval '16 seconds'
      WHERE task='order_import_worker:worker-A'`);
    assert.equal(await jobs.work('worker-B:1','worker-A'),false);
    await pool.query("UPDATE jobs SET lease_until=now()-interval '1 second' WHERE id=$1",[interrupted.id]);
    const takeovers=await Promise.all([jobs.work('worker-B:1','worker-A'),jobs.work('worker-B:2','worker-A')]);
    assert.equal(takeovers.filter(Boolean).length,1);
    assert.equal((await pool.query(`SELECT count(*)::int AS count FROM audit
      WHERE action='IMPORT_SUCCEEDED' AND subject=$1`,[interrupted.id])).rows[0].count,1);
    await desktopPost('/orders/import',input(event('D1','OPEN',times[1]!)));
    await jobs.markOrderWorkerAlive('worker-A');
    assert.equal(await jobs.work('worker-B:1','worker-A'),false);
    assert.equal(await jobs.work('worker-A:1'),true);
    assert.equal((await get('/orders'))[0].state,'SHIPPED');
    assert.equal((await get('/stock?q=AO'))[0].on_hand,14);
    await post('/orders/return',{platform:'SHOPEE',shop:'SHOP',orderId:'D1',evidence:'Đã đủ hàng, nguyên vẹn'});
    await post('/orders/return',{platform:'SHOPEE',shop:'SHOP',orderId:'D1',evidence:'Đã đủ hàng, nguyên vẹn'},409);
    assert.equal((await get('/stock?q=AO'))[0].on_hand,20);
    const transfer=await post('/stock/transfers',{sku:'AO',
      source:{platform:'SHOPEE',shop:'SHOP'},destination:{platform:'TIKTOK_SHOP',shop:'TIK'},
      quantity:3,evidence:'Lưu ảnh dự định và số nguồn đã quan sát'});
    const confirm=(action:string,expected=201)=>post('/stock/transfers/'+transfer.id,{action,evidence:'Bằng chứng kiểm tra số thực tế trên sàn'},expected);
    await confirm('DESTINATION_CONFIRMED',409);
    await confirm('SOURCE_CONFIRMED');
    assert.equal((await get('/stock?q=AO'))[0].in_transfer,3);
    await confirm('UNCERTAIN');
    assert.equal((await get('/stock/transfers'))[0].blocked,true);
    await confirm('DESTINATION_CONFIRMED');
    assert.equal((await get('/stock?q=AO'))[0].in_transfer,0);
    assert.equal((await get('/dashboard')).attention,1);
    const out=await request('/auth/logout',{});
    assert.equal(out.status,200);
    const cleared=out.headers.getSetCookie().map(value=>value.match(/Path=([^;]+)/)?.[1]).sort();
    assert.deepEqual(cleared,['/OpenClaw','/api','/n8n']);
    assert.equal((await request('/auth/me')).status,401);
  } finally {
    await app?.close();
    await pool.end();
    await management.query('DROP DATABASE '+name);
    await management.end();
    await unlink(join(frontend,'index.html'));
    await rmdir(frontend);
  }
});
