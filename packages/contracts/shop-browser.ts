import { z } from 'zod';

export const shopPlatform=z.enum(['TIKTOK_SHOP','SHOPEE']);
export type ShopPlatform=z.infer<typeof shopPlatform>;
export const browserViewport={width:1200,height:800};
const point={x:z.number().int().min(0).max(browserViewport.width-1),y:z.number().int().min(0).max(browserViewport.height-1)};
export const browserGesture=z.discriminatedUnion('type',[
  z.object({type:z.literal('login'),field:z.enum(['account','password','switch-password'])}).strict(),
  // Return to the fixed official Seller Center entry. No URL is accepted from the client.
  z.object({type:z.literal('seller')}).strict(),
  z.object({type:z.literal('click'),...point}).strict(),
  z.object({type:z.literal('drag'),...point,to:z.object(point).strict()}).strict(),
  z.object({type:z.literal('scroll'),...point,delta:z.number().int().min(-900).max(900)}).strict(),
  z.object({type:z.literal('text'),text:z.string().min(1).max(512)}).strict(),
  z.object({type:z.literal('key'),key:z.enum(['Tab','Shift+Tab','Enter','Escape','Backspace','Delete','ArrowUp','ArrowDown',
    'ArrowLeft','ArrowRight','Home','End','PageUp','PageDown','Control+a'])}).strict(),
]);
export const browserAction=z.discriminatedUnion('action',[
  z.object({action:z.literal('frame'),id:z.uuid(),controller:z.uuid()}).strict(),
  z.object({action:z.literal('input'),id:z.uuid(),controller:z.uuid(),gesture:browserGesture}).strict(),
  z.object({action:z.literal('credentials'),id:z.uuid(),controller:z.uuid(),
    account:z.string().trim().min(1).max(160).regex(/^[^\u0000-\u001f\u007f]+$/),password:z.string().min(1).max(256)}).strict(),
  z.object({action:z.literal('save'),id:z.uuid(),controller:z.uuid()}).strict(),
  z.object({action:z.literal('reauth'),id:z.uuid()}).strict(),
  z.object({action:z.literal('cancel'),id:z.uuid()}).strict(),
]);
export type BrowserAction=z.infer<typeof browserAction>;
export type BrowserGesture=z.infer<typeof browserGesture>;
export type ShopPilotStatus='RUNNING'|'PARTIAL'|'NEEDS_PROFILE'|'NEEDS_LOGIN'|'WRONG_SHOP'|'UI_CHANGED'|'RETRY'|'DENIED'|'VERIFY'|'SELLER_ERROR';
export type ShopModuleState='OBSERVED'|'EMPTY'|'UI_CHANGED'|'DENIED'|'RETRY'|'SELLER_ERROR'|'NEEDS_PROFILE';
export type ShopPilotStep={state:string;stage:string;view?:string;host?:string;route?:string;hops?:number;recoveries?:number};
/** Connections the worker egress refused or could not open during one run. Hostname and fixed reason only. */
export type ShopEgressRefusal={host:string;reason:'NOT_ALLOWED'|'LIMIT'|'DNS'|'PRIVATE'|'UPSTREAM';count:number};
export type ShopPilot={state:ShopPilotStatus;job:string;attemptedAt:string;shop:string|null;
  modules:Partial<Record<'PRODUCTS'|'ORDERS'|'AFTER_SALES'|'VOUCHERS',{state:ShopModuleState;count?:number;stored?:number;
    scope?:string;pages?:number;successfulAt?:string}>>;
  diagnostic?:{status:string;steps:ShopPilotStep[];egress?:ShopEgressRefusal[]}|null;
  products?:{id:string;name?:string;status?:string}[]};
export type ShopBrowserSession={id:string;platform:ShopPlatform;state:'LOGIN'|'REVIEW';expiresAt:string;node?:string;pilot?:ShopPilot};
export type ShopLoginControls={account:boolean;password:boolean;switchPassword:boolean};
export type ShopVerification='VERIFY'|'UPDATE_REQUIRED';
export type ShopeeStage='LOGIN'|'CHALLENGE'|'SELLER'|'SELLER_ERROR'|'BUYER'|'OTHER';
export type ShopBrowserFrame={frame:string;host:string;tabs?:number;stage?:ShopeeStage;login?:ShopLoginControls;
  verification?:ShopVerification;browserVersion?:string};
