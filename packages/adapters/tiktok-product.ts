import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { z } from 'zod';

const requiredScopes=['seller.authorization.info','seller.product.basic','seller.product.write'];
const grantSchema=z.object({actor:z.string().min(1),shop:z.string().min(1),appKey:z.string().min(1),appSecret:z.string().min(1),
  accessToken:z.string().min(1),expiresAt:z.iso.datetime({offset:true}),scopes:z.array(z.string()),
}).strict();
export type TikTokGrant=z.infer<typeof grantSchema>;

export function productGrant():TikTokGrant|undefined {
  const file=process.env.TIKTOK_PRODUCT_WRITE_GRANT_FILE;
  if(process.env.TIKTOK_PRODUCT_WRITE_MODE!=='partner'||!file) return undefined;
  try {
    const grant=grantSchema.parse(JSON.parse(readFileSync(file,'utf8')));
    if(Date.parse(grant.expiresAt)>Date.now()&&requiredScopes.every(scope=>grant.scopes.includes(scope))) return grant;
  } catch { return undefined; }
}

const remoteId=z.string().regex(/^\d{1,30}$/);
const image=z.object({uri:z.string().min(1),urls:z.array(z.url({protocol:/^https$/})).default([])});
const salesAttribute=z.object({id:z.string().min(1),value_id:z.string().min(1),name:z.string().optional(),value_name:z.string().optional(),
  sku_img:image.optional(),supplementary_sku_images:z.array(image).optional()});
const remoteProduct=z.object({id:remoteId,title:z.string(),description:z.string(),status:z.string(),
  audit:z.object({status:z.string()}).optional(),has_draft:z.boolean().optional(),main_images:z.array(image).default([]),
  skus:z.array(z.object({id:remoteId,seller_sku:z.string().default(''),sales_attributes:z.array(salesAttribute).default([]),
    inventory:z.array(z.object({warehouse_id:remoteId,quantity:z.number().int().nonnegative(),backorder_quantity:z.number().int().nonnegative().optional()})).default([]),
  }).loose()).min(1).max(100),
});
export type RemoteProduct=z.infer<typeof remoteProduct>;
export type TikTokImage=z.infer<typeof image>;
const reply=z.object({code:z.number(),request_id:z.string().max(100).optional(),data:z.unknown()});
const authorized=z.object({shops:z.array(z.object({code:z.string().optional(),cipher:z.string().min(1),region:z.string()}))});

export class TikTokProductError extends Error {
  constructor(message:string,readonly requestId?:string) {super(message);}
}

export function signTikTok(secret:string,path:string,params:URLSearchParams,body='') {
  const query=[...params.keys()].filter(key=>key!=='sign'&&key!=='access_token').sort()
    .map(key=>key+params.get(key)).join('');
  return createHmac('sha256',secret).update(secret+path+query+body+secret).digest('hex');
}

export function localTikTokImage(value:string) {
  const prefix='data:image/webp;base64,';
  if(!value.startsWith(prefix)) return;
  const bytes=Buffer.from(value.slice(prefix.length),'base64');
  return bytes.length>=16&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'?bytes:undefined;
}

export class TikTokProducts {
  constructor(private readonly grant:TikTokGrant,private readonly fetcher:typeof fetch=fetch) {}

  private async request(path:string,params:Record<string,string>,method='GET',payload?:object) {
    const form=payload instanceof FormData;
    const json=payload&&!form?JSON.stringify(payload):'';
    const url=new URL(path,'https://open-api.tiktokglobalshop.com');
    url.search=new URLSearchParams({...params,app_key:this.grant.appKey,timestamp:String(Math.floor(Date.now()/1000))}).toString();
    url.searchParams.set('sign',signTikTok(this.grant.appSecret,path,url.searchParams,json));
    let response:Response;
    try {
      response=await this.fetcher(url,{method,redirect:'error',signal:AbortSignal.timeout(10_000),
        headers:{'x-tts-access-token':this.grant.accessToken,...(!form?{'content-type':'application/json'}:{})},
        body:form?payload:json||undefined});
    } catch {throw new TikTokProductError('Không nhận được phản hồi từ TikTok Shop.');}
    const result=reply.safeParse(await response.json().catch(()=>null));
    const requestId=result.success?result.data.request_id:undefined;
    if(!response.ok||!result.success||result.data.code!==0) {
      const code=result.success?' (mã '+result.data.code+')':'';
      throw new TikTokProductError('TikTok Shop báo lỗi'+code+'.',requestId);
    }
    return {data:result.data.data,requestId};
  }

  async shop() {
    const result=authorized.safeParse((await this.request('/authorization/202309/shops',{})).data);
    const shops=result.success?result.data.shops.filter(shop=>shop.code===this.grant.shop&&shop.region==='VN'):[];
    if(shops.length!==1) throw new TikTokProductError('TikTok chưa xác nhận quyền của ứng dụng cho đúng shop Việt Nam.');
    return shops[0]!.cipher;
  }

  async read(cipher:string,product:string,version?:'review'|'draft') {
    const id=remoteId.parse(product);
    const params:Record<string,string>={shop_cipher:cipher,locale:'vi-VN'};
    if(version==='review') params.return_under_review_version='true';
    if(version==='draft') params.return_draft_version='true';
    const result=remoteProduct.safeParse((await this.request('/product/202309/products/'+id,params)).data);
    if(!result.success||result.data.id!==product||new Set(result.data.skus.map(sku=>sku.id)).size!==result.data.skus.length)
      throw new TikTokProductError('TikTok trả về chi tiết sản phẩm hoặc mã phân loại không xác định.');
    return result.data;
  }

  async upload(value:string,useCase:'MAIN_IMAGE'|'ATTRIBUTE_IMAGE') {
    const bytes=localTikTokImage(value);
    if(!bytes) throw new TikTokProductError('Chọn tệp ảnh đã tải lên DotoApp.');
    const form=new FormData();
    form.set('data',new Blob([new Uint8Array(bytes)],{type:'image/webp'}),'product.webp');
    form.set('use_case',useCase);
    const result=await this.request('/product/202309/images/upload',{},'POST',form);
    const uploaded=z.object({uri:z.string().min(1)}).safeParse(result.data);
    if(!uploaded.success) throw new TikTokProductError('TikTok không trả mã ảnh đã tải.',result.requestId);
    return uploaded.data.uri;
  }

  async edit(cipher:string,id:string,content:object) {
    return (await this.request('/product/202509/products/'+remoteId.parse(id)+'/partial_edit',{shop_cipher:cipher},'POST',content)).requestId;
  }

  async inventory(cipher:string,id:string,skus:{id:string;inventory:{warehouse_id:string;quantity:number}[]}[]) {
    return (await this.request('/product/202309/products/'+remoteId.parse(id)+'/inventory/update',{shop_cipher:cipher},'POST',{skus})).requestId;
  }
}
