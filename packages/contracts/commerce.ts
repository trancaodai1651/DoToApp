import { z } from 'zod';
import { id,platform,sku } from './index.js';

export const marketplaceListing=z.object({platform,shop:id,product:id}).strict();
export const createProductGroup=z.object({
  name:z.string().trim().min(1).max(125),
  sku:sku.optional(),
  products:z.array(marketplaceListing).min(2).max(30),
}).strict().refine(input=>new Set(input.products.map(x=>JSON.stringify([x.platform,x.shop]))).size===input.products.length,
  'Chọn một sản phẩm trên mỗi shop.');

export const readOrderNotices=z.object({ids:z.array(z.uuid()).min(1).max(30)}).strict();
const draftFields={
  title:z.string().trim().min(1).max(120),description:z.string().trim().min(1).max(5000),
  sellerSku:sku.optional(),priceVnd:z.number().int().min(1).max(1_000_000_000),
  quantity:z.number().int().min(0).max(1_000_000),
  images:z.array(z.url({protocol:/^https$/})).max(9).refine(urls=>urls.every(value=>{
    const url=new URL(value);
    return value.length<=1024&&!url.username&&!url.password;
  }),'Ảnh cần liên kết HTTPS không chứa thông tin đăng nhập.'),
};
const targetList=z.array(z.object({platform,shop:id}).strict()).max(25).refine(targets=>
  new Set(targets.map(target=>JSON.stringify([target.platform,target.shop]))).size===targets.length,'Mỗi cửa hàng chỉ được chọn một lần.');
export const createMarketplaceDraft=z.object({id:z.uuid(),...draftFields,targets:targetList,source:marketplaceListing.optional()}).strict();
export const editMarketplaceDraft=z.object({id:z.uuid(),version:z.number().int().positive(),...draftFields}).strict();
export const archiveMarketplaceDraft=z.object({id:z.uuid(),version:z.number().int().positive()}).strict();
export const observedOrderStates=['PENDING_SHIPMENT','IN_TRANSIT','DELIVERED','CANCELLED','RETURNED','REFUNDED','PENDING',
  'RETURN_REQUESTED','REFUND_REQUESTED','REQUEST_CLOSED','UNKNOWN'] as const;
export type ObservedOrderState=(typeof observedOrderStates)[number];

export type AfterSale={
  type:'RETURN_REFUND'|'REFUND_ONLY'|'UNKNOWN';
  state:'RETURNED'|'REFUNDED'|'RETURN_REQUESTED'|'REFUND_REQUESTED'|'REQUEST_CLOSED'|'UNKNOWN';
};
