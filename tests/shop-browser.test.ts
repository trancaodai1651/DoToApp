import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes,randomUUID } from 'node:crypto';
import pg from 'pg';
import { chromium } from 'playwright';
import { browserAction,type ShopPilot } from '../packages/contracts/shop-browser.js';
import { connect } from 'node:net';
import { refusalsSince,sellerDestination,shopEgress } from '../apps/worker/shop-egress.js';
import { browserSaveAnswer,browserSaveTimeout } from '../packages/contracts/browser-socket.js';
import { RuleError } from '../apps/api/fault.js';
import { database } from '../apps/api/db.js';
import { migrate } from '../apps/api/migrate.js';
import { setAccount } from '../apps/api/identity.js';
import { openShopState,sealBrowserCheckpoint,sealShopState } from '../apps/worker/shop-state.js';
import { runShopPilot } from '../apps/worker/shop-sync.js';
import { pinnedShop,shopeeView,ShopViewError,verifyShopeeLogin } from '../apps/worker/shop-reader.js';
import { answerWithin,trackPages } from '../apps/worker/shop-browser.js';
import { readShopeeCatalog,readShopeeRows } from '../apps/worker/shopee-reader.js';
import { createMarketplaceDraft,editMarketplaceDraft } from '../packages/contracts/commerce.js';
import { catalogSeo } from '../packages/domain/catalog-seo.js';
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
  assert.equal(browserAction.safeParse({...action,gesture:{type:'seller'}}).success,true);
  assert.equal(browserAction.safeParse({...action,gesture:{type:'seller',url:'https://banhang.shopee.vn/'}}).success,false);
  assert.equal(pinnedShop('SHOPEE','TIKTOK_SHOP:VN123ABC, SHOPEE:123456'),'123456');
  assert.equal(pinnedShop('TIKTOK_SHOP','TIKTOK_SHOP:VN123ABC,SHOPEE:123456'),'VN123ABC');
  assert.equal(pinnedShop('SHOPEE','SHOPEE:12ab'),undefined);
  assert.equal(pinnedShop('SHOPEE',''),undefined);
  assert.equal(shopLoginFields('SHOPEE',new URL('https://accounts.shopee.vn/seller/login'))?.password,'input[name="password"][type="password"]');
  assert.equal(shopLoginFields('SHOPEE',new URL('https://seller-vn.tiktok.com/account/login')),undefined);
  assert.equal(shopLoginFields('TIKTOK_SHOP',new URL('https://seller-vn.tiktok.com.account.test/account/login')),undefined);
  assert.equal(shopLoginFields('TIKTOK_SHOP',new URL('https://seller-vn.tiktok.com/homepage')),undefined);
  assert.equal(shopLoginFields('TIKTOK_SHOP',new URL('https://www.tiktok.com/login/phone-or-email/phone-password'))?.password,'input[type="password"]');
  assert.equal(shopLoginFields('TIKTOK_SHOP',new URL('https://www.tiktok.com/login/phone-or-email/reset-password')),undefined);
});

