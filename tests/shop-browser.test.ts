import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes,randomUUID } from 'node:crypto';
import pg from 'pg';
import { chromium } from 'playwright';
import { browserAction } from '../packages/contracts/shop-browser.js';
import { sellerDestination } from '../apps/worker/shop-egress.js';
import { database } from '../apps/api/db.js';
import { migrate } from '../apps/api/migrate.js';
import { setAccount } from '../apps/api/identity.js';
import { openShopState,sealBrowserCheckpoint,sealShopState } from '../apps/worker/shop-state.js';
import { runShopPilot } from '../apps/worker/shop-sync.js';
import { verifyShopeeLogin } from '../apps/worker/shop-reader.js';
import { createMarketplaceDraft } from '../packages/contracts/commerce.js';
import { ShopBrowser } from '../apps/api/shop-browser.js';
import { Commerce } from '../apps/api/commerce.js';
import { HostOps } from '../apps/api/host-ops.js';
import { parseObservations } from '../packages/adapters/tiktok-observations.js';
import { shopLoginControls,shopLoginFields,shopVerification,submitShopCredentials,useShopLoginControl } from '../apps/worker/shop-login.js';

test('kênh đăng nhập giới hạn đích HTTPS và chỉ nhận thao tác của người dùng',()=>{
  assert.equal(sellerDestination('TIKTOK_SHOP','seller-vn.tiktok.com:443'),'seller-vn.tiktok.com');
  assert.equal(sellerDestination('SHOPEE','banhang.shopee.vn:443'),'banhang.shopee.vn');
  for (const address of ['banhang.shopee.vn:80','banhang.shopee.vn.test:443','127.0.0.1:443','100.64.0.5:443','[::1]:443']) {
    assert.equal(sellerDestination('SHOPEE',address),undefined);
  }
  assert.equal(sellerDestination('SHOPEE','seller-vn.tiktok.com:443'),undefined);
  const action={action:'input',id:randomUUID(),controller:randomUUID()};
  assert.equal(browserAction.safeParse({...action,gesture:{type:'text',text:'fixture'}}).success,true);
  assert.equal(browserAction.safeParse({...action,gesture:{type:'click',x:1200,y:0}}).success,false);
  assert.equal(browserAction.safeParse({...action,gesture:{type:'goto',url:'https://example.invalid'}}).success,false);
  assert.equal(browserAction.safeParse({...action,gesture:{type:'login',field:'password'}}).success,true);
  assert.equal(browserAction.safeParse({...action,gesture:{type:'login',field:'password',password:'fixture'}}).success,false);
  assert.equal(browserAction.safeParse({action:'credentials',id:action.id,controller:action.controller,account:'fixture',password:'fixture'}).success,true);
  assert.equal(shopLoginFields('SHOPEE',new URL('https://accounts.shopee.vn/seller/login'))?.password,'input[name="password"][type="password"]');
  assert.equal(shopLoginFields('SHOPEE',new URL('https://seller-vn.tiktok.com/account/login')),undefined);
  assert.equal(shopLoginFields('TIKTOK_SHOP',new URL('https://seller-vn.tiktok.com.account.test/account/login')),undefined);
  assert.equal(shopLoginFields('TIKTOK_SHOP',new URL('https://seller-vn.tiktok.com/homepage')),undefined);
  assert.equal(shopLoginFields('TIKTOK_SHOP',new URL('https://www.tiktok.com/login/phone-or-email/phone-password'))?.password,'input[type="password"]');
  assert.equal(shopLoginFields('TIKTOK_SHOP',new URL('https://www.tiktok.com/login/phone-or-email/reset-password')),undefined);
});

