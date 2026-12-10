/// <reference lib="dom" />
import type { Locator,Page } from 'playwright';
import { emptyListing,observationColumns,parseObservations,type Observation,type ObservationModule } from '../../packages/adapters/tiktok-observations.js';
import type { ShopPlatform } from '../../packages/contracts/shop-browser.js';

const origins={TIKTOK_SHOP:'https://seller-vn.tiktok.com',SHOPEE:'https://banhang.shopee.vn'} as const;
const routes={TIKTOK_SHOP:{PRODUCTS:'/product/manage',ORDERS:'/order'},SHOPEE:{PRODUCTS:'/portal/product/list/all',ORDERS:null}} as const;
const identityLabel={TIKTOK_SHOP:'mã cửa hàng|mã shop|shop code',SHOPEE:'mã cửa hàng|mã shop|id cửa hàng|id shop|shop id'};
const identityFormat={TIKTOK_SHOP:'[A-Z0-9-]{5,32}',SHOPEE:'[0-9]{3,22}'};
export const shopeeProfile='/portal/settings/shop/profile';

export class ShopViewError extends Error {
  constructor(readonly state:'NEEDS_LOGIN'|'NEEDS_PROFILE'|'WRONG_SHOP'|'UI_CHANGED'|'DENIED'|'RETRY') {super(state);}
}

export async function readShopIdentity(page:Page,platform:ShopPlatform) {
  const url=new URL(page.url());
  if (url.origin!==origins[platform]||url.username||url.password||/\/(login|register)(?:\/|$)/.test(url.pathname)) return;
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
    const hrefs=await page.getByRole('link',{name:/^(xem shop(?: của tôi)?|xem cửa hàng|view (?:my )?shop)$/i}).filter({visible:true})
      .evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href')));
    for (const href of hrefs) {
      if (!href) continue;
      const storefront=/^https:\/\/shopee\.vn\/shop\/([0-9]{3,22})(?:[/?#]|$)/.exec(href);
      if (storefront) codes.add(storefront[1]);
    }
  }
  if (codes.size===1) return {code:[...codes][0]!,url:url.href};
}

async function visit(page:Page,platform:ShopPlatform,target:string) {
  const url=new URL(target);
  if (url.origin!==origins[platform]||url.username||url.password) throw new ShopViewError('UI_CHANGED');
  const response=await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:10_000});
  const current=new URL(page.url());
  if (current.pathname.startsWith('/account/login')||current.origin!==origins[platform]||
      await page.locator('input[type="password"]:visible').count()) throw new ShopViewError('NEEDS_LOGIN');
  if (response?.status()===403||await page.getByText(/^(không có quyền truy cập|access denied|permission denied)$/i).filter({visible:true}).count())
    throw new ShopViewError('DENIED');
  if (response&&response.status()>=500) throw new ShopViewError('RETRY');
}

async function verify(page:Page,platform:ShopPlatform,identity:{url:string;code:string}) {
  await visit(page,platform,identity.url);
  const labels=identityLabel[platform]+(platform==='SHOPEE'?'|xem shop|xem cửa hàng|view shop':'');
  const anchor=page.getByText(new RegExp('^(?:'+labels+')\\b','i')).filter({visible:true}).first();
  await anchor.waitFor({timeout:4500}).catch(()=>undefined);
  const observed=await readShopIdentity(page,platform);
  if (!observed) throw new ShopViewError('NEEDS_PROFILE');
  if (observed.code!==identity.code) throw new ShopViewError('WRONG_SHOP');
}

export type ListingRead={records:Observation[];scope:'VISIBLE_PAGE'|'ALL_ORDERS_FIRST_PAGE'|'ALL_ORDERS_PARTIAL'|'ALL_ORDERS_TAB';pages?:number};

export async function readShopListing(page:Page,platform:ShopPlatform,identity:{url:string;code:string},module:ObservationModule,allPages=true):Promise<ListingRead> {
  const path=routes[platform][module];
  if (!path) throw new ShopViewError('UI_CHANGED');
  await verify(page,platform,identity);
  await visit(page,platform,origins[platform]+path);
  if (new URL(page.url()).pathname.replace(/\/$/,'')!==path) throw new ShopViewError('UI_CHANGED');
  if (platform==='TIKTOK_SHOP'&&module==='ORDERS') {
    const read=await readTikTokOrders(page,identity.code,allPages);
    await verify(page,platform,identity);
    return read;
  }
  const tables=page.getByRole('table').filter({visible:true});
  await tables.first().waitFor({timeout:4500}).catch(()=>undefined);
  const count=await tables.count();
  if (count>12) throw new ShopViewError('UI_CHANGED');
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
  await verify(page,platform,identity);
  return {records,scope:'VISIBLE_PAGE'};
}

async function readTikTokOrders(page:Page,shopCode:string,allPages:boolean):Promise<ListingRead> {
  const all=page.getByRole('tab',{name:/^(tất cả|all)(?:\s+[\d.,]+)?$/i});
  await all.waitFor({timeout:8000});
  if (await all.getAttribute('aria-selected')!=='true') await all.click({timeout:4000});
  await all.and(page.locator('[aria-selected=true]')).waitFor({timeout:6000});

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

function readRenderedRows(table:Locator,columns:ReturnType<typeof observationColumns>&{platform:ShopPlatform;shopCode:string}) {
  return table.getByRole('row').evaluateAll((nodes,{id,name,status,available,price,platform,shopCode})=>nodes.flatMap(node=>{
      if (!(node instanceof HTMLElement)||!node.getClientRects().length) return [];
      const cells=node.querySelectorAll(':scope > td, :scope > [role=cell]');
      if (!cells.length||(cells.length===1&&cells[0]?.hasAttribute('colspan')&&(id??0)>0)) return [];
      const row=[id,name,status,available,price].map(position=>position===undefined?'':(cells[position] as HTMLElement|undefined)?.innerText?.slice(0,700)??'');
      if (platform==='SHOPEE'&&!row[0]) {
        const ids=new Set<string>();
        for (const element of node.querySelectorAll('a[href]')) {
          const href=new URL((element as HTMLAnchorElement).href);
          const seller=href.origin==='https://banhang.shopee.vn'?/^\/portal\/product\/(\d{4,22})(?:\/edit)?\/?$/.exec(href.pathname):null;
          const publicId=href.origin==='https://shopee.vn'?/(?:-i\.|\/product\/)(\d{3,22})[./](\d{4,22})\/?$/.exec(href.pathname):null;
          if (seller?.[1]) ids.add(seller[1]);
          if (publicId?.[1]===shopCode&&publicId?.[2]) ids.add(publicId[2]);
        }
        if (ids.size===1) row[0]=[...ids][0]!;
      }
      return [row];
    }),columns);
}
