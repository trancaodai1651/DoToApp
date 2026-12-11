import { z } from 'zod';
import { id,platform } from './index.js';

export const marketplaceOrder=z.object({platform,shop:id,order:id}).strict();
export type MarketplaceOrderKey=z.infer<typeof marketplaceOrder>;
export type DeliveryMilestone={kind:'PAID'|'READY'|'SHIPPED'|'DELIVERED'|'CANCELLED';at:string;trackingCode?:string};
export const shipmentKey=marketplaceOrder.extend({trackingCode:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{4,79}$/)});
export type ShipmentKey=z.infer<typeof shipmentKey>;
export type CarrierEvent={at:string;title:string;location?:string};
export type CarrierTracking={checkedAt:string;events:CarrierEvent[]};
export type OrderShipment={trackingCode:string;carrier?:string};
export type OrderItem={sku?:string;sellerSku?:string;product?:string;name?:string;variation?:string;quantity:number;unitPrice?:string};
export function isJtExpress(carrier?:string) {
  return /^j\s*&\s*t(?:\s+express)?$/i.test(carrier?.trim()??'');
}
export type OrderFulfillment={
  platform:string;shop:string;order_id:string;placed_at:string|null;status:string|null;state:string;observed_at:string|null;
  items:OrderItem[];itemSource:'EXPORT'|'WAREHOUSE'|null;
  tracking:Record<string,CarrierTracking>;carrierRefreshAvailable:boolean;
  shipments:OrderShipment[];milestones:DeliveryMilestone[];observations:{state:string;status:string;seen_at:string}[];
};