test('phím tắt chọn đúng ô tài khoản và mật khẩu của mỗi sàn',{
  skip:!process.env.TEST_BROWSER_CHANNEL,timeout:20_000,
},async()=>{
  const browser=await chromium.launch({channel:process.env.TEST_BROWSER_CHANNEL});
  try {
    const page=await browser.newPage();
    const forms=[
      {platform:'TIKTOK_SHOP',url:'https://seller-vn.tiktok.com/account/login',account:'email',input:'type="email" autocomplete="username"'},
      {platform:'SHOPEE',url:'https://accounts.shopee.vn/seller/login',account:'loginKey',input:'type="text"'},
    ] as const;
    for (const {platform,url,account,input} of forms) {
      await page.route(url,route=>route.fulfill({body:`<!doctype html><meta charset="utf-8">
        <form><input name="${account}" ${input}><input name="password" type="password"><button>Đăng nhập</button></form>
        <output id="result"></output><script>
          document.querySelector('form').onsubmit=event=>{
            event.preventDefault();
            document.querySelector('#result').textContent=event.target.elements.password.value==='fixture-password'?'submitted':'wrong';
          };
        </script>`,contentType:'text/html; charset=utf-8'}));
      await page.goto(url);
      assert.deepEqual(await shopLoginControls(page,platform),{account:true,password:true,switchPassword:false});
      await useShopLoginControl(page,platform,'account');
      assert.equal(await page.locator(':focus').getAttribute('name'),account);
      await page.keyboard.insertText('fixture');
      await useShopLoginControl(page,platform,'password');
      assert.equal(await page.locator(':focus').getAttribute('type'),'password');
      assert.equal(await page.locator(':focus').inputValue(),'');
      assert.equal(await page.locator('[name="'+account+'"]').inputValue(),'fixture');
      await submitShopCredentials(page,platform,platform==='TIKTOK_SHOP'?'fixture@example.test':'fixture','fixture-password');
      assert.equal(await page.locator('#result').textContent(),'submitted');
      if (platform==='TIKTOK_SHOP') {
        await page.setContent('<h1>Xác minh 2 bước</h1><input type="text" name="verification-code">');
        assert.equal(await shopVerification(page,platform),'VERIFY');
        await page.setContent('<h1>Xác minh 2 bước</h1><div role="alert">Không thể đăng nhập. Hãy cập nhật lên phiên bản ứng dụng mới nhất để tiếp tục.</div>');
        assert.equal(await shopVerification(page,platform),'UPDATE_REQUIRED');
        assert.equal(await shopVerification(page,'SHOPEE'),undefined);
        await page.setContent('<h1>Xác minh 2 bước</h1><div style="display:none">Không thể đăng nhập. Hãy cập nhật lên phiên bản ứng dụng mới nhất để tiếp tục.</div>');
        assert.equal(await shopVerification(page,platform),'VERIFY');
        await page.evaluate(async()=>{
          localStorage.setItem('fixture-session','keep');
          const cache=await new Promise<IDBDatabase>((resolve,reject)=>{
            const request=indexedDB.open('fixture-product-cache',1);
            request.onupgradeneeded=()=>request.result.createObjectStore('products');
            request.onsuccess=()=>resolve(request.result);
            request.onerror=()=>reject(request.error);
          });
          await new Promise<void>((resolve,reject)=>{
            const transaction=cache.transaction('products','readwrite');
            transaction.objectStore('products').put('x'.repeat(5*1024*1024),'catalog');
            transaction.oncomplete=()=>resolve();
            transaction.onerror=()=>reject(transaction.error);
          });
          cache.close();
        });
        const key=randomBytes(32),binding=[randomUUID(),platform];
        const compact=await sealBrowserCheckpoint(page.context(),key,binding,{code:'VN123ABC',url});
        assert.ok(compact.length<10_000);
        const {storage}=openShopState(key,binding,compact);
        assert.deepEqual(storage.origins[0]?.localStorage,[{name:'fixture-session',value:'keep'}]);
      }
    }
  } finally {await browser.close();}
});

test('trạng thái shop mã hóa ràng buộc với phiên và owner',()=>{
  const key=randomBytes(32);
  const binding=[randomUUID(),'fixture','master','TIKTOK_SHOP'];
  const state={storage:{cookies:[],origins:[]},identity:{code:'VN123ABC',url:'https://seller-vn.tiktok.com/fixture-profile'}};
  const saved=sealShopState(key,binding,state);
  assert.deepEqual(openShopState(key,binding,saved),state);
  assert.throws(()=>openShopState(key,[binding[0]!,'fixture','backup','TIKTOK_SHOP'],saved));
  assert.throws(()=>parseObservations('ORDERS',[['ID đơn hàng: 10000000\nID đơn hàng: 10000001','','Đã giao']]));
});

