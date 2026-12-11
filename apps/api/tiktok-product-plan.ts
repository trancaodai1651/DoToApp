import { createHash } from 'node:crypto';
import { localTikTokImage,type RemoteProduct,type TikTokImage,type TikTokProducts } from '../../packages/adapters/tiktok-product.js';
import type { ProductInformation } from '../../packages/contracts/commerce.js';
import type { StockChange,UpdateField,UpdatePlan } from '../../packages/contracts/tiktok-product-update.js';
import { RuleError } from './fault.js';

type Variant=RemoteProduct['skus'][number];
const basicSkuFields=new Set(['id','seller_sku','sales_attributes','inventory','price','status']);
export type RequestedStock=Omit<StockChange,'sku'|'version'>;
export type TikTokDraft={id:string;version:number;title:string;description:string;images:string[];details:ProductInformation;
  seller_sku:string|null;quantity:number;source:{platform:string;shop:string;product:string}|null};
export type Expected={title?:string;description?:string;images?:string[];
  variantImages?:{attributeId:string;valueId:string;uri:string}[];quantity?:RequestedStock[]};

const visibleImage=(image:TikTokImage|undefined)=>image?.urls[0]??'';
const escape=(value:string)=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const html=(value:string)=>value.replace(/\r\n/g,'\n').split('\n').map(line=>'<p>'+escape(line)+'</p>').join('');
// Normalize known HTML emitted by the listing API, preserving unknown markup as a difference.
function comparableDescription(value:string) {
  return value.normalize('NFC').replace(/\r\n/g,'\n').replace(/<\/?(?:html|body|div)>/gi,'')
    .replace(/<\/(?:p)>\s*<p>/gi,'\n').replace(/<\/?p>/gi,'').replace(/<br\s*\/?\s*>/gi,'\n')
    .replace(/&(?:nbsp|#160);/g,' ').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"')
    .replace(/&#(?:60|x3c);/gi,'&lt;').replace(/&#(?:62|x3e);/gi,'&gt;').replace(/&#(?:38|x26);/gi,'&amp;').trim();
}

export function fingerprint(data:RemoteProduct,plan:UpdatePlan) {
  const skus=plan.variantImages||plan.quantity?data.skus.map(sku=>({id:sku.id,seller:sku.seller_sku,
    attributes:plan.variantImages?sku.sales_attributes.map(a=>[a.id,a.value_id,a.sku_img?.uri,a.supplementary_sku_images?.map(extra=>extra.uri)]):undefined,
    otherFields:plan.variantImages?Object.entries(sku).filter(([key])=>!basicSkuFields.has(key)).sort(([a],[b])=>a.localeCompare(b)):undefined,
    inventory:plan.quantity?.some(row=>row.id===sku.id)?sku.inventory:undefined,
  })).sort((a,b)=>a.id.localeCompare(b.id)):undefined;
  return createHash('sha256').update(JSON.stringify({status:data.status,audit:data.audit?.status,draft:data.has_draft,
    title:plan.title?data.title:undefined,description:plan.description?data.description:undefined,
    images:plan.images?data.main_images.map(image=>image.uri):undefined,skus})).digest('hex');
}

function draftSku(remote:RemoteProduct,code?:string|null) {
  const matches=remote.skus.filter(sku=>code&&sku.seller_sku===code);
  if(matches.length!==1) throw new RuleError('SKU người bán phải khớp duy nhất với phân loại TikTok Shop.');
  return matches[0]!;
}

function checkImage(value:string,existing:readonly TikTokImage[]) {
  if(!localTikTokImage(value)&&!existing.some(image=>image.urls.includes(value)))
    throw new RuleError('Tải tệp ảnh vào DotoApp hoặc dùng đúng liên kết ảnh hiện có trên sản phẩm TikTok.');
}

function assertBasicSkuImageEdit(remote:RemoteProduct) {
  const hasValue=(value:unknown)=>value!==null&&value!==undefined&&value!==false&&value!==''&&
    (!Array.isArray(value)||value.length>0)&&(typeof value!=='object'||Object.keys(value).length>0);
  if(remote.skus.some(sku=>Object.entries(sku).some(([key,value])=>!basicSkuFields.has(key)&&hasValue(value))))
    throw new RuleError('Phân loại TikTok có trường bổ sung. Dùng Seller Center để sửa ảnh phân loại này.');
}

export function previewPlan(draft:TikTokDraft,remote:RemoteProduct,fields:UpdateField[]) {
  if(!['ACTIVATE','SELLER_DEACTIVATED'].includes(remote.status)||remote.audit?.status==='AUDITING'||remote.has_draft)
    throw new RuleError('Sản phẩm TikTok phải đang bán hoặc do bạn tắt, và không có bản nháp hay nội dung đang duyệt.');
  const plan:UpdatePlan={};
  const quantities:RequestedStock[]=[];
  if(fields.includes('title')&&draft.title!==remote.title) {
    if(draft.title.length<25) throw new RuleError('Tiêu đề gửi lên TikTok Shop Việt Nam cần ít nhất 25 ký tự.');
    plan.title={before:remote.title,after:draft.title};
  }
  if(fields.includes('description')&&comparableDescription(html(draft.description))!==comparableDescription(remote.description)) {
    if(html(draft.description).length>10_000) throw new RuleError('Mô tả sau khi định dạng vượt giới hạn TikTok Shop.');
    plan.description={before:comparableDescription(remote.description),after:draft.description};
  }
  if(fields.includes('images')) {
    if(!draft.images.length) throw new RuleError('Thêm ít nhất một ảnh để thay bộ ảnh sản phẩm.');
    draft.images.forEach(value=>checkImage(value,remote.main_images));
    const oldUris=remote.main_images.map(image=>image.uri);
    if(!equal(oldUris,draft.images.map(item=>remote.main_images.find(image=>image.urls.includes(item))?.uri)))
      plan.images={before:remote.main_images.map(visibleImage).filter(Boolean),after:draft.images};
  }
  if(fields.includes('variantImages')) {
    assertBasicSkuImageEdit(remote);
    const variants=draft.details.variants.filter(variant=>variant.image);
    if(!variants.length) throw new RuleError('Thêm ảnh cho phân loại trước khi chọn gửi ảnh phân loại.');
    const all=remote.skus.flatMap(sku=>sku.sales_attributes);
    const primary=new Set(all.filter(attribute=>attribute.sku_img).map(attribute=>attribute.id));
    const axis=primary.size?primary:new Set(all.map(attribute=>attribute.id));
    if(axis.size!==1) throw new RuleError('TikTok cần xác định một thuộc tính ảnh chính, ví dụ Màu sắc.');
    const attributeId=[...axis][0]!;
    const changes=new Map<string,NonNullable<UpdatePlan['variantImages']>[number]>();
    for(const variant of variants) {
      const attribute=draftSku(remote,variant.sku).sales_attributes.find(value=>value.id===attributeId);
      if(!attribute) throw new RuleError('Thiếu giá trị thuộc tính ảnh trên mã SKU '+variant.sku+'.');
      const after=variant.image!;
      checkImage(after,all.flatMap(item=>item.sku_img?[item.sku_img]:[]));
      const current=changes.get(attribute.value_id);
      if(current&&current.after!==after) throw new RuleError('Các SKU dùng cùng giá trị thuộc tính ảnh phải dùng chung một ảnh.');
      changes.set(attribute.value_id,{attributeId,valueId:attribute.value_id,name:attribute.value_name??attribute.value_id,
        before:visibleImage(attribute.sku_img),after});
    }
    if(remote.skus.some(sku=>!sku.sales_attributes.some(item=>item.id===attributeId&&(item.sku_img||changes.has(item.value_id)))))
      throw new RuleError('Cần có ảnh cho từng giá trị của thuộc tính ảnh chính trên TikTok Shop.');
    const updated=[...changes.values()].filter(change=>change.before!==change.after);
    if(updated.length) plan.variantImages=updated;
  }
  if(fields.includes('quantity')) {
    const variants=draft.details.variants.length?draft.details.variants:[{sku:draft.seller_sku,quantity:draft.quantity}];
    for(const variant of variants) {
      const sku=remote.skus.length===1&&!variant.sku?remote.skus[0]!:draftSku(remote,variant.sku);
      const before=sku.inventory.reduce((sum,warehouse)=>sum+warehouse.quantity,0);
      if(sku.inventory.length&&before===variant.quantity) continue;
      const warehouse=sku.inventory[0];
      if(sku.inventory.length!==1||!warehouse||warehouse.backorder_quantity)
        throw new RuleError('SKU '+(sku.seller_sku||sku.id)+' cần đối soát riêng theo kho TikTok hoặc tồn đặt trước.');
      if(variant.quantity>99_999) throw new RuleError('Số lượng mỗi SKU TikTok Shop vượt 99.999.');
      quantities.push({id:sku.id,sellerSku:sku.seller_sku,warehouse:warehouse.warehouse_id,before,after:variant.quantity});
    }
  }
  return {plan,quantities};
}

function equal(a:unknown,b:unknown) {return JSON.stringify(a)===JSON.stringify(b);}
const attributeAt=(sku:Variant,id:string,value:string)=>sku.sales_attributes.find(attribute=>attribute.id===id&&attribute.value_id===value);

export async function prepareTikTokContent(adapter:TikTokProducts,remote:RemoteProduct,plan:UpdatePlan) {
  const content:{title?:string;description?:string;main_images?:{uri:string}[];skus?:object[]}={};
  const expected:Expected={};
  if(plan.title) content.title=expected.title=plan.title.after;
  if(plan.description) content.description=expected.description=html(plan.description.after);
  const variantSources=remote.skus.flatMap(sku=>sku.sales_attributes.flatMap(attribute=>attribute.sku_img?[attribute.sku_img]:[]));
  const jobs=new Map<string,()=>Promise<string>>();
  const key=(use:string,src:string)=>use+'\n'+src;
  for(const [use,sources,images] of [
    ['MAIN_IMAGE',plan.images?.after??[],remote.main_images],
    ['ATTRIBUTE_IMAGE',plan.variantImages?.map(change=>change.after)??[],variantSources],
  ] as const) for(const src of sources) {
    const existing=images.find(image=>image.urls.includes(src));
    jobs.set(key(use,src),()=>existing?Promise.resolve(existing.uri):adapter.upload(src,use));
  }
  const uris=new Map<string,string>();
  const entries=[...jobs.entries()];
  for(let index=0;index<entries.length;index+=6) {
    const batch=await Promise.all(entries.slice(index,index+6).map(async ([name,load])=>[name,await load()] as const));
    batch.forEach(([name,uri])=>uris.set(name,uri));
  }
  if(plan.images) {
    expected.images=plan.images.after.map(src=>uris.get(key('MAIN_IMAGE',src))!);
    content.main_images=expected.images.map(uri=>({uri}));
  }
  if(plan.variantImages) {
    expected.variantImages=plan.variantImages.map(({attributeId,valueId,after})=>({attributeId,valueId,uri:uris.get(key('ATTRIBUTE_IMAGE',after))!}));
    assertBasicSkuImageEdit(remote);
    content.skus=remote.skus.map(sku=>({id:sku.id,seller_sku:sku.seller_sku,sales_attributes:sku.sales_attributes.map(attribute=>{
      const change=expected.variantImages!.find(item=>item.attributeId===attribute.id&&item.valueId===attribute.value_id);
      const uri=change?.uri??attribute.sku_img?.uri;
      return {id:attribute.id,value_id:attribute.value_id,...(uri?{sku_img:{uri}}:{}),
        ...(attribute.supplementary_sku_images?.length?{supplementary_sku_images:attribute.supplementary_sku_images.map(image=>({uri:image.uri}))}:{})};
    })}));
  }
  if(plan.quantity) expected.quantity=plan.quantity;
  return {content,expected};
}

export function sameStock(data:RemoteProduct,changes:RequestedStock[],field:'before'|'after') {
  return changes.every(change=>{
    const sku=data.skus.find(item=>item.id===change.id&&item.seller_sku===change.sellerSku);
    const warehouse=sku?.inventory[0];
    return sku?.inventory.length===1&&warehouse?.warehouse_id===change.warehouse&&warehouse.quantity===change[field];
  });
}

export function compareTikTok(data:RemoteProduct,expected:Expected) {
  const checks:Partial<Record<UpdateField,boolean>>={};
  if(expected.title!==undefined) checks.title=data.title===expected.title;
  if(expected.description!==undefined) checks.description=comparableDescription(data.description)===comparableDescription(expected.description);
  if(expected.images) checks.images=equal(data.main_images.map(image=>image.uri),expected.images);
  if(expected.variantImages) checks.variantImages=expected.variantImages.every(change=>{
    const attributes=data.skus.flatMap(sku=>attributeAt(sku,change.attributeId,change.valueId)??[]);
    return attributes.length>0&&attributes.every(value=>value.sku_img?.uri===change.uri);
  });
  if(expected.quantity) checks.quantity=sameStock(data,expected.quantity,'after');
  return checks;
}
