import { useEffect,useState,type ReactNode } from 'react';
import { updateFields,type ProductUpdate,type UpdateField,type UpdatePlan,type UpdateState } from '../contracts/tiktok-product-update.js';
import { api } from './api.js';

const endpoint='/marketplace/tiktok-product-update';
const labels:Record<UpdateField,string>={title:'Tiêu đề',description:'Mô tả',images:'Ảnh sản phẩm',variantImages:'Ảnh phân loại',quantity:'Số lượng từng phân loại'};
const states:Record<UpdateState,string>={PREVIEW:'Đã tạo bản xem trước',READY:'Chờ gửi',SUBMITTING:'Đang gửi',VERIFY_READY:'Chờ đọc lại',
  VERIFYING:'Đang đọc lại',PENDING_REVIEW:'TikTok đang duyệt nội dung',VERIFIED:'Đã kiểm tra khớp trên TikTok Shop',
  NEEDS_RECONCILIATION:'Cần đối chiếu',REJECTED:'Yêu cầu dừng',EXPIRED:'Hết hạn',CLOSED:'Đã ghi nhận đối soát'};
const fieldStates={MATCH:'Khớp trên sàn',MATCH_EARLIER:'Đã khớp, số lượng hiện đã đổi',IN_REVIEW:'Khớp trong bản đang duyệt',DIFFERENT:'Chưa khớp'};
const inProgress=['READY','SUBMITTING','VERIFY_READY','VERIFYING'];

function Images({values}:{values:string[]}) {
  return values.length?<div className="catalog-gallery tiktok-preview-images">{values.map((src,index)=>
    <img key={index} src={src} alt={'Ảnh '+(index+1)} referrerPolicy="no-referrer"/>)}</div>:<span>—</span>;
}

function Preview({plan}:{plan:UpdatePlan}) {
  const changes:{name:string;before:ReactNode;after:ReactNode}[]=[];
  if(plan.title) changes.push({name:labels.title,...plan.title});
  if(plan.description) changes.push({name:labels.description,...plan.description});
  if(plan.images) changes.push({name:labels.images,before:<Images values={plan.images.before}/>,after:<Images values={plan.images.after}/>});
  for(const row of plan.variantImages??[]) changes.push({name:'Ảnh · '+row.name,
    before:<Images values={row.before?[row.before]:[]}/>,after:<Images values={[row.after]}/>});
  for(const row of plan.quantity??[]) changes.push({name:`${row.sellerSku||'SKU'} · ${row.id} · Kho ${row.warehouse}`,before:row.before,after:row.after});
  return <div className="table-scroll"><table><thead><tr><th>Mục sẽ gửi</th><th>Đang có trên TikTok Shop</th><th>Bản nháp sẽ gửi</th></tr></thead>
    <tbody>{changes.map((row,index)=><tr key={index}><th scope="row">{row.name}</th><td className="preserve-lines">{row.before}</td>
      <td className="preserve-lines">{row.after}</td></tr>)}</tbody></table></div>;
}

