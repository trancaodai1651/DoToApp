import { createHash } from 'node:crypto';
import { z } from 'zod';
import { orderTime } from './order-fulfillment-export.js';
import type { CarrierEvent } from '../contracts/marketplace-order.js';

export function jtTrackingEnabled(shop:string) {
  return process.env.JT_TRACKING_MODE==='VERIFIED'&&process.env.JT_TRACKING_SHOP===shop&&
    Boolean(process.env.JT_TRACKING_ACCOUNT&&process.env.JT_TRACKING_KEY&&
      process.env.JT_TRACKING_CUSTOMER_CODE&&process.env.JT_TRACKING_PASSWORD);
}

const scans=z.object({
  scanTime:z.string(),
  timeZone:z.string().nullish(),
  scanTypeCode:z.union([z.string(),z.number()]),
  scanNetworkCity:z.string().nullish(),
  scanNetworkProvince:z.string().nullish(),
});
const response=z.object({
  code:z.union([z.literal('1'),z.literal(1)]),
  data:z.array(z.object({billCode:z.string(),details:z.array(scans).max(500)})).max(30),
});
const names:Record<string,string>={
  '10':'Đã lấy hàng','106':'Đã lấy hàng','109':'Đã gửi đi','110':'Đã đến kho','112':'Đang giao hàng',
  '113':'Đã giao hàng','116':'Đã xác nhận hoàn hàng','117':'Đã hoàn hàng','118':'Có sự cố vận chuyển','120':'Có sự cố vận chuyển',
};

export async function fetchJtTracking(trackingCode:string):Promise<CarrierEvent[]> {
  const bizContent=JSON.stringify({
    customerCode:process.env.JT_TRACKING_CUSTOMER_CODE,
    password:process.env.JT_TRACKING_PASSWORD,
    billCode:trackingCode,
  });
  const digest=createHash('md5').update(bizContent+process.env.JT_TRACKING_KEY!).digest('base64');
  const result=await fetch('https://ylopenapi.jtexpress.my/webopenplatformapi/api/logistics/trace',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
    headers:{apiAccount:process.env.JT_TRACKING_ACCOUNT!,digest,timestamp:String(Date.now())},
    body:new URLSearchParams({bizContent}),
  });
  if(!result.ok) throw new Error('J&T Express đã từ chối truy vấn.');
  const parsed=response.parse(await result.json());
  const details=parsed.data.find(item=>item.billCode===trackingCode)?.details;
  if(!details?.length) throw new Error('J&T Express chưa trả về hành trình cho mã vận đơn này.');
  const events=new Map<string,CarrierEvent>();
  for(const scan of details) {
    const timezone=scan.timeZone?.trim().match(/^(?:(?:GMT|UTC))?([+-]\d{2}:\d{2})$/)?.[1];
    const at=orderTime(scan.scanTime.trim().replace(/(\d{2}:\d{2}(?::\d{2})?)$/, '$1'+(timezone??'+07:00')));
    if(!at) throw new Error('J&T Express chưa trả thời điểm quét đầy đủ.');
    const code=String(scan.scanTypeCode);
    if(!/^\d{1,8}$/.test(code)) throw new Error('J&T Express trả mã mốc không hợp lệ.');
    const area=[scan.scanNetworkCity,scan.scanNetworkProvince].flatMap(part=>{
      const name=part?.trim();
      return name&&/^[\p{L}\p{M}\d .'-]{1,80}$/u.test(name)?[name]:[];
    });
    const location=[...new Set(area)].join(', ');
    events.set(JSON.stringify([at,code,location]),{at,title:names[code]??'Đã quét kiện hàng (mã '+code+')',...(location?{location}:{})});
  }
  return [...events.values()].sort((a,b)=>b.at.localeCompare(a.at));
}
