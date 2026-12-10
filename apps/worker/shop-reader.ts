/// <reference lib="dom" />
import type { Locator,Page } from 'playwright';
import { emptyListing,observationColumns,parseAfterSale,parseObservations,type Observation,type ObservationModule } from '../../packages/adapters/tiktok-observations.js';
import type { ShopPlatform } from '../../packages/contracts/shop-browser.js';
import { codeFromShopeeSellerCatalog,readLinkedShopeeStore,readShopeeCatalog,readShopeeRows,shopeeStoreControl,storefrontCode } from './shopee-reader.js';

const origins={TIKTOK_SHOP:'https://seller-vn.tiktok.com',SHOPEE:'https://banhang.shopee.vn'} as const;
export type ShopModule=ObservationModule|'AFTER_SALES'|'VOUCHERS';
export const shopeeProductsPath='/portal/product/list/live/all';
const routes={TIKTOK_SHOP:{PRODUCTS:'/product/manage',ORDERS:'/order',AFTER_SALES:'/order/return',VOUCHERS:null},
  SHOPEE:{PRODUCTS:shopeeProductsPath,ORDERS:'/portal/sale/order',AFTER_SALES:null,VOUCHERS:'/portal/marketing/vouchers/list'}} as const;
const identityLabel={TIKTOK_SHOP:'mã cửa hàng|mã shop|shop code',SHOPEE:'mã cửa hàng|mã shop|id cửa hàng|id shop|shop id'};
const identityFormat={TIKTOK_SHOP:'[A-Z0-9-]{5,32}',SHOPEE:'[0-9]{3,22}'};
export const shopeeProfile='/portal/settings/shop/profile';
const signInPath=/\/(?:login|signin|register)(?:\/|$)/i;
const sellerUnavailable=/^(?:trang không khả dụng|page unavailable|this page is unavailable)$/i;
const shopeeErrorText=/^(?:trang không khả dụng|page unavailable|this page is unavailable|không tìm thấy trang|page not found)$/i;
const shopeeChallengeText=/^(?:xác minh bảo mật|xác minh 2 bước|xác minh để tiếp tục|security verification|nhập mã xác minh|nhập mã otp|xác minh danh tính|verify (?:your )?(?:identity|account)|kéo thanh trượt để hoàn thành|slide to complete the puzzle)$/i;
const shopeeHosts=['banhang.shopee.vn','accounts.shopee.vn','shopee.vn'] as const;

export type ShopeeView='LOGIN'|'CHALLENGE'|'SELLER'|'SELLER_ERROR'|'BUYER'|'OTHER';
/** Fixed labels only: no query string, shop or order number leaves the worker. */
export type ViewDetail={view:ShopeeView;host:typeof shopeeHosts[number]|'OTHER';route:string;hops?:number;recoveries?:number};
export type ShopViewState='NEEDS_LOGIN'|'NEEDS_PROFILE'|'WRONG_SHOP'|'UI_CHANGED'|'DENIED'|'RETRY'|'VERIFY'|'SELLER_ERROR';

export class ShopViewError extends Error {
  constructor(readonly state:ShopViewState,readonly detail?:ViewDetail) {super(state);}
}

// Optional per-worker pin, e.g. SHOP_BROWSER_EXPECTED_SHOPS=SHOPEE:123456. It only rejects other shops.
export function pinnedShop(platform:ShopPlatform,value=process.env.SHOP_BROWSER_EXPECTED_SHOPS) {
  const format=new RegExp('^'+identityFormat[platform]+'$');
  for (const entry of (value??'').split(',')) {
    const [name,code]=entry.trim().split(':');
    if (name===platform&&code&&format.test(code)) return code;
  }
}

function shopeeRoute(url:URL) {
  const path=url.pathname.replace(/\/$/,'')||'/';
  if (/^\/verify(?:\/|$)/i.test(path)) return 'VERIFY';
  if (url.hostname==='banhang.shopee.vn') {
    const known:Record<string,string>={'/':'ROOT',[shopeeProfile]:'PROFILE',[routes.SHOPEE.PRODUCTS]:'PRODUCTS',
      [routes.SHOPEE.ORDERS]:'ORDERS',[routes.SHOPEE.VOUCHERS]:'VOUCHERS'};
    return known[path]??(path.startsWith('/portal/')?'PORTAL_OTHER':signInPath.test(path)?'LOGIN':'OTHER');
  }
  if (url.hostname==='accounts.shopee.vn') return path==='/seller/login'?'LOGIN':signInPath.test(path)?'LOGIN':'OTHER';
  if (url.hostname==='shopee.vn') return path==='/'?'HOME':/^\/shop\/\d+$/.test(path)?'STOREFRONT':'OTHER';
  return 'OTHER';
}

