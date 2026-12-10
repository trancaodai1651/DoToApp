import { z } from 'zod';
import { id,platform,sku } from './index.js';

const listing=z.object({platform,shop:id,product:id}).strict();
export const createProductGroup=z.object({
  name:z.string().trim().min(1).max(125),
  sku:sku.optional(),
  products:z.array(listing).min(2).max(30),
}).strict().refine(input=>new Set(input.products.map(x=>JSON.stringify([x.platform,x.shop]))).size===input.products.length,
  'Chọn một sản phẩm trên mỗi shop.');

export const readOrderNotices=z.object({ids:z.array(z.uuid()).min(1).max(30)}).strict();
export const observedOrderStates=['PENDING_SHIPMENT','IN_TRANSIT','DELIVERED','CANCELLED','RETURNED','REFUNDED','PENDING',
  'RETURN_REQUESTED','REFUND_REQUESTED','REQUEST_CLOSED','UNKNOWN'] as const;
export type ObservedOrderState=(typeof observedOrderStates)[number];

export type AfterSale={
  type:'RETURN_REFUND'|'REFUND_ONLY'|'UNKNOWN';
  state:'RETURNED'|'REFUNDED'|'RETURN_REQUESTED'|'REFUND_REQUESTED'|'REQUEST_CLOSED'|'UNKNOWN';
};