test('egress ghi đích DotoApp tự chặn và lưu phiên trả lời trước hạn của host-agent',async()=>{
  // Synthetic hostnames only. A refused CONNECT never reaches DNS or the network.
  const egress=await shopEgress('SHOPEE');
  try {
    const port=Number(new URL(egress.server).port);
    const tunnel=(authority:string)=>new Promise<string>((resolve,reject)=>{
      const socket=connect(port,'127.0.0.1',()=>socket.write(`CONNECT ${authority} HTTP/1.1\r\nHost: ${authority}\r\n\r\n`));
      let reply='';
      socket.setEncoding('utf8');
      socket.on('data',chunk=>{reply+=chunk;});
      socket.on('close',()=>resolve(reply.split('\r\n')[0]??''));
      socket.on('error',reject);
    });
    assert.match(await tunnel('fingerprint.example.invalid:443'),/ 403 /);
    assert.match(await tunnel('fingerprint.example.invalid:443'),/ 403 /);
    const before=egress.refused();
    assert.match(await tunnel('banhang.shopee.vn:80'),/ 403 /);
    assert.deepEqual(egress.refused(),[{host:'fingerprint.example.invalid',reason:'NOT_ALLOWED',count:2},
      {host:'banhang.shopee.vn:80',reason:'NOT_ALLOWED',count:1}]);
    assert.deepEqual(refusalsSince(egress.refused(),before),[{host:'banhang.shopee.vn:80',reason:'NOT_ALLOWED',count:1}]);
    for (let index=0;index<20;index++) await tunnel(`tracker-${index}.example.invalid:443`);
    assert.equal(egress.refused().length,12,'Danh sách có giới hạn');
  } finally {egress.close();}

  // The worker answers a slow save itself; the browser work keeps going and the caller keeps its fence until it ends.
  assert.ok(browserSaveAnswer<=browserSaveTimeout-3000);
  let finished=false;
  const slow=new Promise<string>(resolve=>setTimeout(()=>{finished=true;resolve('saved');},150));
  const answer=await answerWithin(slow,20,()=>new RuleError('late',409)).then(()=>undefined,(error:unknown)=>error);
  assert.ok(answer instanceof RuleError&&answer.status===409);
  assert.equal(finished,false);
  assert.equal(await slow,'saved');
  assert.equal(await answerWithin(Promise.resolve('fast'),20,()=>new Error('late')),'fast');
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

test('gợi ý SEO giữ tên và mô tả gốc, chỉ thêm từ khóa và thuộc tính đã nhập',()=>{
  assert.deepEqual(catalogSeo('  Ly gốm  ','Dung tích 300 ml','ly gốm có nắp','Dung tích 300 ml\nNắp bằng gốm\nNắp bằng gốm'),
    {title:'ly gốm có nắp',description:'Dung tích 300 ml\n\nThông tin sản phẩm\n• Nắp bằng gốm',tooLong:false});
  assert.equal(catalogSeo('Ly gốm','Mô tả','đồ dùng bàn ăn','').title,'Ly gốm – đồ dùng bàn ăn');
  assert.equal(catalogSeo('Ly gốm','a'.repeat(5000),'','Dung tích 300 ml').tooLong,true);
});

test('Shopee chuyển hướng SPA sau khi tải được phân loại, phục hồi một lần và cửa sổ theo đúng tab',{
  skip:!process.env.TEST_BROWSER_CHANNEL,timeout:90_000,
},async()=>{
  const browser=await chromium.launch({channel:process.env.TEST_BROWSER_CHANNEL});
  try {
    const context=await browser.newContext();
    type Mode='ok'|'error-once'|'error-always'|'expired'|'challenge'|'verification-unavailable'|'slow-profile'|'button-profile';
    let mode:Mode='ok',roots=0,profiles=0,storefronts=0,catalogLinks=true;
    // The redirect starts after domcontentloaded, like the Seller Center SPA. The fixture store code is synthetic.
    const later=(target:string)=>`<p>Đang tải</p><script>setTimeout(()=>location.replace(${JSON.stringify(target)}),250)</script>`;
    await context.route('**/*',async route=>{
      const url=new URL(route.request().url());
      let body:string|undefined;
      if (url.origin==='https://banhang.shopee.vn') {
        if (url.pathname==='/') {roots++;body='<h1>Kênh Người Bán</h1>';}
        else if (url.pathname==='/portal/settings/shop/profile') {
          profiles++;
          const store='<h2>Hồ sơ Shop</h2><a href="https://shopee.vn/shop/123456">Xem Shop</a>'+
            '<button onclick="window.open(\'https://shopee.vn/shop/123456\')">Mở tab</button>';
          // Real Shopee: "Xem Shop" is a button that opens the public storefront in a new tab.
          body=mode==='button-profile'?'<h2>Hồ sơ Shop</h2><button onclick="window.open(\'https://shopee.vn/shop/123456\')">Xem Shop</button>':
            mode==='slow-profile'?'<h1>Hồ sơ Shop</h1><div id="profile"></div><script>setTimeout(()=>document.querySelector("#profile").innerHTML='+
            JSON.stringify(store)+',5200)</script>':mode==='ok'||(mode==='error-once'&&profiles>1)?store:
            mode==='expired'?later('https://accounts.shopee.vn/seller/login?next=fixture-next'):
            mode==='challenge'||mode==='verification-unavailable'?later('https://shopee.vn/verify/traffic?fixture=1'):
            later('https://banhang.shopee.vn/portal/fixture-error');
        }
        else if (url.pathname==='/portal/fixture-error') body='<h1>Trang không khả dụng</h1><button>Trang chủ</button>';
        else if (url.pathname==='/portal/product/list/live/all') body=catalogLinks?
          '<h1>Tất cả sản phẩm</h1><a href="https://shopee.vn/product/123456/20000000">Xem trên Shopee</a>'+
          '<a href="https://shopee.vn/product/123456/20000001">Xem trên Shopee</a>':'<h1>Tất cả sản phẩm</h1><p>Chưa có sản phẩm</p>';
      } else if (url.origin==='https://accounts.shopee.vn'&&url.pathname==='/seller/login') {
        body='<form><input name="loginKey"><input name="password" type="password"><button>Đăng nhập</button></form>';
      } else if (url.origin==='https://shopee.vn') {
        if (url.pathname==='/shop/123456') storefronts++;
        body={'/':'<h1>Shopee</h1>','/shop/123456':'<h1>Trang không khả dụng</h1>','/verify/traffic':mode==='verification-unavailable'?
          '<h1>Trang không khả dụng</h1><button>Trở về trang chủ</button>':'<h1>Xác minh bảo mật</h1>'}[url.pathname];
      }
      if (body) await route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:'<!doctype html><meta charset="utf-8">'+body});
      else await route.abort();
    });
    const page=await context.newPage();
    const fail=async (expected:string)=>{
      const error=await verifyShopeeLogin(page).then(()=>undefined,(caught:unknown)=>caught);
      assert.ok(error instanceof ShopViewError,'Phải trả trạng thái phân loại');
      assert.equal(error.state,expected);
      // Diagnostic labels never carry query strings or the shop code.
      assert.doesNotMatch(JSON.stringify(error.detail),/fixture|123456|next/);
      return error.detail!;
    };

    // Seller Center sends the profile to an error page after load. One root recovery then reaches the profile.
    await page.goto('https://banhang.shopee.vn/');
    mode='error-once';roots=0;profiles=0;
    assert.equal((await verifyShopeeLogin(page)).code,'123456');
    assert.deepEqual({roots,profiles},{roots:1,profiles:2});

    // A persistent error page stops after the single recovery instead of looping.
    await page.goto('https://banhang.shopee.vn/');
    mode='error-always';roots=0;profiles=0;
    const error=await fail('SELLER_ERROR');
    assert.deepEqual({roots,profiles},{roots:1,profiles:2});
    assert.deepEqual({view:error.view,host:error.host,route:error.route,recoveries:error.recoveries},
      {view:'SELLER_ERROR',host:'banhang.shopee.vn',route:'PORTAL_OTHER',recoveries:1});

    // Expired login and OTP/CAPTCHA are told apart from a missing profile.
    await page.goto('https://banhang.shopee.vn/');
    mode='expired';
    assert.deepEqual(await fail('NEEDS_LOGIN').then(({host,route})=>({host,route})),{host:'accounts.shopee.vn',route:'LOGIN'});
    await page.goto('https://banhang.shopee.vn/');
    mode='challenge';
    assert.equal((await fail('VERIFY')).route,'VERIFY');

    mode='verification-unavailable';
    await page.goto('https://banhang.shopee.vn/');
    roots=0;
    assert.equal((await fail('SELLER_ERROR')).route,'VERIFY');
    const unavailable=await fail('SELLER_ERROR');
    assert.equal(unavailable.route,'VERIFY');
    assert.equal(unavailable.recoveries,0);
    assert.equal(roots,0);

    // Landing on the buyer home after login: one return to Seller Center.
    mode='ok';roots=0;
    await page.goto('https://shopee.vn/');
    assert.equal((await shopeeView(page)).view,'BUYER');
    assert.equal((await verifyShopeeLogin(page)).code,'123456');
    assert.equal(roots,1);

    mode='slow-profile';
    await page.goto('https://banhang.shopee.vn/portal/settings/shop/profile');
    assert.equal((await verifyShopeeLogin(page)).code,'123456');

    // "Xem Shop" has no readable link. Catalog product links prove the shop without opening the public storefront,
    // and the identity points at the catalog so the checks around each read do not reopen it either.
    mode='button-profile';catalogLinks=true;storefronts=0;
    await page.goto('https://banhang.shopee.vn/portal/settings/shop/profile');
    const fromCatalog=await verifyShopeeLogin(page);
    assert.deepEqual({code:fromCatalog.code,path:new URL(fromCatalog.url).pathname,storefronts},
      {code:'123456',path:'/portal/product/list/live/all',storefronts:0});
    for (let check=0;check<3;check++) assert.equal((await verifyShopeeLogin(page)).code,'123456');
    assert.equal(storefronts,0,'Kiểm lại mã shop không mở gian hàng công khai');
    // An empty catalog still has the storefront as a single fallback, then returns to the profile.
    catalogLinks=false;
    await page.goto('https://banhang.shopee.vn/portal/settings/shop/profile');
    const fromStore=await verifyShopeeLogin(page);
    assert.deepEqual({code:fromStore.code,path:new URL(page.url()).pathname,storefronts},
      {code:'123456',path:'/portal/settings/shop/profile',storefronts:1});
    assert.equal(context.pages().length,1);
    catalogLinks=true;mode='ok';
    await page.goto('https://banhang.shopee.vn/portal/settings/shop/profile');

    // The live window follows the "Xem Shop" popup and can return to the Seller Center tab without reloading it.
    const tabs=trackPages(context,page);
    const popup=context.waitForEvent('page');
    await page.getByRole('button',{name:'Mở tab'}).click();
    const opened=await popup;
    await opened.getByRole('heading',{name:'Trang không khả dụng'}).waitFor();
    assert.equal(tabs.current,opened);
    assert.equal((await shopeeView(opened)).view,'SELLER_ERROR');
    assert.equal(await tabs.shopeePageForSave(opened),page);
    assert.equal(tabs.current,page);
    profiles=0;
    assert.equal(await tabs.returnToSeller('SHOPEE'),page);
    assert.equal(opened.isClosed(),true);
    assert.equal(tabs.current,page);
    assert.equal(new URL(page.url()).pathname,'/portal/settings/shop/profile');
    assert.equal(profiles,0);
    // Closing a popup falls back to the previous tab.
    const second=context.waitForEvent('page');
    await page.getByRole('button',{name:'Mở tab'}).click();
    await (await second).close();
    assert.equal(tabs.current,page);
    // An error page in the Seller Center tab is replaced by the fixed entry.
    await page.goto('https://banhang.shopee.vn/portal/fixture-error');
    roots=0;
    await tabs.returnToSeller('SHOPEE');
    await page.waitForLoadState('domcontentloaded');
    assert.equal(page.url(),'https://banhang.shopee.vn/');
    assert.equal(roots,1);

    await page.setContent(`<div class="product-list-view"><div class="eds-table__main-body"><table><tbody>
      <tr class="eds-table__row"><td></td><td><a href="/portal/product/20000000">Sản phẩm mẫu</a><br>SKU sản phẩm: SP-MAU<br>ID Sản phẩm: 20000000</td></tr>
    </tbody></table></div></div>`);
    assert.deepEqual(await readShopeeCatalog(page),[{remoteId:'20000000',name:'Sản phẩm mẫu'}]);
    await page.getByRole('link',{name:'Sản phẩm mẫu'}).evaluate(link=>link.setAttribute('href','/portal/product/20000001'));
    assert.equal(await readShopeeCatalog(page),undefined);
    await page.setContent(`<div class="order-list-l1-tab-fix-top-card"><div class="eds-tabs__nav-tab active">Tất cả</div></div>
      <div class="order-list-result-count">0 Đơn hàng</div><div class="order-list-table-all"><div class="empty-order-wrapper">Danh sách trống</div></div>`);
    assert.deepEqual(await readShopeeRows(page,'ORDERS'),[]);
    await page.locator('.eds-tabs__nav-tab').evaluate(tab=>{tab.textContent='Đang giao';});
    assert.equal(await readShopeeRows(page,'ORDERS'),undefined);
    await page.setContent(`<div role="tab" aria-selected="true">Tất cả</div><div class="eds-react-table-container">
      <table><tbody><tr><td>Không có Mã giảm giá nào</td></tr></tbody></table></div>`);
    assert.deepEqual(await readShopeeRows(page,'VOUCHERS'),[]);
    await page.getByRole('tab').evaluate(tab=>tab.setAttribute('aria-selected','false'));
    assert.equal(await readShopeeRows(page,'VOUCHERS'),undefined);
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
  skip:!process.env.TEST_DATABASE_URL||!process.env.TEST_BROWSER_CHANNEL,timeout:150_000,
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
    let code='VN123ABC',orderState='Đang chờ lấy hàng',shopeeCatalogError=false;
    let shopeeCatalogAlreadyOpen=false,shopeeCatalogVisits=0,shopeeProfileVisits=0,shopeeStorefrontVisits=0;
    const shopeeFixtureIds=Array.from({length:5},(_,index)=>String(20000000+index));
    const open=async()=>{
      const context=await browser!.newContext();
      let sellerHomeVisited=false;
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
        if (request.origin==='https://banhang.shopee.vn') {
          if (request.pathname==='/') sellerHomeVisited=true;
          if (request.pathname==='/portal/settings/shop/profile') shopeeProfileVisits++;
          if (shopeeCatalogAlreadyOpen&&request.pathname==='/portal/product/list/live/all') shopeeCatalogVisits++;
          if (shopeeCatalogAlreadyOpen&&request.pathname==='/portal/sale/order') return route.fulfill({
            status:200,contentType:'text/html; charset=utf-8',
            body:`<p>Đang tải</p><script>setTimeout(()=>location.replace('https://shopee.vn/verify/traffic'),250)</script>`,
          });
          if (request.pathname==='/portal/settings/shop/profile'&&!sellerHomeVisited) return route.fulfill({
            status:200,contentType:'text/html; charset=utf-8',body:'<input type="password" aria-label="Mật khẩu">',
          });
        }
        const shopee:Record<string,string>={
          '/':'<h1>Kênh Người Bán</h1>',
          '/portal/settings/shop/profile':`<button onclick="window.open('https://shopee.vn/shop/123456');
            const link=document.createElement('a'); link.href='https://shopee.vn/shop/123456'; link.textContent='Xem Shop'; this.replaceWith(link)">Xem Shop</button>`,
          '/portal/product/list/live/all':shopeeCatalogError?'<h1>Trang không khả dụng</h1>':shopeeCatalogAlreadyOpen?
            '<div class="product-list-view"><table class="eds-table__main-body"><tbody>'+shopeeFixtureIds.map((id,index)=>
              `<tr class="eds-table__row"><td><a href="/portal/product/${id}">${index?'Sản phẩm mẫu '+index:'Sản phẩm mẫu'}</a><br>ID sản phẩm: ${id}</td>
                <td><a href="https://shopee.vn/product/123456/${id}">Xem trên Shopee</a></td></tr>`).join('')+'</tbody></table></div>':
            `<table><tr><th>Sản phẩm</th><th>Kho hàng</th></tr>
            <tr><td><a href="/portal/product/edit/20000000">Sản phẩm mẫu</a><br>SKU: SP-MAU</td><td>15</td>
              <td><a href="https://shopee.vn/product/123456/20000000">Xem trên Shopee</a></td></tr></table>`,
          '/portal/sale/order':`<table><tr><th>Sản phẩm</th><th>Trạng thái</th><th>Thao tác</th></tr>
            <tr><td>Người nhận mẫu</td><td>Đang giao</td><td><a href="/portal/sale/order/261005KT7V4HM2">Chi tiết</a></td></tr></table>`,
          '/portal/marketing/vouchers/list':`<table><tr><th>Tên chương trình</th><th>Trạng thái</th></tr>
            <tr><td><a href="/portal/marketing/vouchers/edit/54321">Voucher mẫu</a></td><td>Đang diễn ra</td></tr></table>`,
        };
        const buyers:Record<string,string>={
          '/fixture-unavailable':'<h1>Trang không khả dụng</h1>',
          '/fixture-store':'<h1>Trang không khả dụng</h1>',
          '/verify/traffic':'<h1>Trang không khả dụng</h1><button>Trở về trang chủ</button>',
        };
        if (request.origin==='https://shopee.vn'&&request.pathname==='/shop/123456') {
          shopeeStorefrontVisits++;
          return route.fulfill({status:302,headers:{location:'https://shopee.vn/fixture-store'}});
        }
        const body=request.origin===origin?documents[request.pathname]:request.origin==='https://banhang.shopee.vn'?shopee[request.pathname]:
          request.origin==='https://shopee.vn'?buyers[request.pathname]:undefined;
        if (body) await route.fulfill({status:200,contentType:'text/html; charset=utf-8',body});
        else await route.abort();
      });
      if (shopeeCatalogAlreadyOpen) {
        const page=await context.newPage();
        await page.goto('https://banhang.shopee.vn/portal/product/list/live/all');
        return {context,page,dispose:()=>context.close()};
      }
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
    shopeeStorefrontVisits=0;
    await runShopPilot(db,'backup',key,open);
    // Seven identity checks (login, before and after three reads) read the catalog links, never the public storefront.
    assert.equal(shopeeStorefrontVisits,0,'Lượt đọc nền không mở gian hàng công khai');
    const {rows:[verified]}=await db.query('SELECT sealed_state FROM shop_browser_sessions WHERE id=$1',[shopeeSession.id]);
    assert.equal(openShopState(key,binding,verified?.sealed_state).identity?.code,'123456');
    const report=(await registry.list('fixture')).sessions.find(item=>item.platform==='SHOPEE');
    assert.deepEqual(report?.pilot?.products,[{id:'20000000',name:'Sản phẩm mẫu',available:'15'}],JSON.stringify(report?.pilot?.diagnostic));
    assert.equal(report?.pilot?.modules?.ORDERS?.count,1);
    assert.equal(report?.pilot?.modules?.VOUCHERS?.count,1);
    assert.equal((await commerce.observedOrders('','IN_TRANSIT',25,0))[0]?.order_id,'261005KT7V4HM2');
    assert.equal((await commerce.vouchers(25,0))[0]?.name,'Voucher mẫu');
    // Success reports scope, rows read and rows written. One visible page counts as one page.
    for (const module of ['ORDERS','PRODUCTS','VOUCHERS'] as const) {
      const read:NonNullable<ShopPilot['modules'][typeof module]>|undefined=report?.pilot?.modules?.[module];
      assert.deepEqual({state:read?.state,scope:read?.scope,pages:read?.pages,count:read?.count,stored:read?.stored},
        {state:'OBSERVED',scope:'VISIBLE_PAGE',pages:1,count:1,stored:1},module);
    }
    assert.equal(report?.pilot?.diagnostic,null);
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
    const detail=await commerce.productDetail(products[0]);
    assert.deepEqual(detail.listings,[]);
    assert.deepEqual(detail.candidates.map(({platform,shop,product}:typeof products[number])=>({platform,shop,product})),[products[1]]);
    assert.deepEqual(await commerce.products('','BOTH',25,0),[]);
    const {id:groupId}=await commerce.group('fixture',{name:'Sản phẩm mẫu',products:[...products]});
    assert.deepEqual((await commerce.products('','',25,0)).map(item=>item.group_id),[groupId,groupId]);
    const shared=await commerce.products('','BOTH',25,0);
    assert.equal(shared.length,2);
    assert.ok(shared.every(item=>item.channels.join(',')==='SHOPEE,TIKTOK_SHOP'));
    const joined=await commerce.productDetail(products[1]);
    assert.equal(joined.listings.length,2);
    assert.deepEqual(joined.candidates,[]);
    const linkedDraft=createMarketplaceDraft.parse({...draft,id:randomUUID(),targets:[],source:products[0]});
    await commerce.draft('fixture',linkedDraft);
    const edit=editMarketplaceDraft.parse({id:linkedDraft.id,version:1,title:'Nội dung đã sửa',description:draft.description,
      priceVnd:draft.priceVnd,quantity:draft.quantity,images:draft.images});
    await assert.rejects(commerce.editDraft('other',edit),/đã thay đổi/);
    assert.equal((await commerce.editDraft('fixture',edit)).version,2);
    await assert.rejects(commerce.editDraft('fixture',edit),/đã thay đổi/);
    const updated=(await commerce.drafts('fixture',25,0)).find(item=>item.id===linkedDraft.id);
    assert.equal(updated?.title,edit.title);
    assert.deepEqual(updated?.source,products[0]);
    await assert.rejects(commerce.archiveDraft('fixture',{id:linkedDraft.id,version:1}),/đã thay đổi/);
    await commerce.archiveDraft('fixture',{id:linkedDraft.id,version:2});
    assert.equal((await commerce.drafts('fixture',25,0)).length,1);
    assert.equal((await commerce.productDetail(products[0])).listings.length,2);
    await assert.rejects(commerce.group('fixture',{name:'Nhóm trùng',products:[...products]}),/đã thuộc một nhóm khác/);
    assert.equal((await db.query('SELECT count(*)::int AS total FROM catalog_groups')).rows[0].total,1);

    // A Shopee error page on one listing keeps the other reads and the last successful count of that listing.
    const shopeeReady=(drop:string)=>db.query(`UPDATE shop_browser_sessions SET pilot_due_at=now(),
      pilot_modules=pilot_modules #- $2::text[] WHERE id=$1`,[shopeeSession.id,[drop,'attemptedAt']]);
    const shopeeRows=async()=>(await db.query('SELECT module,remote_id,observed_at FROM shop_shopee_observations ORDER BY module,remote_id')).rows;
    const before=await shopeeRows();
    shopeeCatalogError=true;
    await shopeeReady('PRODUCTS');
    await runShopPilot(db,'backup',key,open);
    let shopee=(await registry.list('fixture')).sessions.find(item=>item.platform==='SHOPEE')?.pilot;
    assert.equal(shopee?.state,'PARTIAL');
    assert.equal(shopee?.modules.PRODUCTS?.state,'SELLER_ERROR');
    assert.equal(shopee?.modules.PRODUCTS?.count,1);
    assert.equal(shopee?.modules.PRODUCTS?.successfulAt,report?.pilot?.modules?.PRODUCTS?.successfulAt);
    assert.deepEqual(shopee?.diagnostic?.steps.map(({stage,state,host,route})=>({stage,state,host,route})),
      [{stage:'PRODUCTS',state:'SELLER_ERROR',host:'banhang.shopee.vn',route:'PRODUCTS'}]);
    assert.deepEqual((await shopeeRows()).map(({module,remote_id})=>[module,remote_id]),before.map(({module,remote_id})=>[module,remote_id]));
    shopeeCatalogError=false;

    // The optional worker pin blocks a different shop before any read and pauses for the owner.
    process.env.SHOP_BROWSER_EXPECTED_SHOPS='SHOPEE:654321';
    try {
      await shopeeReady('ORDERS');
      const rowsBefore=await shopeeRows();
      await runShopPilot(db,'backup',key,open);
      const {rows:[blocked]}=await db.query('SELECT pilot_status,pilot_due_at,pilot_shop FROM shop_browser_sessions WHERE id=$1',[shopeeSession.id]);
      assert.deepEqual(blocked,{pilot_status:'WRONG_SHOP',pilot_due_at:null,pilot_shop:'123456'});
      assert.deepEqual(await shopeeRows(),rowsBefore);
      shopee=(await registry.list('fixture')).sessions.find(item=>item.platform==='SHOPEE')?.pilot;
      assert.equal(shopee?.modules.ORDERS?.count,1);
      assert.equal(shopee?.diagnostic?.steps[0]?.stage,'IDENTITY');
    } finally {delete process.env.SHOP_BROWSER_EXPECTED_SHOPS;}

    // The catalog is already open and proves the shop through its product links. Later auth errors must keep all five reads.
    shopeeCatalogAlreadyOpen=true;
    shopeeProfileVisits=0;
    await db.query(`UPDATE shop_browser_sessions SET pilot_due_at=now(),pilot_modules=pilot_modules - 'PRODUCTS' WHERE id=$1`,[shopeeSession.id]);
    await runShopPilot(db,'backup',key,open);
    assert.equal(shopeeCatalogVisits,1,'Dùng trang sản phẩm đang mở, không reload');
    assert.equal(shopeeProfileVisits,0,'Mã shop lấy từ chính danh mục đang hiển thị');
    const {rows:[paused]}=await db.query('SELECT pilot_status,pilot_due_at,pilot_shop FROM shop_browser_sessions WHERE id=$1',[shopeeSession.id]);
    assert.deepEqual(paused,{pilot_status:'SELLER_ERROR',pilot_due_at:null,pilot_shop:'123456'});
    shopee=(await registry.list('fixture')).sessions.find(item=>item.platform==='SHOPEE')?.pilot;
    assert.equal(shopee?.modules.PRODUCTS?.stored,5,JSON.stringify(shopee?.diagnostic));
    assert.equal(shopee?.diagnostic?.steps[0]?.route,'VERIFY');
    assert.deepEqual((await shopeeRows()).filter(item=>item.module==='PRODUCTS').map(item=>item.remote_id),shopeeFixtureIds);
    await assert.rejects(registry.action('another-actor',{action:'reauth',id:shopeeSession.id}),/chưa sẵn sàng/);
    const reopened=await registry.action('fixture',{action:'reauth',id:shopeeSession.id});
    assert.ok(reopened&&typeof reopened==='object'&&'node' in reopened);
    assert.equal(reopened.node,'backup');
    assert.equal(reopened.state,'LOGIN');
    assert.equal((await shopeeRows()).length,before.length+4);
  } finally {
    await browser?.close();
    await db.end();
    await admin.query('DROP DATABASE '+name);
    await admin.end();
  }
});