export async function shopeeView(page:Page):Promise<ViewDetail> {
  let url:URL;
  try {url=new URL(page.url());} catch {return {view:'OTHER',host:'OTHER',route:'OTHER'};}
  const host=shopeeHosts.find(name=>name===url.hostname)??'OTHER';
  const route=url.protocol==='https:'&&host!=='OTHER'?shopeeRoute(url):'OTHER';
  const visible=(pattern:RegExp)=>page.getByText(pattern).filter({visible:true}).count().catch(()=>0);
  let view:ShopeeView;
  if (await visible(shopeeErrorText)) view='SELLER_ERROR';
  else if (route==='VERIFY'||await visible(shopeeChallengeText)) view='CHALLENGE';
  else if (host==='accounts.shopee.vn'||route==='LOGIN'||
    await page.locator('input[type="password"]:visible').count().catch(()=>0)) view='LOGIN';
  else view=host==='banhang.shopee.vn'&&route!=='OTHER'?'SELLER':host==='shopee.vn'?'BUYER':'OTHER';
  return {view,host,route};
}

/** Wait until a Seller Center SPA stops changing its main-frame URL, bounded in time. Returns the hop count. */
export async function settle(page:Page,max=5000,quiet=800) {
  const started=Date.now();
  let last=started,hops=0;
  const moved=(frame:import('playwright').Frame)=>{if (frame===page.mainFrame()) {last=Date.now();hops++;}};
  page.on('framenavigated',moved);
  try {
    while (!page.isClosed()&&Date.now()-started<max&&Date.now()-last<quiet) await page.waitForTimeout(120);
    await page.waitForLoadState('domcontentloaded',{timeout:Math.max(200,max-(Date.now()-started))}).catch(()=>undefined);
  } finally {page.off('framenavigated',moved);}
  return hops;
}

const viewState={CHALLENGE:'VERIFY',LOGIN:'NEEDS_LOGIN',SELLER_ERROR:'SELLER_ERROR',BUYER:'SELLER_ERROR',OTHER:'SELLER_ERROR'} as const;

export async function readShopIdentity(page:Page,platform:ShopPlatform) {
  const url=new URL(page.url());
  if (url.origin!==origins[platform]||url.username||url.password||signInPath.test(url.pathname)) return;
  if (platform==='SHOPEE'?url.pathname.replace(/\/$/,'')!==shopeeProfile:
    !/^\/(account|profile|seller|user|shop|settings|homepage)(?:\/|$)/.test(url.pathname)) return;
  const shopLabel=identityLabel[platform],format=identityFormat[platform];
  const inlineCode=new RegExp('^(?:'+shopLabel+')\\s*[:：]\\s*('+format+')$','i');
  const lineCode=new RegExp('^(?:'+shopLabel+')\\s*[:：]?\\n\\s*('+format+')$','i');
  const labels=page.getByText(new RegExp('^(?:'+shopLabel+')(?:\\s*[:：](?:\\s*'+format+')?)?$','i')).filter({visible:true});
  const values=await labels.evaluateAll(nodes=>nodes.flatMap(node=>[node,node.parentElement,node.parentElement?.parentElement]
    .map(element=>(element as HTMLElement|null)?.innerText.trim()).filter((value):value is string=>!!value&&value.length<=75)));
  const codes=new Set(values.map(value=>(inlineCode.exec(value.normalize('NFC'))??lineCode.exec(value.normalize('NFC')))?.[1]).filter(Boolean));
  if (platform==='SHOPEE') {
    const hrefs=await shopeeStoreControl(page).evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href')));
    for (const href of hrefs) {
      const code=storefrontCode(href);
      if (code) codes.add(code);
    }
    if (codes.size>1) throw new ShopViewError('WRONG_SHOP');
  }
  if (codes.size===1) return {code:[...codes][0]!,url:url.href};
}

