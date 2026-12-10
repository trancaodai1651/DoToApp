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
const httpsLink=z.url({protocol:/^https$/}).refine(value=>{
  const url=new URL(value);
  return value.length<=1024&&!url.username&&!url.password;
},'Dùng liên kết HTTPS không chứa thông tin đăng nhập.');
const uploadedImage=z.string().max(180_000).regex(/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/);
const image=z.union([httpsLink,uploadedImage]);
const draftQuantity=z.number().int().min(0).max(1_000_000);
const price=z.number().int().min(1).max(1_000_000_000);
const dimension=z.number().int().positive().max(5_000);
const draftVariant=z.object({
  id:z.uuid(), name:z.string().trim().min(1).max(120), sku:sku.optional(), quantity:draftQuantity,
  priceVnd:price.optional(), image:image.optional(),
}).strict();
const normalized=(value:string)=>value.normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g,' ').trim();
export const productInformation=z.object({
  origin:z.string().trim().max(100).optional(), organization:z.string().trim().max(180).optional(),
  organizationAddress:z.string().trim().max(400).optional(), brand:z.string().trim().max(100).optional(),
  category:z.string().trim().max(160).optional(), weightGrams:z.number().int().positive().max(100_000).optional(),
  lengthCm:dimension.optional(), widthCm:dimension.optional(), heightCm:dimension.optional(),
  condition:z.enum(['NEW','USED']).optional(), maxPerOrder:z.number().int().positive().max(1_000_000).optional(),
  handlingDays:z.number().int().min(1).max(60).optional(), notes:z.string().trim().max(1000).optional(),
  searchPhrase:z.string().trim().max(100).optional(), sellingPoints:z.string().trim().max(1600).optional(),
  customerRating:z.number().min(0).max(5).optional(), customerReviews:draftQuantity.optional(),
  customerReviewUrl:httpsLink.optional(),
  variants:z.array(draftVariant).max(100).default([]).refine(variants=>{
    const distinct=(values:string[])=>new Set(values.map(normalized)).size===values.length;
    return distinct(variants.map(variant=>variant.id))&&distinct(variants.map(variant=>variant.name))&&
      distinct(variants.flatMap(variant=>variant.sku?[variant.sku]:[]));
  },'Tên phân loại và SKU đã nhập phải khác nhau.'),
}).strict();
export type ProductInformation=z.infer<typeof productInformation>;
export type DraftVariant=z.infer<typeof draftVariant>;
const draftFields={
  title:z.string().trim().min(1).max(120),description:z.string().trim().min(1).max(5000),
  sellerSku:sku.optional(),priceVnd:price,quantity:draftQuantity,images:z.array(image).max(9),
  details:productInformation.optional(),
};
function checkDraft(input:{quantity:number;images:string[];details?:ProductInformation},ctx:z.RefinementCtx) {
  const variants=input.details?.variants??[];
  if(variants.length&&variants.reduce((total,variant)=>total+variant.quantity,0)!==input.quantity)
    ctx.addIssue({code:'custom',path:['quantity'],message:'Tổng số lượng phải khớp các phân loại.'});
  if([...input.images,...variants.map(variant=>variant.image??'')].reduce((total,url)=>total+url.length,0)>1_300_000)
    ctx.addIssue({code:'custom',path:['images'],message:'Tổng dung lượng ảnh vượt giới hạn. Dùng ảnh nhỏ hơn hoặc thêm bằng liên kết.'});
}
const targetList=z.array(z.object({platform,shop:id}).strict()).max(25).refine(targets=>
  new Set(targets.map(target=>JSON.stringify([target.platform,target.shop]))).size===targets.length,'Mỗi cửa hàng chỉ được chọn một lần.');
export const createMarketplaceDraft=z.object({id:z.uuid(),...draftFields,targets:targetList,source:marketplaceListing.optional()}).strict().superRefine(checkDraft);
export const editMarketplaceDraft=z.object({id:z.uuid(),version:z.number().int().positive(),...draftFields}).strict().superRefine(checkDraft);
export const archiveMarketplaceDraft=z.object({id:z.uuid(),version:z.number().int().positive()}).strict();
export const competitorFields=z.object({
  id:z.uuid(), platform, shopName:z.string().trim().min(1).max(120), title:z.string().trim().min(1).max(200),
  category:z.string().trim().min(1).max(160), sameProduct:z.boolean(), url:httpsLink, observedDate:z.iso.date(),
  priceVnd:price.optional(), shippingVnd:z.number().int().min(0).max(1_000_000_000).optional(),
  rating:z.number().min(0).max(5).optional(), sales:draftQuantity.optional(), reviews:draftQuantity.optional(),
}).strict();
export type Competitor=z.infer<typeof competitorFields>;
export const saveCompetitor=competitorFields.extend({draftId:z.uuid()}).strict();
export const removeCompetitor=z.object({draftId:z.uuid(),id:z.uuid()}).strict();
export const observedOrderStates=['PENDING_SHIPMENT','IN_TRANSIT','DELIVERED','CANCELLED','RETURNED','REFUNDED','PENDING',
  'RETURN_REQUESTED','REFUND_REQUESTED','REQUEST_CLOSED','UNKNOWN'] as const;
export type ObservedOrderState=(typeof observedOrderStates)[number];

export type AfterSale={
  type:'RETURN_REFUND'|'REFUND_ONLY'|'UNKNOWN';
  state:'RETURNED'|'REFUNDED'|'RETURN_REQUESTED'|'REFUND_REQUESTED'|'REQUEST_CLOSED'|'UNKNOWN';
};