test('hai worker đọc đúng shop qua Chromium, giữ dữ liệu riêng và lưu bản nháp nhiều sàn',{
  skip:!process.env.TEST_DATABASE_URL||!process.env.TEST_BROWSER_CHANNEL,timeout:70_000,
},async()=>{
  const url=new URL(process.env.TEST_DATABASE_URL!);
  const admin=new pg.Pool({connectionString:url.href});
  const name='doto_tiktok_'+randomUUID().replaceAll('-','');
  await admin.query('CREATE DATABASE '+name);
  url.pathname='/'+name;
  process.env.DATABASE_URL=url.href;
  const db=database();
  let browser:Awaited<ReturnType<typeof chromium.launch>>|undefined;
  try {
    await migrate(db);
    await setAccount(db,'fixture','integration-only fixture!','ADMIN');
    const key=randomBytes(32),id=randomUUID();
    const origin='https://seller-vn.tiktok.com';
    const sealed=sealShopState(key,[id,'fixture','master','TIKTOK_SHOP'],{storage:{cookies:[],origins:[]},
      identity:{code:'VN123ABC',url:origin+'/account/profile'}});
    await db.query(`INSERT INTO shop_browser_sessions(id,actor,owner_node,platform,state,sealed_state)
      VALUES($1,'fixture','master','TIKTOK_SHOP','REVIEW',$2)`,[id,sealed]);
    browser=await chromium.launch({channel:process.env.TEST_BROWSER_CHANNEL});
    const commerce=new Commerce(db);
    let code='VN123ABC',orderState='Đang chờ lấy hàng';
    const open=async()=>{
      const context=await browser!.newContext();
      const documents:Record<string,string>={
        '/account/profile':'<div>Shop Code: <span>'+code+'</span></div>',
        '/product/manage':`<table><tr><th></th><th>Sản phẩm</th><th>Trạng thái</th><th>Hàng có sẵn</th></tr><tr><td></td><td>Sản phẩm mẫu<br>ID:10000000<br>SKU mẫu</td><td>Trực tuyến<br>Hiển thị: 1,000</td><td>1,000</td></tr><tr><td colspan="4"></td></tr></table>`,
        '/order':`<button role="tab" aria-selected="false" onclick="this.setAttribute('aria-selected','true'); document.querySelector('.custom_scroll_table').hidden=false">Tất cả</button>
          <div class="custom_scroll_table" hidden>
            <table><tr><th>Order ID</th><th>Order Status</th><th>Người nhận</th></tr></table>
            <table><tr><td><a href="/order/detail?id=20000000">20000000</a><br>01/12/2026</td><td>${orderState}</td><td>Người nhận mẫu</td></tr></table>
          </div>
          <ul><li class="p-pagination-item-active" aria-label="Trang 1">1</li><li class="p-pagination-item-next" aria-label="Tiếp theo" onclick="
            document.querySelector('.p-pagination-item-active').setAttribute('aria-label','Trang 2');
            document.querySelector('.custom_scroll_table a').textContent='20000001';
            document.querySelector('.custom_scroll_table td+td').textContent='Đã hủy';
            this.classList.add('p-pagination-item-disabled');
          ">Tiếp theo</li></ul>`,
        '/order/return':`<button role="tab" aria-selected="true">Tất cả</button>
          <table class="_listTableContainer_fixture"><tbody>
            <tr class="_TBodyRowHeader_fixture"><td colspan="5"><div><div>ID đơn hàng</div><span>:</span><div>20000001</div></div></td></tr>
            <tr class="_TBodyRowData_fixture"><td>Chỉ hoàn tiền</td><td>Lý do mẫu</td><td>Yêu cầu hoàn tiền đã hoàn tất</td><td></td><td>Hoàn tiền</td></tr>
            <tr class="_TBodyRowHeader_fixture"><td colspan="5"><div><div>ID đơn hàng</div><div>20000001</div></div></td></tr>
            <tr class="_TBodyRowData_fixture"><td>Trả hàng và hoàn tiền</td><td>Lý do mẫu</td><td>Đã đóng yêu cầu</td><td></td><td>Hoàn tiền</td></tr>
          </tbody></table><ul><li class="core-pagination-item-active" aria-label="Trang 1">1</li>
            <li class="core-pagination-item-next core-pagination-item-disabled" aria-label="Tiếp theo">Tiếp theo</li></ul>`,
      };
      await context.route('**/*',async route=>{
        const request=new URL(route.request().url());
        const shopee:Record<string,string>={
          '/':'<h1>Kênh Người Bán</h1>',
          '/portal/settings/shop/profile':`<button onclick="window.open('https://shopee.vn/shop/123456')">Xem Shop</button>`,
          '/portal/product/list/live/all':`<table><tr><th>Sản phẩm</th><th>Kho hàng</th></tr>
            <tr><td><a href="/portal/product/edit/20000000">Sản phẩm mẫu</a><br>SKU: SP-MAU</td><td>15</td></tr></table>`,
          '/portal/sale/order':`<table><tr><th>Sản phẩm</th><th>Trạng thái</th><th>Thao tác</th></tr>
            <tr><td>Người nhận mẫu</td><td>Đang giao</td><td><a href="/portal/sale/order/261005KT7V4HM2">Chi tiết</a></td></tr></table>`,
          '/portal/marketing/vouchers':`<table><tr><th>Tên chương trình</th><th>Trạng thái</th></tr>
            <tr><td><a href="/portal/marketing/vouchers/edit/54321">Voucher mẫu</a></td><td>Đang diễn ra</td></tr></table>`,
        };
        const buyers:Record<string,string>={
          '/fixture-unavailable':'<h1>Trang không khả dụng</h1>',
          '/fixture-store':'<h1>Trang không khả dụng</h1>',
        };
        if (request.origin==='https://shopee.vn'&&request.pathname==='/shop/123456') {
          return route.fulfill({status:302,headers:{location:'https://shopee.vn/fixture-store'}});
        }
        const body=request.origin===origin?documents[request.pathname]:request.origin==='https://banhang.shopee.vn'?shopee[request.pathname]:
          request.origin==='https://shopee.vn'?buyers[request.pathname]:undefined;
        if (body) await route.fulfill({status:200,contentType:'text/html; charset=utf-8',body});
        else await route.abort();
      });
      return {context,dispose:()=>context.close()};
    };
    const ready=()=>db.query('UPDATE shop_browser_sessions SET pilot_due_at=now() WHERE id=$1',[id]);
    await runShopPilot(db,'backup',key,async()=>{assert.fail('Worker khác owner không được đọc.');});
    await runShopPilot(db,'master',key,open);
    let result=await db.query(`SELECT pilot_status,pilot_shop FROM shop_browser_sessions WHERE id=$1`,[id]);
    assert.deepEqual(result.rows,[{pilot_status:'PARTIAL',pilot_shop:'VN123ABC'}]);
    const [coverage]=await commerce.orderCoverage();
    assert.equal(coverage?.result.sweep.scope,'ALL_ORDERS_TAB');
    assert.equal(coverage?.result.sweep.pages,2);
    assert.equal((await commerce.observedOrders('','CANCELLED',25,0)).length,1);
    assert.equal(coverage?.after_sales.caseCount,2);
    assert.equal(coverage?.after_sales.scope,'AFTER_SALES_TAB');
    const [refund]=await commerce.observedOrders('','REFUNDED',25,0);
    assert.equal(refund?.state,'CANCELLED');
    assert.deepEqual(refund?.after_sales,[{type:'REFUND_ONLY',state:'REFUNDED'},{type:'RETURN_REFUND',state:'REQUEST_CLOSED'}]);
    assert.equal((await commerce.observedOrders('','RETURNED',25,0)).length,0);
    assert.equal((await commerce.products('Sản phẩm','TIKTOK_SHOP',25,0))[0]?.available,'1,000');
    const firstInbox=await commerce.notices('fixture');
    assert.equal(firstInbox.unread,1);
    await commerce.markRead('fixture',[firstInbox.items[0]!.id]);
    await db.query("UPDATE shop_browser_sessions SET pilot_modules=pilot_modules #- '{ORDERS,sweepAttemptedAt}' WHERE id=$1",[id]);
    orderState='Đã giao';
    await ready();
    await runShopPilot(db,'master',key,open);
    result=await db.query("SELECT module,remote_id,data FROM shop_tiktok_observations WHERE module<>'AFTER_SALES' ORDER BY module,remote_id");
    assert.deepEqual(result.rows,[{module:'ORDERS',remote_id:'20000000',data:{status:'Đã giao',orderState:'DELIVERED'}},
      {module:'ORDERS',remote_id:'20000001',data:{status:'Đã hủy',orderState:'CANCELLED'}},
      {module:'PRODUCTS',remote_id:'10000000',data:{name:'Sản phẩm mẫu',status:'Trực tuyến',available:'1,000'}}]);
    await ready();
    await runShopPilot(db,'master',key,open);
    const fastScan=(await commerce.orderCoverage())[0]?.result;
    assert.equal(fastScan.scope,'ALL_ORDERS_FIRST_PAGE');
    assert.equal(fastScan.sweep.count,2);
    assert.equal((await commerce.notices('fixture')).unread,0);
    assert.equal((await commerce.notices('fixture')).items.length,1);
    code='VN789ABC';
    await ready();
    await runShopPilot(db,'master',key,open);
    result=await db.query('SELECT pilot_status,pilot_due_at FROM shop_browser_sessions WHERE id=$1',[id]);
    assert.deepEqual(result.rows,[{pilot_status:'WRONG_SHOP',pilot_due_at:null}]);
    assert.equal((await db.query('SELECT count(*)::int AS total FROM shop_tiktok_observations')).rows[0].total,4);
    const hosts=new HostOps('');
    hosts.browserNodes=async()=>['master','backup'];
    const registry=new ShopBrowser(db,hosts);
    const shopeeSession=await registry.create('fixture','SHOPEE');
    assert.equal(shopeeSession.node,'backup');
    assert.equal((await registry.create('fixture','SHOPEE')).id,shopeeSession.id);
    const profile=await open();
    const shopeePage=await profile.context.newPage();
    await shopeePage.goto('https://shopee.vn/fixture-unavailable');
    const identity=await verifyShopeeLogin(shopeePage);
    assert.equal(identity.code,'123456');
    await profile.dispose();
    const binding=[shopeeSession.id,'fixture','backup','SHOPEE'];
    const shopeeState=sealShopState(key,binding,{storage:{cookies:[],origins:[]}});
    await db.query("UPDATE shop_browser_sessions SET sealed_state=$2,state='REVIEW' WHERE id=$1",[shopeeSession.id,shopeeState]);
    await runShopPilot(db,'backup',key,open);
    const {rows:[verified]}=await db.query('SELECT sealed_state FROM shop_browser_sessions WHERE id=$1',[shopeeSession.id]);
    assert.equal(openShopState(key,binding,verified?.sealed_state).identity?.code,'123456');
    const report=(await registry.list('fixture')).sessions.find(item=>item.platform==='SHOPEE');
    assert.deepEqual(report?.pilot?.products,[{id:'20000000',name:'Sản phẩm mẫu',available:'15'}]);
    assert.equal(report?.pilot?.modules?.ORDERS?.count,1);
    assert.equal(report?.pilot?.modules?.VOUCHERS?.count,1);
    assert.equal((await commerce.observedOrders('','IN_TRANSIT',25,0))[0]?.order_id,'261005KT7V4HM2');
    assert.equal((await commerce.vouchers(25,0))[0]?.name,'Voucher mẫu');
    code='VN123ABC';
    await ready();
    await runShopPilot(db,'master',key,open);
    const targets=[{platform:'TIKTOK_SHOP',shop:'VN123ABC'},{platform:'SHOPEE',shop:'123456'}] as const;
    const draft=createMarketplaceDraft.parse({id:randomUUID(),title:'Sản phẩm mẫu',description:'Thông tin mẫu',
      priceVnd:30000,quantity:0,images:['https://example.test/sample.jpg'],targets});
    assert.equal((await commerce.draft('fixture',draft)).state,'DRAFT');
    assert.equal((await commerce.draft('fixture',{...draft,targets:[...draft.targets].reverse()})).id,draft.id);
    await assert.rejects(commerce.draft('fixture',{...draft,title:'Nội dung khác'}),/nội dung khác/);
    await assert.rejects(commerce.draft('fixture',{...draft,id:randomUUID(),targets:[{platform:'SHOPEE',shop:'998877'}]}),/chưa có phiên đã xác minh/);
    const savedDrafts=await commerce.drafts('fixture',25,0);
    assert.equal(savedDrafts.length,1);
    assert.equal(savedDrafts[0]?.targets.length,2);
    const products=[
      {platform:'TIKTOK_SHOP',shop:'VN123ABC',product:'10000000'},
      {platform:'SHOPEE',shop:'123456',product:'20000000'},
    ] as const;
    const {id:groupId}=await commerce.group('fixture',{name:'Sản phẩm mẫu',products:[...products]});
    assert.deepEqual((await commerce.products('','',25,0)).map(item=>item.group_id),[groupId,groupId]);
    await assert.rejects(commerce.group('fixture',{name:'Nhóm trùng',products:[...products]}),/đã thuộc một nhóm khác/);
    assert.equal((await db.query('SELECT count(*)::int AS total FROM catalog_groups')).rows[0].total,1);
  } finally {
    await browser?.close();
    await db.end();
    await admin.query('DROP DATABASE '+name);
    await admin.end();
  }
});