export async function verifyShopeeLogin(page:Page) {
  // The page may still be inside a multi-step SPA redirect after login.
  const hops=await settle(page);
  const start=await shopeeView(page);
  if (start.view==='CHALLENGE'||start.view==='LOGIN') throw new ShopViewError(viewState[start.view],{...start,hops});
  if (start.view==='SELLER_ERROR'&&start.route==='VERIFY')
    throw new ShopViewError('SELLER_ERROR',{...start,hops,recoveries:0});
  if (start.view==='SELLER'&&start.route==='PRODUCTS') {
    const code=await codeFromShopeeSellerCatalog(page);
    const current=await shopeeView(page);
    if (current.view!=='SELLER') throw new ShopViewError(viewState[current.view],current);
    if (code&&current.route==='PRODUCTS') return {code,url:page.url()};
  }
  // At most one return to the Seller Center root: after an error page, the buyer home or a blank tab.
  let recoveries=0;
  const recover=async()=>{recoveries++;await visit(page,'SHOPEE',origins.SHOPEE+'/');};
  try {
    if (start.view!=='SELLER') await recover();
    if (new URL(page.url()).pathname.replace(/\/$/,'')!==shopeeProfile) {
      try {await visit(page,'SHOPEE',origins.SHOPEE+shopeeProfile);}
      catch (error) {
        if (!(error instanceof ShopViewError)||error.state!=='SELLER_ERROR'||error.detail?.route==='VERIFY'||recoveries) throw error;
        await recover();
        await visit(page,'SHOPEE',origins.SHOPEE+shopeeProfile);
      }
    }
    return await waitShopIdentity(page,'SHOPEE');
  } catch (error) {
    if (error instanceof ShopViewError&&error.detail) error.detail.recoveries=recoveries;
    throw error;
  }
}

export async function isShopeeProfileReady(page:Page) {
  const url=new URL(page.url());
  return url.origin===origins.SHOPEE&&url.pathname.replace(/\/$/,'')===shopeeProfile&&await shopeeStoreControl(page).count()===1;
}

async function visit(page:Page,platform:ShopPlatform,target:string) {
  const url=new URL(target);
  if (url.origin!==origins[platform]||url.username||url.password) throw new ShopViewError('UI_CHANGED');
  const response=await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:8500}).catch(()=>{
    throw new ShopViewError('RETRY');
  });
  if (platform==='SHOPEE') {
    // Classify where Shopee settles, not the first document of a client-side redirect chain.
    const hops=await settle(page);
    const seen={...await shopeeView(page),hops};
    if (seen.view!=='SELLER') throw new ShopViewError(viewState[seen.view],seen);
    if (response?.status()===403||await page.getByText(/^(không có quyền truy cập|access denied|permission denied)$/i).filter({visible:true}).count())
      throw new ShopViewError('DENIED',seen);
    if (response&&response.status()>=500) throw new ShopViewError('SELLER_ERROR',seen);
    return;
  }
  const current=new URL(page.url());
  if (await page.getByText(sellerUnavailable).filter({visible:true}).count()) throw new ShopViewError('RETRY');
  if (signInPath.test(current.pathname)||current.origin!==origins[platform]||
      await page.locator('input[type="password"]:visible').count()) throw new ShopViewError('NEEDS_LOGIN');
  if (response?.status()===403||await page.getByText(/^(không có quyền truy cập|access denied|permission denied)$/i).filter({visible:true}).count())
    throw new ShopViewError('DENIED');
  if (response&&response.status()>=500) throw new ShopViewError('RETRY');
}

