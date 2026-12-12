import { useEffect,useState,type FormEvent } from 'react';
import { api } from './api.js';
import type { capabilities } from '../adapters/capabilities.js';

type Totals={lines:number;orders:number;units:number;skuCount:number;mixedStates:number;byState:Record<string,number>;
  withOrderTime?:number;withTracking?:number;deliveryMilestones?:number};
type Batch={id:string;platform:string;shop:string;totals:Totals;observed_at:string;duplicate?:boolean};
type Payload={platform:string;shop:string;csv:string};
const clock=new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'});
const commerceLabels={
  browserLogin:'Đăng nhập trình duyệt',identity:'Danh tính và quyền của shop',products:'Sản phẩm và tồn hiển thị',
  orders:'Đơn hàng',campaigns:'Flash Sale và voucher',advertising:'Quảng cáo',
  financeAndOperations:'Tài chính, affiliate, chăm sóc khách hàng và logistics',
} as const;

export function ShopPilot({onSaved,interactive=true}:{onSaved?:()=>void;interactive?:boolean}={}) {
  const [history,setHistory]=useState<Batch[]>([]),[payload,setPayload]=useState<Payload>(),[totals,setTotals]=useState<Totals>(),[busy,setBusy]=useState(false);
  const [error,setError]=useState(''),[notice,setNotice]=useState('');
  const [support,setSupport]=useState<typeof capabilities.commerceRead>();
  const [supportError,setSupportError]=useState('');
  const reload=()=>void api<Batch[]>('/pilots').then(setHistory).catch((failure:Error)=>setError(failure.message));
  useEffect(reload,[]);
  useEffect(()=>{
    const controller=new AbortController();
    void api<Pick<typeof capabilities,'commerceRead'>>('/capabilities',undefined,controller.signal)
      .then(result=>setSupport(result.commerceRead))
      .catch((failure:Error)=>{if(!controller.signal.aborted)setSupportError(failure.message);});
    return ()=>controller.abort();
  },[]);
  async function preview(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy(true);setError('');setNotice('');setPayload(undefined);setTotals(undefined);
    const form=new FormData(event.currentTarget);
    try {
      const file=form.get('file');
      if (!(file instanceof File)||!file.name||file.size>1_500_000) throw new Error('Hãy chọn CSV dưới 1,5 MB.');
      const next={platform:String(form.get('platform')),shop:String(form.get('shop')),csv:await file.text()};
      const result=await api<{totals:Totals}>('/pilots/preview',next);
      setPayload(next);setTotals(result.totals);
    } catch(failure) {setError((failure as Error).message);}
    finally {setBusy(false);}
  }
  async function save() {
    if (!payload) return;
    setBusy(true);setError('');
    try {
      const result=await api<Batch>('/pilots',payload);
      setNotice(result.duplicate?'Bản xuất này đã được lưu.':'Đã lưu bản xuất vào vùng đối soát.');
      setPayload(undefined);setTotals(undefined);reload();onSaved?.();
    } catch(failure) {setError((failure as Error).message);}
    finally {setBusy(false);}
  }
  return <section className="panel inset">
    <h2>Đối soát tệp xuất từ sàn</h2><p>Lưu mã đơn, SKU, số lượng, trạng thái và thông tin vận chuyển có trong tệp.</p>
    <details>
      <summary>Khả năng đọc dữ liệu theo sàn</summary>
      {supportError&&<p className="error" role="alert">{supportError}</p>}
      {support&&<div className="table-scroll"><table>
        <thead><tr><th>Nhóm dữ liệu</th><th>TikTok Shop</th><th>Shopee</th></tr></thead>
        <tbody>{(Object.keys(commerceLabels) as (keyof typeof commerceLabels)[]).map(key=><tr key={key}>
          <th scope="row">{commerceLabels[key]}</th>
          {(['TIKTOK_SHOP','SHOPEE'] as const).map(platform=><td key={platform}>
            {support[platform][key]==='manual-export'?'Nhập CSV để đối soát':
              support[platform][key]==='interactive-pilot'?'Đăng nhập thử nghiệm trong tab Shop':'Chưa triển khai'}
          </td>)}
        </tr>)}</tbody>
      </table></div>}
    </details>
    {!interactive&&<p>Dùng DoToApp Desktop để nhập và đối soát tệp mới.</p>}
    {interactive&&<form onSubmit={preview}><fieldset disabled={busy} className="form-grid">
      <label>Nền tảng<select name="platform"><option value="TIKTOK_SHOP">TikTok Shop</option><option value="SHOPEE">Shopee</option></select></label>
      <label>Mã cửa hàng trên sàn<input name="shop" required maxLength={80}/></label>
      <label>Tệp CSV đã xuất<input name="file" type="file" accept=".csv,text/csv" required/></label>
    </fieldset><button disabled={busy}>Xem trước</button></form>}
    {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
    {totals&&<div className="ops-pilot-summary">
      <p><strong>{totals.orders}</strong> đơn · {totals.lines} dòng · {totals.skuCount} SKU · {totals.units} sản phẩm</p>
      {totals.withOrderTime!==undefined&&<p>{totals.withOrderTime} đơn có giờ đặt · {totals.withTracking} đơn có mã vận đơn · {totals.deliveryMilestones} mốc vận chuyển</p>}
      <p>{Object.entries(totals.byState).map(([status,count])=>status+' '+count).join(' · ')}</p>
      {totals.mixedStates>0&&<p className="error">{totals.mixedStates} đơn có nhiều trạng thái cần đối soát.</p>}
      <button className="primary" disabled={busy||totals.mixedStates>0} onClick={()=>void save()}>Lưu ảnh chụp đối soát</button></div>}
    <div className="table-scroll"><table><thead><tr><th>Sàn</th><th>Shop</th><th>Đơn</th><th>Dòng</th><th>Lưu lúc</th></tr></thead><tbody>
      {history.map(batch=><tr key={batch.id}><td>{batch.platform==='SHOPEE'?'Shopee':'TikTok Shop'}</td><td>{batch.shop}</td>
        <td>{batch.totals.orders}</td><td>{batch.totals.lines}</td><td>{clock.format(new Date(batch.observed_at))}</td></tr>)}
      {!history.length&&<tr><td className="empty" colSpan={5}>Chưa có bản xuất đã lưu</td></tr>}
    </tbody></table></div>
  </section>;
}
