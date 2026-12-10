/// <reference lib="dom" />
import type { Page,Request } from 'playwright';
import { emptyListing,observationOrderState,parseObservations } from '../../packages/adapters/tiktok-observations.js';
import type { Observation } from '../../packages/adapters/tiktok-observations.js';

type ShopeeModule='ORDERS'|'VOUCHERS';
const shopeeViewStore=/^(?:xem (?:shop(?: của tôi)?|cửa hàng)(?: trên shopee)?|view (?:my )?shop)$/i;
const statusHeader={ORDERS:/^(?:trạng thái(?: đơn hàng)?|order status|status)$/i,VOUCHERS:/^(?:trạng thái|status)$/i};
const nameHeader=/^(?:tên (?:chương trình|voucher|mã giảm giá)(?: khuyến mãi)?|voucher name|promotion name|thông tin voucher)$/i;
const emptyShopee=/^(?:không tìm thấy|chưa có|không có) (?:voucher|mã giảm giá|chương trình khuyến mãi)(?: nào)?$/i;

export async function readShopeeCatalog(page:Page):Promise<Observation[]|undefined> {
  const catalog=page.locator('.product-list-view').filter({visible:true});
  await catalog.or(page.locator('table').filter({visible:true})).first().waitFor({timeout:5500}).catch(()=>undefined);
  if (await catalog.count()!==1) return;
  const rows=catalog.locator('.eds-table__main-body tr.eds-table__row').filter({visible:true});
  const empty=catalog.getByText(emptyListing).filter({visible:true}).first();
  await rows.first().or(empty).first().waitFor({timeout:5500}).catch(()=>undefined);
  if (!await rows.count()) return await empty.count()?[]:undefined;
  const values=await rows.evaluateAll(elements=>elements.map(element=>{
    const matches=Array.from(element.querySelectorAll<HTMLAnchorElement>('a[href]')).flatMap(link=>{
      const url=new URL(link.href);
      const id=url.origin==='https://banhang.shopee.vn'&&/^\/portal\/product\/(\d{4,22})\/?$/.exec(url.pathname)?.[1];
      const name=link.innerText.trim();
      return id&&name?[{id,name}]:[];
    });
    const row=element instanceof HTMLTableRowElement?Array.from(element.cells,cell=>cell.innerText).join('\n').normalize('NFC'):'';
    const ids=new Set([...row.matchAll(/(?:^|\n)\s*id sản phẩm\s*[:：]\s*(\d{4,22})(?=\s*(?:\n|$))/gi)].map(match=>match[1]));
    if (matches.length!==1||ids.size!==1||!ids.has(matches[0]!.id)) return;
    return [matches[0]!.id,matches[0]!.name];
  }));
  if (values.some(value=>!value)) return;
  try {return parseObservations('PRODUCTS',values as string[][],4);}
  catch {return;}
}

function buyerURL(href:string|null) {
  if (!href) return;
  try {
    const url=new URL(href);
    if (url.origin==='https://shopee.vn'&&!url.username&&!url.password) return url;
  } catch {return;}
}

export function storefrontCode(href:string|null) {
  const url=buyerURL(href);
  return url?/^\/shop\/([0-9]{3,22})\/?$/.exec(url.pathname)?.[1]:undefined;
}

export function shopeeStoreControl(page:Page) {
  return page.getByRole('link',{name:shopeeViewStore}).or(page.getByRole('button',{name:shopeeViewStore})).filter({visible:true});
}

export async function readLinkedShopeeStore(page:Page) {
  const controls=shopeeStoreControl(page);
  if (await controls.count()!==1) return;
  const href=await controls.getAttribute('href');
  const direct=storefrontCode(href);
  if (direct) return direct;
  const url=buyerURL(href);
  if (href&&href!=='#'&&!url) return;
  if (!url) {
    const context=page.context();
    const navigations:Request[]=[];
    const navigation=(request:Request)=>{
      if (!request.isNavigationRequest()||request.resourceType()!=='document') return;
      if (storefrontCode(request.url())) navigations.push(request);
    };
    context.on('request',navigation);
    try {
      const popup=page.waitForEvent('popup',{timeout:3500}).catch(()=>undefined);
      await controls.click({timeout:1800}).catch(()=>undefined);
      const opened=await popup;
      try {
        await opened?.waitForLoadState('domcontentloaded',{timeout:4500}).catch(()=>undefined);
        const buyer=opened??page;
        const codes=new Set<string>();
        for (const request of navigations) {
          try {
            if (request.frame()===buyer.mainFrame()) codes.add(storefrontCode(request.url())!);
          } catch {
            // The first navigation of a popup can begin before its frame is created.
            if (opened&&navigations.length===1) codes.add(storefrontCode(request.url())!);
          }
        }
        const code=await codeFromStorePage(buyer);
        if (code) codes.add(code);
        return codes.size===1?[...codes][0]:undefined;
      } finally {await opened?.close().catch(()=>undefined);}
    } finally {context.off('request',navigation);}
  }
  const openBuyer=await page.context().newPage();
  try {
    await openBuyer.goto(url.href,{waitUntil:'domcontentloaded',timeout:5000}).catch(()=>undefined);
    return await codeFromStorePage(openBuyer);
  } finally {await openBuyer.close().catch(()=>undefined);}
}

