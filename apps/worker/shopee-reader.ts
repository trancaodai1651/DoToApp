/// <reference lib="dom" />
import type { Page } from 'playwright';
import { emptyListing,observationOrderState } from '../../packages/adapters/tiktok-observations.js';
import type { Observation } from '../../packages/adapters/tiktok-observations.js';

type ShopeeModule='ORDERS'|'VOUCHERS';
const statusHeader={ORDERS:/^(?:trạng thái(?: đơn hàng)?|order status|status)$/i,VOUCHERS:/^(?:trạng thái|status)$/i};
const nameHeader=/^(?:tên (?:chương trình|voucher|mã giảm giá)(?: khuyến mãi)?|voucher name|promotion name|thông tin voucher)$/i;
const emptyShopee=/^(?:không tìm thấy|chưa có|không có) (?:voucher|mã giảm giá|chương trình khuyến mãi)(?: nào)?$/i;

export async function readShopeeRows(page:Page,module:ShopeeModule):Promise<Observation[]|undefined> {
  const table=page.getByRole('table').filter({visible:true,has:page.getByRole('columnheader',{name:statusHeader[module]})});
  const empty=page.getByText(module==='ORDERS'?emptyListing:emptyShopee).filter({visible:true}).first();
  await table.first().or(empty).first().waitFor({timeout:5500}).catch(()=>undefined);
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
