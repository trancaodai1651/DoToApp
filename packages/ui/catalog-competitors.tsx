import { useRef,useState,type FormEvent,type ReactNode } from 'react';
import { saveCompetitor,type Competitor } from '../contracts/commerce.js';
import { api } from './api.js';
import { platformName,type CatalogDraft } from './catalog-editor.js';

const vnd=new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND'});
const number=new Intl.NumberFormat('vi-VN');
const currency=(value?:number)=>value===undefined?'—':vnd.format(value);
const count=(value?:number)=>value===undefined?'—':number.format(value);
const normalized=(text:string)=>text.normalize('NFC').trim().toLocaleLowerCase('vi').replace(/\s+/g,' ');
const localDate=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());

function CompetitorForm({draft,entry,onSaved,onClose}:{draft:CatalogDraft;entry?:Competitor;onSaved:(entry:Competitor)=>void;onClose:()=>void}) {
  const [id]=useState(()=>entry?.id??crypto.randomUUID());
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const saving=useRef(false);
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(saving.current) return;
    const form=new FormData(event.currentTarget);
    const numeric=(name:string)=>form.get(name)===''?undefined:Number(form.get(name));
    const result=saveCompetitor.safeParse({draftId:draft.id,id,platform:form.get('platform'),shopName:form.get('shopName'),
      title:form.get('title'),category:form.get('category'),sameProduct:form.has('sameProduct'),url:form.get('url'),
      observedDate:form.get('observedDate'),priceVnd:numeric('priceVnd'),shippingVnd:numeric('shippingVnd'),
      rating:numeric('rating'),sales:numeric('sales'),reviews:numeric('reviews')});
    if(!result.success) {setError('Kiểm tra liên kết HTTPS, ngày quan sát và các số liệu đã nhập.');return;}
    setError('');setBusy(true);saving.current=true;
    try {onSaved(await api<Competitor>('/marketplace/competitor',result.data));}
    catch(reason) {setError((reason as Error).message);}
    finally {setBusy(false);saving.current=false;}
  }
  return <form className="panel catalog-panel" onSubmit={submit}>
    <h2>{entry?'Sửa đối thủ':'Thêm sản phẩm đối thủ'}</h2>
    <div className="form-grid">
      <label>Sàn<select name="platform" defaultValue={entry?.platform}>{Object.entries(platformName).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
      <label>Tên gian hàng<input name="shopName" defaultValue={entry?.shopName} required maxLength={120}/></label>
      <label className="wide">Tên sản phẩm đối thủ<input name="title" defaultValue={entry?.title} required maxLength={200}/></label>
      <label>Hạng mục đối thủ<input name="category" defaultValue={entry?.category??draft.details.category} required maxLength={160}/></label>
      <label>Ngày quan sát<input type="date" name="observedDate" defaultValue={entry?.observedDate??localDate()} max={localDate()} required/></label>
      <label className="wide">Liên kết sản phẩm công khai<input type="url" name="url" defaultValue={entry?.url} required maxLength={1024}/></label>
      <label>Giá niêm yết (₫)<input type="number" name="priceVnd" min="1" max="1000000000" defaultValue={entry?.priceVnd}/></label>
      <label>Phí vận chuyển (₫)<input type="number" name="shippingVnd" min="0" max="1000000000" defaultValue={entry?.shippingVnd}/></label>
      <label>Số lượt bán<input type="number" name="sales" min="0" max="1000000" defaultValue={entry?.sales}/></label>
      <label>Điểm đánh giá (0–5)<input type="number" name="rating" min="0" max="5" step="0.01" defaultValue={entry?.rating}/></label>
      <label>Số lượt đánh giá<input type="number" name="reviews" min="0" max="1000000" defaultValue={entry?.reviews}/></label>
      <label className="catalog-check"><input type="checkbox" name="sameProduct" defaultChecked={entry?.sameProduct}/> Đã đối chiếu là cùng sản phẩm</label>
    </div>
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="row-actions"><button type="button" onClick={onClose} disabled={busy}>Đóng</button><button className="primary" disabled={busy}>Lưu đối thủ</button></div>
  </form>;
}

