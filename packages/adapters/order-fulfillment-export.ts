import type { DeliveryMilestone,OrderShipment } from '../contracts/marketplace-order.js';
import type { ObservedOrderState } from '../contracts/commerce.js';
import { observationOrderState } from './tiktok-observations.js';

const fields={
  placedAt:['created time','order created time','order creation time','order time','order placed time','order date','thời gian tạo','thời gian tạo đơn',
    'thời gian tạo đơn hàng','thời gian đặt hàng','ngày đặt hàng','ngày tạo đơn','ngày tạo đơn hàng'],
  substatus:['order substatus','order sub-status','trạng thái phụ của đơn hàng','trạng thái phụ đơn hàng','trạng thái vận chuyển'],
  trackingCode:['tracking id','tracking number','tracking no.','mã vận đơn','mã theo dõi','mã theo dõi vận chuyển'],
  carrier:['shipping provider name','shipping provider','logistics provider','đơn vị vận chuyển','tên đơn vị vận chuyển','nhà cung cấp dịch vụ vận chuyển'],
  PAID:['paid time','payment time','thời gian thanh toán','ngày thanh toán'],
  READY:['rts time','ready to ship time','thời gian sẵn sàng giao','thời gian sẵn sàng vận chuyển'],
  SHIPPED:['shipped time','actual ship date','carrier handover time','thời gian gửi hàng','thời gian giao cho đơn vị vận chuyển',
    'ngày gửi hàng','thời gian bàn giao cho đơn vị vận chuyển','ngày giao hàng cho đvvc'],
  DELIVERED:['delivered time','delivery completed time','thời gian giao thành công','thời gian giao hàng thành công','ngày giao hàng thành công'],
  CANCELLED:['cancelled time','canceled time','thời gian hủy đơn','thời gian hủy','ngày hủy đơn'],
} as const;
const stages=['PAID','READY','SHIPPED','DELIVERED','CANCELLED'] as const;
type Field=keyof typeof fields;
export type ExportOrderFacts={order:string;placedAt?:string;status:string;state:ObservedOrderState;
  shipments:OrderShipment[];milestones:DeliveryMilestone[]};

export function orderTime(input:string):string|undefined {
  if(!input||/^(?:-|n\/?a|null)$/i.test(input)) return;
  // A date with no time carries no evidence for the actual hour of placement or delivery.
  if(/^\d{4}-\d{1,2}-\d{1,2}$|^\d{1,2}\/\d{1,2}\/\d{4}$/.test(input)) return;
  const monthFirst=input.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?\s*(Z|[+-]\d{2}:\d{2})?$/i);
  const dayFirst=input.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s+(AM|PM))?$/i);
  if(!monthFirst&&!dayFirst) throw new Error('Cột thời gian đơn sàn sai định dạng. Dùng ngày và giờ đầy đủ.');
  const [,first,month,last,rawHour,minute,second='00',suffix]=monthFirst??dayFirst!;
  const year=monthFirst?first!:last!,day=monthFirst?last!:first!;
  const dateCheck=new Date(Date.UTC(+year,+month!-1,+day));
  let hour=Number(rawHour);
  const period=dayFirst?suffix?.toUpperCase():undefined;
  if(period&&(hour<1||hour>12)) throw new Error('Giờ trong bản xuất đơn hàng không hợp lệ.');
  if(period) hour=hour%12+(period==='PM'?12:0);
  if(dateCheck.getUTCFullYear()!==+year||dateCheck.getUTCMonth()!==+month!-1||dateCheck.getUTCDate()!==+day||
    hour>23||Number(minute)>59||Number(second)>59) throw new Error('Ngày hoặc giờ trong bản xuất đơn hàng không hợp lệ.');
  const pad=(value:string|number)=>String(value).padStart(2,'0');
  const value=new Date(`${year}-${pad(month!)}-${pad(day)}T${pad(hour)}:${minute}:${second}${monthFirst&&suffix?suffix.toUpperCase():'+07:00'}`);
  if(!Number.isFinite(value.getTime())) throw new Error('Múi giờ trong bản xuất đơn hàng không hợp lệ.');
  return value.toISOString();
}

export function exportOrderFields(header:string[]) {
  const columns=new Map<Field,number>();
  for(const key of Object.keys(fields) as Field[]) {
    const label=fields[key].find(name=>header.includes(name));
    if(!label) continue;
    if(header.lastIndexOf(label)!==header.indexOf(label)) throw new Error('Bản xuất có cột vận chuyển hoặc thời gian bị trùng.');
    columns.set(key,header.indexOf(label));
  }
  return (rows:string[][],records:{order:string;state:string}[])=>{
    const byOrder=new Map<string,ExportOrderFacts>();
    for(const [index,row] of rows.entries()) {
      const raw=(field:Field)=>String(row[columns.get(field)??-1]??'').normalize('NFC').trim();
      const record=records[index]!;
      const placedAt=orderTime(raw('placedAt'));
      const tracking=raw('trackingCode');
      const trackingCode=/^[A-Za-z0-9][A-Za-z0-9._-]{4,79}$/.test(tracking)?tracking:undefined;
      const provider=raw('carrier');
      const carrier=/^[\p{L}\p{M}\d &+._()/-]{1,100}$/u.test(provider)?provider:undefined;
      const substatus=raw('substatus');
      const detailed=observationOrderState(substatus);
      const status=detailed!=='UNKNOWN'?substatus:record.state;
      const state=detailed!=='UNKNOWN'?detailed:observationOrderState(record.state);
      const milestones=stages.flatMap(kind=>{
        const at=orderTime(raw(kind));
        if(placedAt&&at&&at<placedAt) throw new Error('Mốc theo dõi nằm trước giờ đặt hàng. Kiểm tra múi giờ của bản xuất.');
        return at?[{kind,at,...(trackingCode&&['SHIPPED','DELIVERED'].includes(kind)?{trackingCode}:{})}]:[];
      });
      if(!placedAt&&!trackingCode&&!milestones.length&&detailed==='UNKNOWN') continue;
      let result=byOrder.get(record.order);
      if(!result) {
        result={order:record.order,status,state,shipments:[],milestones:[]};
        byOrder.set(record.order,result);
      } else if(result.status!==status) {
        // A multiple-package export may have different substatuses. Retain the order-level status.
        result.status=record.state;
        result.state=observationOrderState(record.state);
      }
      if(result.placedAt&&placedAt&&result.placedAt!==placedAt) throw new Error('Bản xuất có nhiều giờ đặt khác nhau cho cùng một đơn.');
      if(placedAt) result.placedAt=placedAt;
      if(trackingCode) {
        const existing=result.shipments.find(shipment=>shipment.trackingCode===trackingCode);
        if(!existing) result.shipments.push({trackingCode,...(carrier?{carrier}:{})});
        else if(carrier&&!existing.carrier) existing.carrier=carrier;
      }
      for(const event of milestones) if(!result.milestones.some(item=>item.kind===event.kind&&item.at===event.at&&item.trackingCode===event.trackingCode))
        result.milestones.push(event);
    }
    return [...byOrder.values()].sort((a,b)=>a.order.localeCompare(b.order)).map(order=>({...order,
      shipments:order.shipments.sort((a,b)=>a.trackingCode.localeCompare(b.trackingCode)),
      milestones:order.milestones.sort((a,b)=>a.at.localeCompare(b.at)||a.kind.localeCompare(b.kind)||(a.trackingCode??'').localeCompare(b.trackingCode??'')),
    }));
  };
}