async function waitShopIdentity(page:Page,platform:ShopPlatform) {
  if (platform==='SHOPEE'&&new URL(page.url()).pathname.replace(/\/$/,'')===routes.SHOPEE.PRODUCTS) {
    const code=await codeFromShopeeSellerCatalog(page);
    const current=await shopeeView(page);
    if (current.view!=='SELLER') throw new ShopViewError(viewState[current.view],current);
    if (code&&current.route==='PRODUCTS') return {code,url:page.url()};
    throw new ShopViewError('NEEDS_PROFILE',current);
  }
  const ending=platform==='SHOPEE'?'(?:\\s*[:：]|$)':'\\b';
  const anchor=page.getByText(new RegExp('^(?:'+identityLabel[platform]+')'+ending,'i')).filter({visible:true});
  const onShopeeProfile=platform==='SHOPEE'&&new URL(page.url()).pathname.replace(/\/$/,'')===shopeeProfile;
  // The Shopee breadcrumb appears before the profile fields. Wait for the identity controls themselves.
  await (onShopeeProfile?anchor.or(shopeeStoreControl(page)):anchor).first().waitFor({
    timeout:onShopeeProfile?7500:4500,
  }).catch(()=>undefined);
  if (platform==='SHOPEE') {
    const current=await shopeeView(page);
    if (current.view!=='SELLER') throw new ShopViewError(viewState[current.view],current);
  }
  const observed=await readShopIdentity(page,platform);
  const url=page.url(),current=new URL(url),path=current.pathname.replace(/\/$/,'');
  if (!observed&&platform==='SHOPEE'&&current.origin===origins.SHOPEE&&path===shopeeProfile) {
    // "Xem Shop" without a readable link opens the public storefront, which Shopee answers with its verification
    // route. Seller Center product links name the same shop without leaving banhang.shopee.vn, and the identity then
    // points at the catalog, so every later check before and after a read stays there instead of reopening the storefront.
    if (await isShopeeProfileReady(page)) {
      const fromCatalog=await catalogIdentity(page);
      if (fromCatalog) return fromCatalog;
      await visit(page,platform,url);
    }
    // Last resort, e.g. an empty catalog: one storefront navigation read from the request itself.
    const code=await readLinkedShopeeStore(page);
    if (page.url()!==url) await visit(page,platform,url);
    if (code) return {code,url};
  }
  if (!observed) throw new ShopViewError('NEEDS_PROFILE',platform==='SHOPEE'?await shopeeView(page):undefined);
  return observed;
}

async function catalogIdentity(page:Page) {
  try {
    await visit(page,'SHOPEE',origins.SHOPEE+routes.SHOPEE.PRODUCTS);
  } catch (error) {
    // A slow or generic error page on the catalog falls back to the profile. Login, verification and access stop here.
    if (error instanceof ShopViewError&&(error.state==='RETRY'||error.state==='UI_CHANGED'||
      error.state==='SELLER_ERROR'&&error.detail?.route!=='VERIFY')) return;
    throw error;
  }
  if (new URL(page.url()).pathname.replace(/\/$/,'')!==routes.SHOPEE.PRODUCTS) return;
  const code=await codeFromShopeeSellerCatalog(page);
  return code?{code,url:page.url()}:undefined;
}

async function verify(page:Page,platform:ShopPlatform,identity:{url:string;code:string}) {
  if (platform!=='SHOPEE'||page.url()!==identity.url) await visit(page,platform,identity.url);
  const observed=await waitShopIdentity(page,platform);
  if (observed.code!==identity.code) throw new ShopViewError('WRONG_SHOP',platform==='SHOPEE'?await shopeeView(page):undefined);
}

export type ListingRead={records:Observation[];scope:'VISIBLE_PAGE'|'ALL_ORDERS_FIRST_PAGE'|'ALL_ORDERS_PARTIAL'|'ALL_ORDERS_TAB'|
  'AFTER_SALES_TAB'|'AFTER_SALES_PARTIAL';pages?:number;caseCount?:number};

