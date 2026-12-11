import { useRef,useState,type ChangeEvent,type FormEvent,type ReactNode } from 'react';
import { createMarketplaceDraft,editMarketplaceDraft,productInformation,type Competitor,type DraftVariant,type ProductInformation } from '../contracts/commerce.js';
import { assessCatalogSeo,catalogSeo } from '../domain/catalog-seo.js';
import { api,ApiError } from './api.js';

export type CatalogListing={platform:string;shop:string;product:string};
export type DraftShop={platform:string;shop:string};
export type CatalogDraft={
  id:string;version:number;title:string;description:string;seller_sku:string|null;price_vnd:number;quantity:number;
  images:string[];details:ProductInformation;targets:DraftShop[]|null;source:CatalogListing|null;competitors:Competitor[];
};
export const platformName:Record<string,string>={TIKTOK_SHOP:'TikTok Shop',SHOPEE:'Shopee'};
const sections=[['thong-tin','Thông tin cơ bản'],['phan-loai','Phân loại & số lượng'],['van-chuyen','Đóng gói & vận chuyển'],
  ['cai-dat','Cài đặt bổ sung'],['danh-gia-seo','Đánh giá & SEO']] as const;

function Panel({id,title,children}:{id:string;title:string;children:ReactNode}) {
  return <section id={id} className="panel catalog-panel"><h2>{title}</h2>{children}</section>;
}

async function encodeImage(file:File) {
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)
    throw new Error('Chọn ảnh JPG, PNG hoặc WebP có dung lượng tối đa 10 MB.');
  const source=URL.createObjectURL(file);
  try {
    const image=new Image();
    image.src=source;
    await image.decode();
    const canvas=document.createElement('canvas');
    for(const size of [960,720,540]) {
      const scale=Math.min(1,size/Math.max(image.naturalWidth,image.naturalHeight));
      canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
      canvas.getContext('2d')!.drawImage(image,0,0,canvas.width,canvas.height);
      const result=canvas.toDataURL('image/webp',0.78);
      if(result.startsWith('data:image/webp;base64,')&&result.length<=180_000) return result;
    }
    throw new Error('Không thể nén ảnh. Hãy chọn ảnh nhỏ hơn hoặc nhập liên kết HTTPS.');
  } finally { URL.revokeObjectURL(source); }
}

function AddImage({change,disabled,onBusy}:{change:(value:string)=>void;disabled?:boolean;onBusy:(busy:boolean)=>void}) {
  const [url,setUrl]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  function addLink() {
    try {
      const link=new URL(url.trim());
      if(link.protocol!=='https:'||link.username||link.password||link.href.length>1024) throw new Error();
      change(link.href);setUrl('');setError('');
    } catch {setError('Nhập liên kết ảnh HTTPS hợp lệ.');}
  }
  async function addFile(event:ChangeEvent<HTMLInputElement>) {
    const input=event.currentTarget;
    const file=input.files?.[0];
    if(!file) return;
    setBusy(true);onBusy(true);setError('');
    try {change(await encodeImage(file));}
    catch(reason) {setError((reason as Error).message);}
    finally {input.value='';setBusy(false);onBusy(false);}
  }
  return <div className="catalog-image-control">
    <div className="catalog-image-inputs">
      <label>Liên kết ảnh HTTPS<input inputMode="url" value={url} disabled={disabled||busy} onChange={e=>setUrl(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addLink();}}}/></label>
      <button type="button" onClick={addLink} disabled={disabled||busy||!url.trim()}>Thêm liên kết</button>
      <label>Tải ảnh lên<input type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled||busy} onChange={addFile}/></label>
    </div>
    {busy&&<small role="status">Đang xử lý ảnh…</small>}
    {error&&<p className="error" role="alert">{error}</p>}
  </div>;
}

