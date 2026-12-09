import { useState, type FormEvent } from 'react';
import { api } from './api.js';

export type Field = {
  key:string; label:string; type?:'number'|'date'|'textarea'|'json'|'check'|'optionalNumber';
  options?:[string,string][]; value?:string; optional?:boolean; help?:string;
};
export const platformField:Field={key:'platform',label:'Kênh bán',options:[['TIKTOK_SHOP','TikTok Shop'],['SHOPEE','Shopee']]};
export const shopField:Field={key:'shop',label:'Mã cửa hàng'};
export const skuField:Field={key:'sku',label:'SKU chuẩn'};
const field = (key:string,label:string,type?:Field['type'],value?:string):Field=>({key,label,type,value});
const amount = (key:string,label:string)=>field(key,label,'number','0');
export const evidenceField=field('evidence','Bằng chứng đối soát','textarea');
export const proposalForms:Record<string,{endpoint:string;fields:Field[]}>={
  'Chiến dịch':{endpoint:'/proposals/campaign',fields:[
    skuField,platformField,shopField,amount('quantity','Số lượng giữ'),amount('price','Giá bán / đơn vị (₫)'),
    amount('feesPerUnit','Phí / đơn vị (₫)'),field('startsAt','Bắt đầu (giờ Việt Nam)','date'),
    field('endsAt','Kết thúc (giờ Việt Nam)','date'),field('terms','Điều kiện hiện hành của sàn','textarea'),
  ]},
  'Lợi nhuận':{endpoint:'/proposals/profit',fields:[
    {key:'basis',label:'Cơ sở doanh thu',options:[['GROSS','Trước voucher và hoàn'],['NET_AFTER_VOUCHERS_AND_REFUNDS','Đã trừ voucher và hoàn']]},
    {key:'status',label:'Độ chắc chắn',options:[['ESTIMATE','Ước tính'],['RECONCILED','Đã đối soát']]},
    amount('revenue','Doanh thu'),amount('cost','Giá vốn'),amount('platformFees','Phí sàn'),
    amount('paymentFees','Phí thanh toán'),amount('affiliate','Affiliate'),amount('shopVoucher','Voucher shop'),
    amount('fulfillment','Vận chuyển và đóng gói'),amount('refunds','Hoàn tiền'),amount('ads','Quảng cáo'),amount('fixed','Chi phí cố định'),
  ]},
  'Quảng cáo':{endpoint:'/proposals/ads',fields:[
    amount('currentDaily','Ngân sách ngày hiện tại'),amount('proposedDaily','Ngân sách ngày đề xuất'),
    amount('maxDaily','Trần ngày'),amount('maxMonthly','Trần tháng'),amount('spentThisMonth','Đã chi tháng này'),
    field('remainingDays','Số ngày ngân sách còn lại','number','1'),
    amount('maxIncreasePercent','Mức tăng tối đa (%)'),field('margin','Biên thực tế (0–1, bỏ trống nếu thiếu)','optionalNumber'),
    amount('minMargin','Biên tối thiểu (0–1)'),amount('available','Tồn khả dụng'),amount('minAvailable','Tồn tối thiểu'),
    field('observedAt','Thời điểm quan sát (giờ Việt Nam)','date'),amount('observationHours','Số giờ đã quan sát'),
    field('minObservationHours','Số giờ tối thiểu','number','24'),
    field('hasVerifiedFeesAndCosts','Đã đối chiếu giá vốn và phí','check'),
    field('autoBudgetVerifiedDisabled','Đã kiểm tra sàn tắt tự tăng ngân sách','check'),
  ]},
  'SEO':{endpoint:'/proposals/seo',fields:[
    skuField,field('before','Nội dung đang sử dụng','textarea'),
    {...field('verifiedFacts','Dữ kiện đã xác minh (mảng JSON)','json'),help:'Ví dụ ["Màu xanh", "Dung tích 500 ml"]'},
    field('after','Nội dung đề xuất','textarea'),field('baseline','CTR, chuyển đổi, hoàn và lợi nhuận trước thử nghiệm','textarea'),
  ]},
  'Nội dung':{endpoint:'/proposals/content',fields:[
    {key:'channel',label:'Kênh',options:[['YOUTUBE','YouTube'],['TIKTOK','TikTok'],['THREADS','Threads'],
      ['FACEBOOK_PAGE','Facebook Page'],['INSTAGRAM','Instagram']]},
    field('account','Mã tài khoản'),field('brief','Yêu cầu nội dung','textarea'),
    field('copy','Bản nội dung theo kênh','textarea'),field('mediaRights','Quyền sử dụng tư liệu','textarea'),
    {...field('scheduledAt','Giờ dự kiến (giờ Việt Nam)','date'),optional:true},
  ]},
};
export const productFields:Field[]=[
  skuField,field('name','Tên sản phẩm'),field('unit','Đơn vị tính',undefined,'cái'),field('warehouse','Mã kho',undefined,'KHO-1'),
  field('cost','Giá vốn (₫)','optionalNumber'),amount('onHand','Có thể bán thực tế'),amount('safety','Tồn an toàn'),
  {...field('components','Thành phần combo (JSON)','json','[]'),help:'Ví dụ [{"sku":"AO-M","quantity":2}]'},
];
export const mappingFields:Field[]=[
  platformField,shopField,field('product','Mã sản phẩm trên sàn'),field('variant','Mã biến thể trên sàn'),
  skuField,field('warehouse','Mã kho'),field('unit','Đơn vị tính'),
];
export const providerFields:Field[]=[
  field('id','Mã hồ sơ'),{key:'provider',label:'Nhà cung cấp',options:[['CODEX','Codex'],['CLAUDE','Claude'],['ANTIGRAVITY','Antigravity']]},
  field('plan','Gói'),field('method','Cách kết nối được hỗ trợ'),
  field('capabilities','Năng lực (mảng JSON)','json','["content"]'),field('nodes','Máy được phép (mảng JSON)','json','[]'),
  field('quota','Quota (bỏ trống nếu chưa đo)','optionalNumber'),field('concurrency','Tác vụ đồng thời','number','1'),
  field('timeoutSeconds','Timeout (giây)','number','120'),
  {key:'status',label:'Tình trạng',options:[['PAUSED','Tạm dừng'],['AVAILABLE','Sẵn sàng'],['UNAVAILABLE','Chưa có kết nối'],['QUOTA_EXHAUSTED','Hết quota']]},
];

