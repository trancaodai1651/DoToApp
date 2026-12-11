import { z } from 'zod';
import { id,platform } from './index.js';

export const marketplaceOrder=z.object({platform,shop:id,order:id}).strict();
export type MarketplaceOrderKey=z.infer<typeof marketplaceOrder>;
export type DeliveryMilestone={kind:'PAID'|'READY'|'SHIPPED'|'DELIVERED'|'CANCELLED';at:string;trackingCode?:string};
export type OrderShipment={trackingCode:string;carrier?:string};
export type OrderFulfillment={
  platform:string;shop:string;order_id:string;placed_at:string|null;status:string|null;state:string;observed_at:string|null;
  shipments:OrderShipment[];milestones:DeliveryMilestone[];observations:{state:string;status:string;seen_at:string}[];
};