export async function readShopListing(page:Page,platform:ShopPlatform,identity:{url:string;code:string},module:ShopModule,allPages=true,
  profilePage=page):Promise<ListingRead> {
  const path=routes[platform][module];
  if (!path) throw new ShopViewError('UI_CHANGED');
  const checkIdentity=()=>verify(profilePage,platform,identity);
  await checkIdentity();
  const liveShopeeProducts=platform==='SHOPEE'&&module==='PRODUCTS'&&page===profilePage&&page.url()===identity.url&&
    new URL(page.url()).pathname.replace(/\/$/,'')===path;
  if (!liveShopeeProducts) await visit(page,platform,origins[platform]+path);
  if (new URL(page.url()).pathname.replace(/\/$/,'')!==path) throw new ShopViewError('UI_CHANGED');
  if (module==='AFTER_SALES') {
    const read=await readTikTokAfterSales(page);
    await checkIdentity();
    return read;
  }
  if (platform==='TIKTOK_SHOP'&&module==='ORDERS') {
    const read=await readTikTokOrders(page,identity.code,allPages);
    await checkIdentity();
    return read;
  }
  if (platform==='SHOPEE'&&(module==='ORDERS'||module==='VOUCHERS')) {
    const records=await readShopeeRows(page,module);
    if (!records) throw new ShopViewError('UI_CHANGED');
    await checkIdentity();
    return {records,scope:'VISIBLE_PAGE',pages:1};
  }
  if (module!=='PRODUCTS') throw new ShopViewError('UI_CHANGED');
  if (platform==='SHOPEE') {
    const records=await readShopeeCatalog(page);
    if (records) {
      await checkIdentity();
      return {records,scope:'VISIBLE_PAGE',pages:1};
    }
  }
  const tables=page.getByRole('table').filter({visible:true});
  const emptyCatalog=page.getByText(emptyListing).filter({visible:true}).first();
  await (platform==='SHOPEE'?tables.first().or(emptyCatalog).first():tables.first()).waitFor({timeout:4500}).catch(()=>undefined);
  const count=await tables.count();
  if (count>12) throw new ShopViewError('UI_CHANGED');
  if (!count&&platform==='SHOPEE'&&await emptyCatalog.count()) {
    // Shopee can replace the whole catalog table with an empty-state panel. Only that explicit signal counts as empty.
    await checkIdentity();
    return {records:[],scope:'VISIBLE_PAGE',pages:1};
  }
  const results=[];
  for (let index=0;index<count;index++) {
    const table=tables.nth(index);
    const columns=observationColumns(module,await table.getByRole('columnheader').allInnerTexts());
    if (columns.id===undefined&&(platform!=='SHOPEE'||columns.name===undefined)) continue;
    const nonempty=table.locator('td:not([colspan]):visible,[role=cell]:visible').first();
    const empty=page.getByText(emptyListing).filter({visible:true}).first();
    await nonempty.or(empty).first().waitFor({timeout:6500}).catch(()=>undefined);
    const readRows=()=> readRenderedRows(table,{...columns,platform,shopCode:identity.code});
    const rows=await readRows();
    if (rows.length===1&&emptyListing.test(rows[0]?.[0]?.trim()??'')) rows.pop();
    if (!rows.length&&!await empty.count()) continue;
    if (rows.length&&platform==='TIKTOK_SHOP'&&module==='PRODUCTS'&&await table.locator('tbody tr > td:only-child[colspan]').count()) {
      for (let next=0;next<32;next++) {
        const moved=await table.evaluate(async element=>{
          if (element.getBoundingClientRect().bottom<=window.innerHeight) return false;
          const previous=window.scrollY;
          window.scrollBy(0,Math.max(100,Math.floor(window.innerHeight*0.30)));
          await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
          return window.scrollY>previous;
        },undefined,{timeout:1500});
        if (!moved) break;
        rows.push(...await readRows());
      }
    }
    const unique=[...new Map(rows.map(row=>[JSON.stringify(row),row])).values()];
    results.push(unique);
  }
  if (results.length!==1) throw new ShopViewError('UI_CHANGED');
  let records;
  try {records=parseObservations(module,results[0]!,platform==='SHOPEE'?4:8);}
  catch {throw new ShopViewError('UI_CHANGED');}
  await checkIdentity();
  return {records,scope:'VISIBLE_PAGE',...(platform==='SHOPEE'?{pages:1}:{})};
}

async function selectAllOrders(page:Page) {
  const all=page.getByRole('tab',{name:/^(tất cả|all)(?:\s+[\d.,]+)?$/i});
  await all.waitFor({timeout:8000});
  if (await all.getAttribute('aria-selected')!=='true') await all.click({timeout:4000});
  await all.and(page.locator('[aria-selected=true]')).waitFor({timeout:6000});
}