async function codeFromStorePage(page:Page) {
  if (!buyerURL(page.url())) return;
  const canonical=page.locator('link[rel~="canonical"]');
  const meta=await canonical.count()===1?await canonical.getAttribute('href'):null;
  const socialURL=page.locator('meta[property="og:url"]');
  const publicURL=await socialURL.count()===1?await socialURL.getAttribute('content'):null;
  const codes=new Set([storefrontCode(page.url()),storefrontCode(meta),storefrontCode(publicURL)].filter(Boolean));
  return codes.size===1?[...codes][0]:undefined;
}

export async function codeFromShopeeSellerCatalog(page:Page) {
  const links=page.getByRole('link',{name:/^(?:xem trên shopee|xem sản phẩm trên shopee|view on shopee)$/i}).filter({visible:true});
  await links.first().waitFor({timeout:2500}).catch(()=>undefined);
  const codes=new Set<string>();
  for (const href of await links.evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href')))) {
    const url=buyerURL(href);
    const code=url&&/(?:-i\.|^\/product\/)([0-9]{3,22})[./][0-9]{4,22}\/?$/.exec(url.pathname)?.[1];
    if (code) codes.add(code);
  }
  return codes.size===1?[...codes][0]:undefined;
}

export async function readShopeeRows(page:Page,module:ShopeeModule):Promise<Observation[]|undefined> {
  const table=page.getByRole('table').filter({visible:true,has:page.getByRole('columnheader',{name:statusHeader[module]})});
  const empty=page.getByText(module==='ORDERS'?emptyListing:emptyShopee).filter({visible:true}).first();
  const noOrders=page.locator('.order-list-table-all .empty-order-wrapper').filter({visible:true});
  const surface=table.first().or(empty);
  await (module==='ORDERS'?surface.or(noOrders):surface).first().waitFor({timeout:6500}).catch(()=>undefined);
  if (module==='ORDERS') {
    const zero=page.locator('.order-list-result-count').filter({hasText:/^\s*0\s+đơn hàng\s*$/i,visible:true});
    const all=page.locator('.order-list-l1-tab-fix-top-card .eds-tabs__nav-tab.active')
      .filter({hasText:/^\s*tất cả\s*$/i,visible:true});
    if (await noOrders.count()===1&&await zero.count()===1&&await all.count()===1) return [];
  } else if (await page.locator('.eds-react-table-container').filter({has:empty,visible:true}).count()===1) {
    const all=page.getByRole('tab',{name:/^tất cả$/i,selected:true}).filter({visible:true});
    if (await all.count()===1) return [];
    return;
  }
  if (!await table.count()&&await empty.count()) return [];
  if (await table.count()!==1) return;
  const titles=(await table.getByRole('columnheader').allInnerTexts()).map(text=>text.trim().normalize('NFC'));
  const statusCol=titles.findIndex(text=>statusHeader[module].test(text));
  const nameCol=titles.findIndex(text=>nameHeader.test(text));
  if (module==='VOUCHERS'&&nameCol<0) return;
  const rows=await table.getByRole('row').evaluateAll((nodes,{module,statusCol,nameCol})=>nodes.flatMap(node=>{
    if (!(node instanceof HTMLElement)||!node.getClientRects().length) return [];
    const cells=node.querySelectorAll<HTMLElement>(':scope > td, :scope > [role=cell]');
    if (cells.length<=statusCol) return [];
    const ids=new Set<string>();
    for (const link of node.querySelectorAll<HTMLAnchorElement>('a[href]')) {
      const url=new URL(link.href);
      if (url.origin!=='https://banhang.shopee.vn') continue;
      const pattern=module==='ORDERS'?/^\/portal\/sale\/order\/(?:detail\/)?([0-9A-Z]{10,25})\/?$/i:
        /^\/portal\/marketing\/vouchers\/(?:edit\/|detail\/)?([0-9]{3,22})\/?$/i;
      const id=pattern.exec(url.pathname)?.[1];
      if (id&&/\d/.test(id)) ids.add(id);
    }
    return [{remoteId:ids.size===1?[...ids][0]:undefined,status:cells[statusCol]?.innerText.trim().split('\n')[0]??'',
      name:nameCol>=0?cells[nameCol]?.innerText.trim().split('\n')[0]:undefined}];
  }),{module,statusCol,nameCol});
  if (!rows.length) return await empty.count()?[]:undefined;
  const records=new Map<string,Observation>();
  if (rows.length>150) return;
  for (const row of rows) {
    const {remoteId}=row;
    const status=row.status.normalize('NFC').replace(/\s+/g,' ');
    const name=row.name?.normalize('NFC').trim();
    if (!remoteId||!status||!/^[-\p{L}\p{M}\d /()]{1,65}$/u.test(status)||(module==='VOUCHERS'&&(!name||name.length>250))) return;
    const record:Observation={remoteId,status,...(name?{name}:{}),...(module==='ORDERS'?{orderState:observationOrderState(status)}:{})};
    const existing=records.get(remoteId);
    if (existing&&JSON.stringify(existing)!==JSON.stringify(record)) return;
    records.set(remoteId,record);
  }
  return [...records.values()];
}