export function vietnamTime(value: string) {
  return new Date(value+'+07:00').toISOString();
}
export function localNow() {
  return new Date(Date.now()+7*3600*1000).toISOString().slice(0,16);
}

export function RecordForm({fields,endpoint,locked={},onSaved,label='Lưu dữ liệu',prepare}:{
  fields:Field[];endpoint:string;locked?:Record<string,unknown>;onSaved:(reply:unknown)=>void;label?:string;
  prepare?:(body:Record<string,unknown>)=>Record<string,unknown>;
}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const data=new FormData(event.currentTarget);
      const body:Record<string,unknown>={...locked};
      for (const item of fields) {
        const value=String(data.get(item.key) ?? '');
        switch (item.type) {
          case 'number': body[item.key]=Number(value); break;
          case 'optionalNumber': body[item.key]=value?Number(value):null; break;
          case 'date': body[item.key]=value?vietnamTime(value):null; break;
          case 'json':
            try { body[item.key]=JSON.parse(value); }
            catch { throw new Error('JSON chưa hợp lệ ở trường '+item.label+'.'); }
            break;
          case 'check': body[item.key]=value==='on'; break;
          default: body[item.key]=value;
        }
      }
      onSaved(await api(endpoint,prepare?prepare(body):body));
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return <form onSubmit={submit}>
    <fieldset disabled={busy} className="form-grid">
      {fields.map(item=><label key={item.key} className={item.type==='check'?'check':item.type==='textarea'||item.type==='json'?'wide':''}>
        {item.type==='check'?<><input name={item.key} type="checkbox"/>{item.label}</>:<>
          <span>{item.label}</span>
          {item.options?<select name={item.key} defaultValue={item.value}>{item.options.map(([code,name])=><option value={code} key={code}>{name}</option>)}</select>:
           item.type==='textarea'||item.type==='json'?<textarea name={item.key} required={!item.optional} defaultValue={item.value} rows={3}/>:
           <input name={item.key} type={item.type==='date'?'datetime-local':item.type==='number'||item.type==='optionalNumber'?'number':'text'}
             step="any" defaultValue={item.value} required={!item.optional && item.type!=='optionalNumber'}/>}
          {item.help&&<small>{item.help}</small>}
        </>}
      </label>)}
    </fieldset>
    {error&&<p role="alert" className="error">{error}</p>}
    <div className="form-end"><button className="primary" disabled={busy}>{busy?'Đang lưu…':label}</button></div>
  </form>;
}