export function CatalogEditor({draft,source,title,description,shops,onSaved,onArchive,compareLink,publishLink}:{
  draft?:CatalogDraft;source?:CatalogListing;title?:string;description?:string;shops:DraftShop[];
  onSaved:(id:string,title:string,version:number)=>void;onArchive?:(version:number)=>void;compareLink?:ReactNode;publishLink?:ReactNode;
}) {
  const [version,setVersion]=useState(draft?.version),[id]=useState(()=>draft?.id??crypto.randomUUID());
  const [name,setName]=useState(draft?.title??title??''),[summary,setSummary]=useState(draft?.description??description??'');
  const [images,setImages]=useState<string[]>(draft?.images??[]);
  const [details,setDetails]=useState(()=>productInformation.parse(draft?.details??{}));
  const [busy,setBusy]=useState(false),[uploads,setUploads]=useState(0),[message,setMessage]=useState(''),[error,setError]=useState('');
  const [preview,setPreview]=useState(false);
  const mutation=useRef(false);
  const total=details.variants.reduce((sum,variant)=>sum+variant.quantity,0);
  const keyword=details.searchPhrase??'',facts=details.sellingPoints??'';
  const seo=assessCatalogSeo({title:name,description:summary,keyword,category:details.category,brand:details.brand,images:images.length});
  const suggestion=catalogSeo(name,summary,keyword,facts);
  const update=<Key extends keyof ProductInformation>(key:Key,value:ProductInformation[Key])=>setDetails(old=>({...old,[key]:value}));
  const updateVariant=(id:string,change:Partial<DraftVariant>)=>setDetails(old=>({...old,variants:old.variants.map(variant=>
    variant.id===id?{...variant,...change}:variant)}));
  const uploadStatus=(pending:boolean)=>setUploads(count=>count+(pending?1:-1));
  const targets=draft?.targets??shops;
  const field=(key:'origin'|'organization'|'organizationAddress'|'brand'|'category',label:string,maxLength:number)=>
    <label>{label}<input value={details[key]??''} maxLength={maxLength} onChange={e=>update(key,e.target.value)}/></label>;
  const numeric=(key:'weightGrams'|'lengthCm'|'widthCm'|'heightCm'|'maxPerOrder'|'handlingDays',label:string,max:number)=>
    <label>{label}<input type="number" min="1" max={max} value={details[key]??''}
      onChange={e=>update(key,e.target.value===''?undefined:e.target.valueAsNumber)}/></label>;

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(mutation.current||uploads) return;
    const form=new FormData(event.currentTarget);
    const content={id,title:name,description:summary,sellerSku:String(form.get('sellerSku')??'').trim()||undefined,
      priceVnd:Number(form.get('priceVnd')),quantity:details.variants.length?total:Number(form.get('quantity')),images,details};
    const result=version?editMarketplaceDraft.safeParse({...content,version}):createMarketplaceDraft.safeParse({...content,source,
      targets:targets.filter((_shop,index)=>form.has('target'+index))});
    setError('');setMessage('');
    if(!result.success) {
      setError(result.error.issues.map(issue=>issue.code==='custom'?issue.message:issue.path.join(' · ')+': '+issue.message).join(' '));
      return;
    }
    mutation.current=true;setBusy(true);
    try {
      const saved=await api<{id:string;version?:number}>(version?'/marketplace/product-drafts/edit':'/marketplace/product-drafts',result.data);
      const nextVersion=saved.version??1;
      setVersion(nextVersion);setMessage('Đã lưu bản nháp sản phẩm.');onSaved(saved.id,result.data.title,nextVersion);
    } catch(reason) {
      setError(reason instanceof ApiError&&reason.status===409?reason.message+' Sao chép nội dung đang sửa trước khi tải lại.':(reason as Error).message);
    } finally {mutation.current=false;setBusy(false);}
  }

  return <form className="catalog-layout" onSubmit={submit}>
    <nav className="panel catalog-nav" aria-label="Các mục chi tiết sản phẩm">
      {sections.map(([id,label])=><button type="button" key={id} onClick={()=>document.getElementById(id)?.scrollIntoView({behavior:'smooth'})}>{label}</button>)}
      {compareLink}{publishLink}
    </nav>
    <div className="catalog-main">
      <Panel id="thong-tin" title="Thông tin cơ bản">
        <div className="form-grid">
          <label className="wide">Tiêu đề sản phẩm<input value={name} required maxLength={120} onChange={e=>setName(e.target.value)}/><small>{name.length}/120 ký tự</small></label>
          {field('category','Hạng mục',160)}{field('brand','Thương hiệu',100)}{field('origin','Quốc gia xuất xứ',100)}
          {field('organization','Tên tổ chức chịu trách nhiệm',180)}{field('organizationAddress','Địa chỉ tổ chức chịu trách nhiệm',400)}
          <label className="wide">Mô tả sản phẩm<textarea value={summary} onChange={e=>setSummary(e.target.value)} rows={6} maxLength={5000} required/></label>
        </div>
        <h3>Hình ảnh sản phẩm <small>{images.length}/9</small></h3>
        <div className="catalog-gallery">{images.map((image,index)=><figure key={index}>
          <img src={image} alt={index===0?'Ảnh bìa':`Ảnh sản phẩm ${index+1}`} referrerPolicy="no-referrer"/>
          <figcaption>{index===0?'Ảnh bìa':<button type="button" onClick={()=>setImages(old=>[image,...old.filter((_item,i)=>i!==index)])}>Đặt làm ảnh bìa</button>}
            <button type="button" aria-label={'Bỏ ảnh sản phẩm '+(index+1)} onClick={()=>setImages(old=>old.filter((_item,i)=>i!==index))}>Bỏ ảnh</button></figcaption>
        </figure>)}</div>
        <AddImage disabled={images.length>=9} onBusy={uploadStatus} change={image=>setImages(old=>old.length<9?[...old,image]:old)}/>
      </Panel>
      <Panel id="phan-loai" title="Phân loại & số lượng">
        <p>Số lượng dự kiến trong DotoApp.</p>
        <div className="form-grid">
          <label>SKU sản phẩm<input name="sellerSku" defaultValue={draft?.seller_sku??''} maxLength={80}/></label>
          <label>Giá niêm yết dự kiến (₫)<input name="priceVnd" type="number" min="1" max="1000000000" defaultValue={draft?.price_vnd} required/></label>
          <label>{details.variants.length?'Tổng số lượng phân loại':'Số lượng dự kiến'}<input name="quantity" key={String(Boolean(details.variants.length))}
            type="number" min="0" max="1000000" {...(details.variants.length?{value:total,readOnly:true}:{defaultValue:draft?.quantity??0,required:true})}/></label>
        </div>
        {details.variants.map((variant,index)=><fieldset className="catalog-variant" key={variant.id}>
          <legend>Phân loại {index+1}</legend>
          <div className="form-grid">
            <label>Tên phân loại<input required maxLength={120} placeholder="Ví dụ: Đen / M" value={variant.name} onChange={e=>updateVariant(variant.id,{name:e.target.value})}/></label>
            <label>SKU phân loại<input maxLength={80} value={variant.sku??''} onChange={e=>updateVariant(variant.id,{sku:e.target.value||undefined})}/></label>
            <label>Số lượng phân loại<input required type="number" min="0" max="1000000" value={variant.quantity}
              onChange={e=>updateVariant(variant.id,{quantity:Number(e.target.value)})}/></label>
            <label>Giá phân loại (₫)<input type="number" min="1" max="1000000000" value={variant.priceVnd??''}
              onChange={e=>updateVariant(variant.id,{priceVnd:e.target.value===''?undefined:e.target.valueAsNumber})}/></label>
          </div>
          <h3>Ảnh phân loại</h3>
          {variant.image&&<div className="row-actions catalog-variant-photo"><img src={variant.image} alt={variant.name||'Ảnh phân loại'} referrerPolicy="no-referrer"/>
            <button type="button" onClick={()=>updateVariant(variant.id,{image:undefined})}>Bỏ ảnh</button></div>}
          <AddImage onBusy={uploadStatus} change={image=>updateVariant(variant.id,{image})}/>
          <button type="button" onClick={()=>update('variants',details.variants.filter(item=>item.id!==variant.id))}>Bỏ phân loại</button>
        </fieldset>)}
        <button type="button" disabled={details.variants.length>=100} onClick={()=>update('variants',
          [...details.variants,{id:crypto.randomUUID(),name:'',quantity:0}])}>+ Thêm phân loại</button>
      </Panel>
      <Panel id="van-chuyen" title="Đóng gói & vận chuyển">
        <div className="form-grid">{numeric('weightGrams','Trọng lượng kiện hàng (g)',100000)}{numeric('lengthCm','Chiều dài (cm)',5000)}
          {numeric('widthCm','Chiều rộng (cm)',5000)}{numeric('heightCm','Chiều cao (cm)',5000)}</div>
      </Panel>
      <Panel id="cai-dat" title="Cài đặt bổ sung">
        <div className="form-grid">
          <label>Tình trạng sản phẩm<select value={details.condition??''} onChange={e=>update('condition',e.target.value==='NEW'||e.target.value==='USED'?e.target.value:undefined)}>
            <option value="">Chưa chọn</option><option value="NEW">Mới</option><option value="USED">Đã qua sử dụng</option></select></label>
          {numeric('maxPerOrder','Số lượng tối đa mỗi đơn',1000000)}{numeric('handlingDays','Thời gian chuẩn bị (ngày)',60)}
          <label className="wide">Ghi chú nội bộ<textarea rows={2} maxLength={1000} value={details.notes??''} onChange={e=>update('notes',e.target.value)}/></label>
          {targets.length>0&&<fieldset className="wide"><legend>Shop đích</legend>{targets.map((shop,index)=><label key={shop.platform+'/'+shop.shop}>
            <input type="checkbox" name={'target'+index} defaultChecked={Boolean(draft)} disabled={Boolean(draft)}/> {platformName[shop.platform]} · {shop.shop}</label>)}</fieldset>}
        </div>
      </Panel>
      <Panel id="danh-gia-seo" title="Đánh giá & SEO">
        <h3>Đánh giá của khách hàng</h3>
        <div className="form-grid">
          <label>Điểm trung bình (0–5)<input type="number" min="0" max="5" step="0.01" value={details.customerRating??''}
            onChange={e=>update('customerRating',e.target.value===''?undefined:e.target.valueAsNumber)}/></label>
          <label>Số lượt đánh giá sản phẩm<input type="number" min="0" max="1000000" value={details.customerReviews??''}
            onChange={e=>update('customerReviews',e.target.value===''?undefined:e.target.valueAsNumber)}/></label>
          <label className="wide">Liên kết nguồn đánh giá công khai<input type="url" maxLength={1024} value={details.customerReviewUrl??''}
            onChange={e=>update('customerReviewUrl',e.target.value||undefined)}/></label>
        </div>
        <h3>Đánh giá nội dung SEO</h3>
        <div className="catalog-score"><strong>{seo.score}/100</strong><meter min={0} max={100} value={seo.score} aria-label="Điểm chất lượng nội dung"/><small>{seo.wordCount} từ trong mô tả</small></div>
        <p>Điểm nội dung tính theo tiêu đề, từ khóa, mô tả, hạng mục và ảnh.</p>
        {seo.suggestions.length>0?<ul className="catalog-suggestions">{seo.suggestions.map(advice=><li key={advice}>{advice}</li>)}</ul>:<p>Đã đạt các tiêu chí nội dung của DotoApp.</p>}
        <div className="form-grid">
          <label>Cụm từ người mua tìm<input value={keyword} maxLength={100} onChange={e=>update('searchPhrase',e.target.value)}/></label>
          <label className="wide">Đặc điểm đã xác minh, mỗi dòng một ý<textarea value={facts} rows={3} maxLength={1600} onChange={e=>update('sellingPoints',e.target.value)}/></label>
        </div>
        <button type="button" onClick={()=>setPreview(value=>!value)}>{preview?'Ẩn gợi ý':'Xem gợi ý SEO'}</button>
        {preview&&<div className="catalog-proposal">
          <strong>{suggestion.title}</strong><p className="preserve-lines">{suggestion.description}</p>
          <button type="button" disabled={suggestion.tooLong||(!suggestion.title&&!suggestion.description)}
            onClick={()=>{setName(suggestion.title);setSummary(suggestion.description);}}>Áp dụng vào bản nháp</button>
          {suggestion.tooLong&&<p className="error">Mô tả gợi ý vượt 5.000 ký tự. Hãy rút gọn các đặc điểm.</p>}
        </div>}
      </Panel>
      <footer className="panel catalog-footer">
        <div>{message&&<span role="status">{message}</span>}{error&&<p className="error" role="alert">{error}</p>}</div>
        <div className="row-actions">{onArchive&&version&&<button disabled={busy} type="button" onClick={()=>onArchive(version)}>Xóa bản nháp</button>}
          <button type="submit" className="primary" disabled={busy||uploads>0}>{busy?'Đang lưu…':'Lưu bản nháp'}</button></div>
      </footer>
    </div>
  </form>;
}
