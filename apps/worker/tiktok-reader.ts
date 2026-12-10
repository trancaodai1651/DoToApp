/// <reference lib="dom" />
import type { Page } from 'playwright';
import { emptyListing,observationColumns,parseObservations,type ObservationModule } from '../../packages/adapters/tiktok-observations.js';

const origin='https://seller-vn.tiktok.com';
const routes={PRODUCTS:'/product/manage',ORDERS:'/order'} as const;
const shopLabel='mã cửa hàng|mã shop|shop code';
const inlineCode=new RegExp('^(?:'+shopLabel+')\\s*[:：]\\s*([A-Z0-9-]{5,32})$','i');
const lineCode=new RegExp('^(?:'+shopLabel+')\\s*[:：]?\\n\\s*([A-Z0-9-]{5,32})$','i');
export class TikTokViewError extends Error {
  constructor(readonly state:'NEEDS_LOGIN'|'NEEDS_PROFILE'|'WRONG_SHOP'|'UI_CHANGED'|'DENIED'|'RETRY') {super(state);}
}

export async function readShopIdentity(page:Page) {
  const url=new URL(page.url());
  if (url.origin!==origin||url.username||url.password||!/^\/(account|profile|seller|user|shop|settings|homepage)(?:\/|$)/.test(url.pathname)||
      /\/(login|register)(?:\/|$)/.test(url.pathname)) return;
  const labels=page.getByText(new RegExp('^(?:'+shopLabel+')(?:\\s*[:：](?:\\s*[A-Z0-9-]{5,32})?)?$','i')).filter({visible:true});
  const values=await labels.evaluateAll(nodes=>nodes.flatMap(node=>[node,node.parentElement,node.parentElement?.parentElement]
    .map(element=>(element as HTMLElement|null)?.innerText.trim()).filter((value):value is string=>!!value&&value.length<=75)));
  const codes=new Set(values.map(value=>(inlineCode.exec(value.normalize('NFC'))??lineCode.exec(value.normalize('NFC')))?.[1]).filter(Boolean));
  if (codes.size===1) return {code:[...codes][0]!,url:url.href};
}

async function visit(page:Page,target:string) {
  const url=new URL(target);
  if (url.origin!==origin||url.username||url.password) throw new TikTokViewError('UI_CHANGED');
  const response=await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:10_000});
  const current=new URL(page.url());
  if (current.pathname.startsWith('/account/login')||current.origin!==origin||
      await page.locator('input[type="password"]:visible').count()) throw new TikTokViewError('NEEDS_LOGIN');
  if (response?.status()===403||await page.getByText(/^(không có quyền truy cập|access denied|permission denied)$/i).filter({visible:true}).count())
    throw new TikTokViewError('DENIED');
  if (response&&response.status()>=500) throw new TikTokViewError('RETRY');
}

async function verify(page:Page,identity:{url:string;code:string}) {
  await visit(page,identity.url);
  const anchor=page.getByText(new RegExp('^(?:'+shopLabel+')\\b','i')).filter({visible:true}).first();
  await anchor.waitFor({timeout:4500}).catch(()=>undefined);
  const observed=await readShopIdentity(page);
  if (!observed) throw new TikTokViewError('NEEDS_PROFILE');
  if (observed.code!==identity.code) throw new TikTokViewError('WRONG_SHOP');
}

export async function readTikTokListing(page:Page,identity:{url:string;code:string},module:ObservationModule) {
  await verify(page,identity);
  await visit(page,origin+routes[module]);
  if (new URL(page.url()).pathname.replace(/\/$/,'')!==routes[module]) throw new TikTokViewError('UI_CHANGED');
  const tables=page.getByRole('table').filter({visible:true});
  await tables.first().waitFor({timeout:4500}).catch(()=>undefined);
  const count=await tables.count();
  if (count>12) throw new TikTokViewError('UI_CHANGED');
  const results=[];
  for (let index=0;index<count;index++) {
    const table=tables.nth(index);
    const columns=observationColumns(module,await table.getByRole('columnheader').allInnerTexts());
    if (columns.id===undefined) continue;
    const rows=await table.getByRole('row').evaluateAll((nodes,{id,name,status})=>nodes.flatMap(node=>{
      if (!(node instanceof HTMLElement)||!node.getClientRects().length) return [];
      const cells=node.querySelectorAll(':scope > td, :scope > [role=cell]');
      if (!cells.length||id===undefined) return [];
      return [[id,name,status].map(position=>position===undefined?'':(cells[position] as HTMLElement|undefined)?.innerText?.slice(0,700)??'')];
    }),columns);
    if (rows.length===1&&emptyListing.test(rows[0]?.[0]?.trim()??'')) rows.pop();
    if (!rows.length&&!await table.getByText(emptyListing).filter({visible:true}).count()) continue;
    results.push(rows);
  }
  if (results.length!==1) throw new TikTokViewError('UI_CHANGED');
  let records;
  try {records=parseObservations(module,results[0]!);}
  catch {throw new TikTokViewError('UI_CHANGED');}
  await verify(page,identity);
  return records;
}