async function readTikTokOrders(page:Page,shopCode:string,allPages:boolean):Promise<ListingRead> {
  await selectAllOrders(page);
  const header=page.getByRole('table').filter({visible:true,has:page.getByRole('columnheader',{name:/^(đơn hàng|order(?: id)?)$/i})});
  await header.waitFor({timeout:6500});
  const columns=observationColumns('ORDERS',await header.getByRole('columnheader').allInnerTexts());
  if (columns.id===undefined||columns.status===undefined) throw new ShopViewError('UI_CHANGED');
  const combined=page.locator('.custom_scroll_table').filter({has:header,visible:true});
  const table=await combined.count()===1?combined:header;
  const empty=page.getByText(emptyListing).filter({visible:true}).first();
  const initial=table.locator('td:not([colspan]):visible,[role=cell]:visible').first();
  await initial.or(empty).first().waitFor({timeout:8000});

  const deadline=Date.now()+105_000;
  const seen=new Map<string,Observation>();
  let covered=0,complete=false,overlap=false;
  const next=page.locator('li.p-pagination-item-next[aria-label]').filter({visible:true});
  const selected=page.locator('li.p-pagination-item-active[aria-label]').filter({visible:true});
  for (let i=0;i<(allPages?30:1)&&Date.now()<deadline;i++) {
    const raw=await readRenderedRows(table,{...columns,platform:'TIKTOK_SHOP',shopCode});
    if (!raw.length&&!await empty.count()) throw new ShopViewError('UI_CHANGED');
    const pageRecords=parseObservations('ORDERS',raw);
    for (const record of pageRecords) {
      if (seen.has(record.remoteId)) overlap=true;
      else seen.set(record.remoteId,record);
    }
    covered++;
    if (!allPages) break;
    const available=await next.count();
    if (available===0) {complete=pageRecords.length<20;break;}
    if (available!==1||await selected.count()!==1) break;
    const disabled=await next.getAttribute('class');
    if (disabled?.split(/\s+/).includes('p-pagination-item-disabled')) {complete=true;break;}
    const previous=await selected.getAttribute('aria-label');
    const firstId=pageRecords[0]?.remoteId;
    if (!previous||!firstId||i===29||deadline-Date.now()<6000) break;
    await next.click({timeout:2500});
    try {
      await page.waitForFunction(({previous,firstId})=>{
        const pager=document.querySelector('li.p-pagination-item-active[aria-label]');
        const first=document.querySelector('.custom_scroll_table tbody tr a[href*="/order/detail"]');
        return !!pager&&pager.getAttribute('aria-label')!==previous&&!!first&&!first.textContent?.includes(firstId);
      },{previous,firstId},{timeout:5500});
    } catch {break;}
  }
  return {records:[...seen.values()],scope:!allPages?'ALL_ORDERS_FIRST_PAGE':complete&&!overlap?'ALL_ORDERS_TAB':'ALL_ORDERS_PARTIAL',pages:covered};
}