export function TikTokUpdate({draftId,version,interactive}:{draftId:string;version:number;interactive:boolean}) {
  const [state,setState]=useState<{available:boolean;update:ProductUpdate|null}>(),[selected,select]=useState<UpdateField[]>([]);
  const [evidence,setEvidence]=useState(''),[closeEvidence,setCloseEvidence]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[approved,approve]=useState(false);
  const update=state?.update;
  const processing=Boolean(update&&inProgress.includes(update.state));
  useEffect(()=>{
    const controller=new AbortController();
    const refresh=()=>api<{available:boolean;update:ProductUpdate|null}>(endpoint+'?'+new URLSearchParams({draftId}),undefined,controller.signal)
      .then(reply=>{if(!controller.signal.aborted) setState(reply);})
      .catch(reason=>{if(!controller.signal.aborted)setError(reason.message);});
    if(!busy) void refresh();
    const timer=processing&&!busy?window.setInterval(()=>void refresh(),2500):undefined;
    return ()=>{controller.abort();window.clearInterval(timer);};
  },[draftId,processing,busy,version]);

  async function send(action:string,body:object) {
    setBusy(true);setError('');
    try {
      const result=await api<ProductUpdate>(endpoint+'/'+action,body);
      setState(old=>({available:Boolean(old?.available),update:result}));
      approve(false);
    } catch(reason) {setError((reason as Error).message);}
    finally {setBusy(false);}
  }
  const canPreview=interactive&&state?.available&&(!update||(!processing&&!['PENDING_REVIEW','NEEDS_RECONCILIATION'].includes(update.state)));
  const canConfirm=update?.state==='PREVIEW'&&update.draftVersion===version&&approved&&state?.available;
  const stale=processing&&update&&Date.now()-Date.parse(update.updatedAt)>5*60_000;

  return <section className="panel catalog-panel" id="tiktok-publish" aria-labelledby="tiktok-publish-title">
    <h2 id="tiktok-publish-title">Cập nhật TikTok Shop</h2>
    {!interactive&&<p>Dùng DoToApp Desktop để xem trước thay đổi mới, gửi và đọc lại kết quả trên TikTok Shop.</p>}
    {!state&&!error&&<p role="status">Đang kiểm tra quyền của shop…</p>}
    {state&&!state.available&&<p className="notice">Chưa cấp quyền ghi cho DotoApp trong TikTok Shop Partner Center. <a target="_blank" rel="noreferrer"
      href="https://partner.tiktokshop.com/">Mở Partner Center</a></p>}
    {canPreview&&<form onSubmit={event=>{event.preventDefault();void send('preview',{draftId,version,fields:selected,
      stockEvidence:evidence.trim()||undefined});}}>
      <p>Chọn các mục từ bản nháp đã lưu để đối chiếu với dữ liệu hiện tại trên TikTok Shop.</p>
      <div className="tiktok-update-fields">{updateFields.map(field=><label key={field} className="catalog-check">
        <input type="checkbox" checked={selected.includes(field)} onChange={e=>{const checked=e.target.checked;
          select(old=>checked?[...old,field]:old.filter(value=>value!==field));}}/>{labels[field]}</label>)}</div>
      {selected.includes('quantity')&&<label>Bằng chứng kiểm tra hàng và đơn khi tăng tồn
        <textarea rows={2} maxLength={500} value={evidence} onChange={e=>setEvidence(e.target.value)}/></label>}
      <button type="submit" disabled={busy||!selected.length}>Xem trước thay đổi</button>
    </form>}
    {error&&<p className="error" role="alert">{error}</p>}
    {update&&<div className="tiktok-update-result">
      <p role="status"><strong>{states[update.state]}</strong> · Shop {update.shop} · Sản phẩm {update.product}</p>
      {update.state==='PREVIEW'&&<>
        <Preview plan={update.plan}/>
        <p>Bản xem trước có hiệu lực 10 phút. TikTok có thể duyệt nội dung sau khi nhận.</p>
        {update.draftVersion!==version&&<p className="error">Bản nháp đã thay đổi. Tạo bản xem trước mới.</p>}
        {interactive&&<><label className="catalog-check"><input type="checkbox" checked={approved} onChange={e=>approve(e.target.checked)}/>
          Tôi đã kiểm tra đúng sản phẩm và các thay đổi trong bảng</label>
        <button type="button" className="primary" disabled={busy||!canConfirm} onClick={()=>void send('confirm',{id:update.id})}>Xác nhận gửi lên TikTok Shop</button></>}
      </>}
      {update.result&&<><p>{update.result.message}</p>{update.result.fields&&<ul>{Object.entries(update.result.fields).map(([field,value])=>
        <li key={field}>{labels[field as UpdateField]} · {fieldStates[value]}</li>)}</ul>}
        {update.result.checkedAt&&<small>Kiểm tra lúc {new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'})
          .format(new Date(update.result.checkedAt))}</small>}</>}
      {interactive&&(['PENDING_REVIEW','NEEDS_RECONCILIATION'].includes(update.state)||stale)&&state?.available&&<div className="row-actions">
        <button type="button" disabled={busy} onClick={()=>void send('recheck',{id:update.id})}>Đọc lại từ TikTok Shop</button></div>}
      {interactive&&update.state==='NEEDS_RECONCILIATION'&&<details><summary>Đóng sau khi đối chiếu trên Seller Center</summary>
        <label>Bằng chứng đối chiếu<textarea value={closeEvidence} maxLength={500} rows={2} onChange={e=>setCloseEvidence(e.target.value)}/></label>
        <button type="button" disabled={busy||closeEvidence.trim().length<5} onClick={()=>void send('close',{id:update.id,evidence:closeEvidence})}>Ghi nhận đối soát</button>
      </details>}
    </div>}
  </section>;
}