export function CatalogCompetitors({title,draft,back,saveLink}:{title:string;draft?:CatalogDraft;back:ReactNode;saveLink?:ReactNode}) {
  const [items,setItems]=useState(draft?.competitors??[]);
  const [filter,setFilter]=useState('all'),[sort,setSort]=useState('date');
  const [editor,setEditor]=useState<Competitor|'new'|null>(null),[removing,setRemoving]=useState(''),[error,setError]=useState(''),[status,setStatus]=useState('');
  const category=normalized(draft?.details.category??'');
  const matchesCategory=(entry:Competitor)=>Boolean(category)&&normalized(entry.category)===category;
  const visible=items.filter(entry=>filter==='all'||(filter==='same'?entry.sameProduct:matchesCategory(entry))).sort((a,b)=>{
    if(sort==='price') return (a.priceVnd??Infinity)-(b.priceVnd??Infinity)||b.observedDate.localeCompare(a.observedDate);
    if(sort==='rating') return (b.rating??-1)-(a.rating??-1);
    return b.observedDate.localeCompare(a.observedDate);
  });
  const search=(host:string,term:string)=>'https://www.google.com/search?'+new URLSearchParams({q:'site:'+host+' '+term});
  async function remove(entry:Competitor) {
    if(!draft||removing) return;
    setRemoving(entry.id);setError('');setStatus('');
    try {
      await api('/marketplace/competitor/remove',{draftId:draft.id,id:entry.id});
      setItems(old=>old.filter(row=>row.id!==entry.id));setStatus('Đã bỏ sản phẩm đối thủ.');
    } catch(reason) {setError((reason as Error).message);}
    finally {setRemoving('');}
  }

  return <>
    <div className="catalog-breadcrumb">{back}<span aria-hidden="true">/</span> So sánh đối thủ</div>
    <div className="page-title"><div><h1>So sánh đối thủ</h1><p>{title}{draft?.details.category?' · '+draft.details.category:''}</p></div>
      {draft&&<button className="primary" onClick={()=>setEditor('new')} disabled={Boolean(editor)||items.length>=100}>+ Thêm đối thủ</button>}</div>
    <section className="panel catalog-panel">
      <h2>Tìm sản phẩm công khai</h2>
      <div className="row-actions catalog-actions">
        <a className="button-link" target="_blank" rel="noreferrer" href={search('tiktok.com',title)}>Tìm theo tên trên TikTok</a>
        <a className="button-link" target="_blank" rel="noreferrer" href={search('shopee.vn',title)}>Tìm theo tên trên Shopee</a>
        {draft?.details.category&&<><a className="button-link" target="_blank" rel="noreferrer" href={search('tiktok.com',draft.details.category)}>Tìm cùng hạng mục trên TikTok</a>
          <a className="button-link" target="_blank" rel="noreferrer" href={search('shopee.vn',draft.details.category)}>Tìm cùng hạng mục trên Shopee</a></>}
      </div>
      {draft?<p>Ghi giá, lượt bán và đánh giá theo nguồn công khai tại ngày quan sát. Đối chiếu đúng phân loại và quy cách trước khi dùng chênh lệch giá.</p>:
        <p>Lưu bản nháp sản phẩm để thêm đối thủ vào bảng so sánh. {saveLink}</p>}
    </section>
    {editor&&draft&&<CompetitorForm key={editor==='new'?'new':editor.id} draft={draft} entry={editor==='new'?undefined:editor} onClose={()=>setEditor(null)}
      onSaved={entry=>{setItems(old=>[entry,...old.filter(row=>row.id!==entry.id)]);setEditor(null);setStatus('Đã lưu sản phẩm đối thủ.');}}/>}
    {draft&&<section className="panel">
      <header className="panel-head"><h2>Đối chiếu sản phẩm</h2><span>{visible.length} đối thủ</span></header>
      <div className="filters catalog-actions">
        <label>Phạm vi <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tất cả</option><option value="same">Cùng sản phẩm</option>
          <option value="category" disabled={!category}>Cùng hạng mục</option></select></label>
        <label>Sắp xếp <select value={sort} onChange={e=>setSort(e.target.value)}><option value="date">Quan sát mới nhất</option>
          <option value="price">Giá thấp trước</option><option value="rating">Đánh giá cao trước</option></select></label>
      </div>
      {status&&<p className="notice inset" role="status">{status}</p>}{error&&<p className="error inset" role="alert">{error}</p>}
      <div className="table-scroll"><table><thead><tr>{['Sản phẩm / gian hàng','Hạng mục','Giá niêm yết','Chênh lệch','Vận chuyển','Lượt bán','Đánh giá','Ngày quan sát','Thao tác'].map(label=><th key={label}>{label}</th>)}</tr></thead>
        <tbody><tr className="catalog-own-row"><td><strong>{draft.title}</strong><br/>Bản nháp của bạn</td><td>{draft.details.category||'—'}</td><td>{currency(draft.price_vnd)}</td>
          <td>—</td><td>—</td><td>—</td><td>{draft.details.customerRating===undefined?'—':count(draft.details.customerRating)+'/5'}<br/>
            {draft.details.customerReviews!==undefined&&<small>{count(draft.details.customerReviews)} lượt </small>}
            {draft.details.customerReviewUrl&&<a href={draft.details.customerReviewUrl} target="_blank" rel="noreferrer">Nguồn</a>}</td><td>—</td><td>—</td></tr>
          {visible.map(entry=>{const delta=entry.priceVnd===undefined?undefined:entry.priceVnd-draft.price_vnd;return <tr key={entry.id}>
            <td><a href={entry.url} target="_blank" rel="noreferrer">{entry.title}</a><br/><small>{platformName[entry.platform]} · {entry.shopName}{entry.sameProduct?' · Cùng sản phẩm':''}</small></td>
            <td>{entry.category}</td><td>{currency(entry.priceVnd)}</td><td>{delta!==undefined&&delta>0?'+':''}{currency(delta)}</td>
            <td>{currency(entry.shippingVnd)}</td><td>{count(entry.sales)}</td><td>{entry.rating===undefined?'—':count(entry.rating)+'/5'}<br/>{entry.reviews!==undefined&&<small>{count(entry.reviews)} lượt</small>}</td>
            <td>{entry.observedDate.split('-').reverse().join('/')}</td><td><div className="row-actions"><button disabled={Boolean(editor)||Boolean(removing)} onClick={()=>setEditor(entry)}>Sửa</button>
              <button disabled={Boolean(editor)||Boolean(removing)} onClick={()=>void remove(entry)}>Bỏ</button></div></td>
          </tr>;})}
          {!visible.length&&<tr><td colSpan={9} className="empty">Chưa có đối thủ trong phạm vi này.</td></tr>}
        </tbody></table></div>
    </section>}
  </>;
}