const afterSaleHeader='tr[class*="_TBodyRowHeader_"]';
async function readTikTokAfterSales(page:Page):Promise<ListingRead> {
  await selectAllOrders(page);
  const table=page.locator('table[class*="_listTableContainer_"]').filter({visible:true});
  await table.waitFor({timeout:6500});
  const headers=table.locator(afterSaleHeader).filter({visible:true});
  const empty=page.getByText(/^(?:chưa có yêu cầu(?: trả hàng(?:\/hoàn tiền)?)? nào|không (?:có|tìm thấy) yêu cầu(?: trả hàng(?:\/hoàn tiền)?)?)$/i)
    .or(page.getByText(emptyListing)).filter({visible:true}).first();
  await headers.first().or(empty).first().waitFor({timeout:7500});
  const results=new Map<string,NonNullable<Observation['afterSales']>>();
  const next=page.locator('li.core-pagination-item-next[aria-label]').filter({visible:true});
  const active=page.locator('li.core-pagination-item-active[aria-label]').filter({visible:true});
  const deadline=Date.now()+35_000;
  let pages=0,caseCount=0,complete=false;
  while (pages<12&&Date.now()<deadline) {
    const raw=await headers.evaluateAll(nodes=>nodes.map(header=>{
      const label=Array.from(header.querySelectorAll('div,span')).find(e=>e.childElementCount===0&&
        /^(?:id đơn hàng|mã đơn hàng|order id)\s*[:：]?$/i.test(e.textContent?.trim()??''));
      const codes=Array.from(label?.parentElement?.children??[]).map(e=>e.textContent?.trim()??'').filter(text=>/^\d{8,30}$/.test(text));
      const order=codes.length===1?codes[0]!:'';
      const data=header.nextElementSibling;
      const cells=data?.matches('tr[class*="_TBodyRowData_"]')?data.querySelectorAll<HTMLTableCellElement>(':scope > td'):undefined;
      return {order,type:cells?.[0]?.innerText.trim().split('\n')[0]??'',status:cells?.[2]?.innerText.trim().split('\n')[0]??''};
    }));
    if ((!raw.length&&!await empty.count())||raw.some(row=>!/^\d{8,30}$/.test(row.order)||!row.type||!row.status)) {
      if (pages) break;
      throw new ShopViewError('UI_CHANGED');
    }
    caseCount+=raw.length;
    for (const row of raw) {
      const outcome=parseAfterSale(row.type,row.status);
      const entries=results.get(row.order)??[];
      if (!entries.some(entry=>entry.type===outcome.type&&entry.state===outcome.state)) entries.push(outcome);
      results.set(row.order,entries);
    }
    pages++;
    if (!raw.length) {complete=true;break;}
    const controls=await next.count();
    if (controls!==1||await active.count()!==1) break;
    if ((await next.getAttribute('class'))?.split(/\s+/).includes('core-pagination-item-disabled')) {complete=true;break;}
    if (pages===12||deadline-Date.now()<6000) break;
    const previous=await active.getAttribute('aria-label');
    const previousFirst=raw[0]!.order;
    try {
      await next.click({timeout:2500});
      await page.waitForFunction(({previous,previousFirst,afterSaleHeader})=>{
        const current=document.querySelector('li.core-pagination-item-active[aria-label]');
        const row=document.querySelector(afterSaleHeader);
        return !!current&&current.getAttribute('aria-label')!==previous&&!!row&&!row.textContent?.includes(previousFirst);
      },{previous,previousFirst,afterSaleHeader},{timeout:5500});
    } catch {break;}
  }
  return {records:[...results].map(([remoteId,afterSales])=>({remoteId,afterSales})),
    scope:complete?'AFTER_SALES_TAB':'AFTER_SALES_PARTIAL',pages,caseCount};
}

function readRenderedRows(table:Locator,columns:ReturnType<typeof observationColumns>&{platform:ShopPlatform;shopCode:string}) {
  return table.getByRole('row').evaluateAll((nodes,{id,name,status,available,price,platform,shopCode})=>nodes.flatMap(node=>{
      if (!(node instanceof HTMLElement)||!node.getClientRects().length) return [];
      const cells=node.querySelectorAll(':scope > td, :scope > [role=cell]');
      if (!cells.length||(cells.length===1&&cells[0]?.hasAttribute('colspan')&&(id??0)>0)) return [];
      const row=[id,name,status,available,price].map(position=>position===undefined?'':(cells[position] as HTMLElement|undefined)?.innerText?.slice(0,700)??'');
      if (platform==='SHOPEE') {
        const ids=new Set<string>();
        for (const element of node.querySelectorAll('a[href]')) {
          const href=new URL((element as HTMLAnchorElement).href);
          const seller=href.origin==='https://banhang.shopee.vn'?/^\/portal\/product\/(?:edit\/|detail\/)?(\d{4,22})(?:\/edit)?\/?$/.exec(href.pathname):null;
          const publicId=href.origin==='https://shopee.vn'?/(?:-i\.|\/product\/)(\d{3,22})[./](\d{4,22})\/?$/.exec(href.pathname):null;
          if (seller?.[1]) ids.add(seller[1]);
          if (publicId?.[1]===shopCode&&publicId?.[2]) ids.add(publicId[2]);
        }
        if (ids.size===1) {
          const linked=[...ids][0]!;
          const visible=row[0]?.trim();
          const explicit=visible&&/^\d{4,22}$/.test(visible)?visible:
            /(?:^|\n)\s*(?:id|mã sản phẩm|id sản phẩm|product id)\s*[:：#]\s*(\d{4,22})(?:\s*\n|$)/i.exec(visible??'')?.[1];
          if (explicit&&explicit!==linked) return [['','','','','']];
          if (!row[1]&&visible&&!/^\d+$/.test(visible)) row[1]=visible.split('\n')[0]??'';
          row[0]=linked;
        } else if (ids.size>1) return [['','','','','']];
      }
      return [row];
    }),columns);
}
