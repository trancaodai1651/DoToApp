import { z } from 'zod';

export const updateFields=['title','description','images','variantImages','quantity'] as const;
export type UpdateField=(typeof updateFields)[number];
export const tiktokProductPreview=z.object({draftId:z.uuid(),version:z.number().int().positive(),
  fields:z.array(z.enum(updateFields)).min(1).max(updateFields.length),
  stockEvidence:z.string().trim().min(5).max(500).optional(),
}).strict();
export const tiktokProductAction=z.object({id:z.uuid()}).strict();
export const tiktokProductClose=tiktokProductAction.extend({evidence:z.string().trim().min(5).max(500)});

export type UpdateState='PREVIEW'|'READY'|'SUBMITTING'|'VERIFY_READY'|'VERIFYING'|'PENDING_REVIEW'|'VERIFIED'|
  'NEEDS_RECONCILIATION'|'REJECTED'|'EXPIRED'|'CLOSED';
export type StockChange={id:string;sellerSku:string;warehouse:string;before:number;after:number;sku:string;version:number};
export type ImageChange={before:string[];after:string[]};
export type UpdatePlan={
  title?:{before:string;after:string};description?:{before:string;after:string};images?:ImageChange;
  variantImages?:{attributeId:string;valueId:string;name:string;before:string;after:string}[];
  quantity?:StockChange[];stockEvidence?:string;
};
export type ProductUpdate={id:string;draftVersion:number;shop:string;product:string;state:UpdateState;plan:UpdatePlan;
  result?:{message:string;checkedAt?:string;fields?:Partial<Record<UpdateField,'MATCH'|'MATCH_EARLIER'|'IN_REVIEW'|'DIFFERENT'>>;requestIds?:string[]};
  createdAt:string;updatedAt:string;
};
