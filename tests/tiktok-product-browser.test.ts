import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp,rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { chromium,type Browser } from 'playwright';
import { build } from 'vite';
import { Commerce } from '../apps/api/commerce.js';
import { setAccount } from '../apps/api/identity.js';
import { migrate } from '../apps/api/migrate.js';
import { makeApp } from '../apps/api/server.js';
import { Pilots } from '../apps/api/pilots.js';
import { createMarketplaceDraft } from '../packages/contracts/commerce.js';
import type { ProductUpdate } from '../packages/contracts/tiktok-product-update.js';

test('Playwright kiểm bảng xem trước, xác nhận và đọc lại trong DotoApp',{
  skip:!process.env.TEST_DATABASE_URL||!process.env.TEST_BROWSER_CHANNEL,timeout:45_000,
},async()=>{
  const databaseUrl=new URL(process.env.TEST_DATABASE_URL!);
  const management=new pg.Pool({connectionString:databaseUrl.href});
  const dbName='doto_browser_'+randomUUID().replaceAll('-','');
  const frontend=await mkdtemp(join(tmpdir(),'.doto-product-browser-'));
  let pool:pg.Pool|undefined,app:Awaited<ReturnType<typeof makeApp>>|undefined,browser:Browser|undefined;
  let created=false;
  try {
    await management.query('CREATE DATABASE '+dbName);
    created=true;
    databaseUrl.pathname='/'+dbName;
    pool=new pg.Pool({connectionString:databaseUrl.href});
    await migrate(pool);
    const actor='seller-browser-fixture',password='playwright test account only';
    await setAccount(pool,actor,password,'ADMIN');
    const source={platform:'TIKTOK_SHOP',shop:'FIXTUREVN',product:'9990001'};
    await pool.query(`INSERT INTO shop_tiktok_observations VALUES($1,'PRODUCTS',$2,$3,now())`,
      [source.shop,source.product,{name:'Tên sản phẩm đang bán'}]);
    const draftId=randomUUID();
    const picture='data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEAAUAmJaQAA3AA/vuUAAA=';
    const draft=createMarketplaceDraft.parse({id:draftId,title:'Tên mới của sản phẩm kiểm thử',description:'Mô tả mới',priceVnd:40000,
      quantity:12,images:[picture],details:{variants:[{id:randomUUID(),name:'Đỏ',sku:'RED',quantity:12,image:picture}]},source,targets:[]});
    await new Commerce(pool).draft(actor,draft);
    await new Pilots(pool).save(actor,{platform:source.platform,shop:source.shop,csv:`Order ID,SKU ID,Order Status,Created Time,Shipped Time,Delivered Time,Quantity,Tracking ID,Shipping Provider Name,Product Name,Variation,Seller SKU,SKU Unit Original Price
SHIP-OLDER,RED,Đã giao,2026-10-03 08:15,2026-10-03 10:20,2026-10-04 09:10,2,TEST-SHIP-OLDER,J&T Express,Ly gốm mẫu,Đỏ / 300 ml,LY-DO,48000
SHIP-NEWER,RED,Đã gửi,2026-10-04 13:42,2026-10-04 16:05,,1,TEST-SHIP-NEWER,SPX,Ly gốm mẫu,Đỏ / 300 ml,LY-DO,48000`});
    await pool.query(`INSERT INTO shop_tiktok_observations (shop,module,remote_id,data,observed_at)
      VALUES($1,'ORDERS','SHIP-UNKNOWN','{"status":"Đã giao","orderState":"DELIVERED"}',now()),
        ($1,'ORDERS','SHIP-PENDING','{"status":"Chờ vận chuyển","orderState":"PENDING_SHIPMENT"}',now()-interval '1 second')`,[source.shop]);
    await build({configFile:fileURLToPath(new URL('../apps/web/vite.config.ts',import.meta.url)),logLevel:'error',
      build:{outDir:frontend,emptyOutDir:true}});
    app=await makeApp(pool,frontend);
    await app.listen(0,'127.0.0.1');
    const base='http://127.0.0.1:'+(app.getHttpServer().address() as AddressInfo).port;
    const api=base+'/api/marketplace/tiktok-product-update';
    const path=base+'/san-pham/ban-nhap/'+draftId;
    process.env.PUBLIC_ORIGIN=base;
    delete process.env.TIKTOK_PRODUCT_WRITE_MODE;
    browser=await chromium.launch({channel:process.env.TEST_BROWSER_CHANNEL});
    let page=await browser.newPage({viewport:{width:1280,height:900}});
    page.setDefaultTimeout(8000);
    const blockedDestinations:string[]=[];
    await page.route('**/*',async route=>{
      if(new URL(route.request().url()).origin===base) await route.continue();
      else {blockedDestinations.push(route.request().url());await route.abort();}
    });
    const login=await page.request.post(base+'/api/auth/login',{headers:{origin:base},data:{login:actor,password}});
    assert.equal(login.status(),200);
    assert.equal((await page.goto(path))?.status(),200);
    await page.getByText('Chưa cấp quyền ghi cho DotoApp',{exact:false}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Xác nhận gửi lên TikTok Shop'}).count(),0);
    assert.equal(await page.getByRole('button',{name:'Xem trước thay đổi'}).count(),0);
    const web=page;
    page=await browser.newPage({viewport:{width:1280,height:900}});
    const desktopLogin=await page.request.post(base+'/api/auth/desktop/login',{data:{login:actor,password}});
    assert.equal(desktopLogin.status(),200);
    const token=desktopLogin.headers()['set-cookie']!.split(';')[0]!.split('=')[1]!;
    page.setDefaultTimeout(8000);
    await page.route('**/*',async route=>{
      if(new URL(route.request().url()).origin===base) await route.continue();
      else {blockedDestinations.push(route.request().url());await route.abort();}
    });
    await page.addInitScript((bearer)=>{
      Object.defineProperty(window,'__TAURI_INTERNALS__',{value:{
        async invoke(command:string,args:{path:string;payload?:unknown}) {
          if(command!=='api_request') throw new Error('Không hỗ trợ lệnh '+command);
          const get=args.payload===null||args.payload===undefined;
          const result=await fetch('/api'+args.path,{method:get?'GET':'POST',credentials:'omit',
            headers:{authorization:'Bearer '+bearer,...(get?{}:{'content-type':'application/json'})},
            body:get?undefined:JSON.stringify(args.payload)});
          return {status:result.status,body:await result.json()};
        },
      }});
    },token);

    const actions:string[]=[];
    let current:ProductUpdate|null=null;
    await page.route(url=>url.href.startsWith(api),async route=>{
      const action=new URL(route.request().url()).pathname.split('/').at(-1);
      if(action==='preview') {
        actions.push(action);
        assert.deepEqual(route.request().postDataJSON(),{draftId,version:1,fields:['title','description','images','variantImages','quantity']});
        current={id:randomUUID(),draftVersion:1,shop:source.shop,product:source.product,state:'PREVIEW',
          plan:{title:{before:'Tên sản phẩm đang bán',after:draft.title},description:{before:'Mô tả cũ',after:draft.description},
            images:{before:[],after:[picture]},variantImages:[{name:'Đỏ',attributeId:'1',valueId:'11',before:'',after:picture}],
            quantity:[{id:'10001',sellerSku:'RED',warehouse:'300',before:20,after:12,sku:'RED',version:1}]},
          createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
      } else if(action==='confirm'||action==='recheck') {
        actions.push(action);
        assert.ok(current);
        assert.deepEqual(route.request().postDataJSON(),{id:current.id});
        current={...current,state:action==='confirm'?'PENDING_REVIEW':'VERIFIED',result:{message:'Kết quả tổng hợp',
          fields:{title:action==='confirm'?'IN_REVIEW':'MATCH',quantity:action==='confirm'?'MATCH':'MATCH_EARLIER'}}};
      } else {
        await route.fulfill({json:{available:true,update:current}});
        return;
      }
      await route.fulfill({json:current});
    });
    await page.goto(base+'/#'+new URL(path).pathname);
    const section=page.getByRole('region',{name:'Cập nhật TikTok Shop'});
    for(const label of ['Tiêu đề','Mô tả','Ảnh sản phẩm','Ảnh phân loại','Số lượng từng phân loại'])
      await section.getByRole('checkbox',{name:label,exact:true}).check();
    await section.getByRole('button',{name:'Xem trước thay đổi'}).click();
    await section.getByRole('cell',{name:'Tên sản phẩm đang bán'}).waitFor();
    const quantity=section.getByRole('row').filter({hasText:'RED · 10001 · Kho 300'});
    assert.deepEqual(await quantity.getByRole('cell').allTextContents(),['20','12']);
    assert.equal(await section.getByRole('img',{name:'Ảnh 1',exact:true}).count(),2);
    const confirm=section.getByRole('button',{name:'Xác nhận gửi lên TikTok Shop'});
    assert.equal(await confirm.isDisabled(),true);
    assert.deepEqual(actions,['preview']);
    await section.getByRole('checkbox',{name:'Tôi đã kiểm tra đúng sản phẩm và các thay đổi trong bảng'}).check();
    await confirm.click();
    await section.getByText('Khớp trong bản đang duyệt',{exact:false}).waitFor();
    await section.getByRole('button',{name:'Đọc lại từ TikTok Shop'}).click();
    await section.getByText('Đã khớp, số lượng hiện đã đổi',{exact:false}).waitFor();
    assert.deepEqual(actions,['preview','confirm','recheck']);
    const desktop=page;
    page=web;
    assert.equal((await page.goto(base+'/kho-don/tu-san'))?.status(),200);
    const grid=page.getByRole('table').filter({has:page.getByRole('columnheader',{name:'Thời gian đặt hàng'})});
    await grid.getByRole('cell',{name:'SHIP-NEWER',exact:true}).waitFor();
    const orderRows=grid.locator('tbody tr');
    assert.deepEqual(await orderRows.locator('td:first-child').allTextContents(),['SHIP-NEWER','SHIP-OLDER','SHIP-UNKNOWN','SHIP-PENDING']);
    assert.match(await orderRows.first().innerText(),/13:42/);
    await page.getByPlaceholder('Tìm theo mã đơn, mã vận đơn hoặc shop').fill('test-ship-older');
    await grid.getByRole('cell',{name:'SHIP-NEWER',exact:true}).waitFor({state:'hidden'});
    await grid.getByRole('cell',{name:'SHIP-OLDER',exact:true}).waitFor();
    assert.deepEqual(await orderRows.locator('td:first-child').allTextContents(),['SHIP-OLDER']);
    await orderRows.first().getByRole('button',{name:'Chi tiết đơn'}).click();
    await page.waitForURL('**/kho-don/tu-san/TIKTOK_SHOP/FIXTUREVN/SHIP-OLDER');
    assert.equal((await page.reload())?.status(),200);
    const timeline=page.locator('.seller-order-page');
    await timeline.getByRole('heading',{name:/^Sản phẩm trong đơn/}).waitFor();
    const items=timeline.getByRole('table');
    for(const name of ['Ly gốm mẫu','Đỏ / 300 ml','LY-DO','2','48.000']) await items.getByText(name,{exact:true}).waitFor();
    const jt=timeline.getByRole('link',{name:'Tra cứu trên J&T Express'});
    const link=new URL((await jt.getAttribute('href'))!);
    assert.equal(link.hostname,'jtexpress.vn');
    assert.equal(link.searchParams.get('billcode'),'TEST-SHIP-OLDER');
    assert.equal(await timeline.getByRole('button',{name:'Cập nhật từ J&T Express'}).count(),0);
    await timeline.getByText('TEST-SHIP-OLDER',{exact:true}).waitFor();
    await timeline.getByText('Đã bàn giao cho đơn vị vận chuyển',{exact:true}).waitFor();
    await timeline.getByText('Đã giao hàng',{exact:true}).waitFor();
    const seller=timeline.getByRole('link',{name:'Mở đơn trong Seller Center'});
    assert.equal(new URL((await seller.getAttribute('href'))!).searchParams.get('id'),'SHIP-OLDER');
    assert.equal(await timeline.getByRole('link',{name:'Sắp xếp vận chuyển trên TikTok'}).count(),0);
    await timeline.getByLabel('Nội dung lưu ý').fill('Kiểm tra đóng gói');
    await timeline.getByRole('button',{name:'Thêm lưu ý',exact:true}).click();
    await timeline.getByText('Kiểm tra đóng gói',{exact:true}).waitFor();
    await page.reload();
    await timeline.getByText('Kiểm tra đóng gói',{exact:true}).waitFor();
    await page.emulateMedia({media:'print'});
    assert.equal(await page.getByRole('heading',{name:'Phiếu đóng gói DotoApp'}).isVisible(),true);
    assert.equal(await timeline.getByRole('heading',{name:'Chi tiết đơn hàng'}).isVisible(),false);
    await page.emulateMedia({media:'screen'});
    await desktop.goto(base+'/#/kho-don/tu-san/TIKTOK_SHOP/FIXTUREVN/SHIP-PENDING');
    const desktopTimeline=desktop.locator('.seller-order-page');
    await desktopTimeline.getByRole('link',{name:'Sắp xếp vận chuyển trên TikTok'}).waitFor();
    await desktopTimeline.getByText('Thao tác tại Seller Center',{exact:true}).click();
    for(const name of ['Sắp xếp vận chuyển và in','Hủy đơn','In giấy tờ của TikTok','Thêm lưu ý trên TikTok','Liên hệ khách hàng'])
      assert.equal(new URL((await desktopTimeline.getByRole('link',{name,exact:true}).getAttribute('href'))!).searchParams.get('id'),'SHIP-PENDING');
    await desktop.getByRole('link',{name:'Quảng cáo',exact:true}).click();
    await desktop.getByText('Nhập báo cáo chính thức',{exact:true}).click();
    await desktop.getByLabel('Mã shop',{exact:true}).fill('DEMO');
    await desktop.getByLabel('Từ ngày',{exact:true}).fill('2026-12-01');
    await desktop.getByLabel('Đến ngày',{exact:true}).fill('2026-12-05');
    await desktop.getByLabel('Dòng tiêu đề',{exact:true}).fill('2');
    await desktop.getByLabel('Tệp báo cáo',{exact:true}).setInputFiles({
      name:'ads-demo.csv',mimeType:'text/csv',
      buffer:Buffer.from('Shop DEMO\nCampaign ID;Campaign name;Cost;Clicks;Buyer phone\n01;"Mẫu; Quảng cáo";1.000;0;0900000000'),
    });
    await desktop.getByRole('button',{name:'Đọc tiêu đề'}).click();
    await desktop.getByRole('button',{name:'Xem trước báo cáo'}).click();
    await desktop.getByRole('cell',{name:'Mẫu; Quảng cáo'}).waitFor();
    assert.equal(await desktop.getByRole('cell',{name:'0900000000'}).count(),0);
    await desktop.getByRole('button',{name:'Xác nhận lưu báo cáo'}).click();
    await desktop.getByText('Đã lưu báo cáo sàn.',{exact:true}).waitFor();
    await page.getByRole('link',{name:'Quảng cáo',exact:true}).click();
    await page.getByRole('cell',{name:'Mẫu; Quảng cáo'}).waitFor();
    assert.equal(await page.getByText('Nhập báo cáo chính thức',{exact:true}).count(),0);
    assert.deepEqual(blockedDestinations,[]);
  } finally {
    await browser?.close();
    await app?.close();
    await pool?.end();
    if(created) await management.query('DROP DATABASE '+dbName);
    await management.end();
    await rm(frontend,{recursive:true,force:true});
  }
});
