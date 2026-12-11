import type { AfterSale,ObservedOrderState } from '../contracts/commerce.js';

export type ObservationModule='PRODUCTS'|'ORDERS';
export type Observation={remoteId:string;name?:string;status?:string;orderState?:ObservedOrderState;available?:string;price?:string;afterSales?:AfterSale[]};
type Field='id'|'name'|'status'|'available'|'price';
const labels:Record<ObservationModule,Partial<Record<Field,string[]>>>={
  PRODUCTS:{id:['mã sản phẩm','id sản phẩm','product id','thông tin sản phẩm','product information','sản phẩm','product'],
    name:['tên sản phẩm','product name'],status:['trạng thái sản phẩm','product status','trạng thái','status'],
    available:['hàng có sẵn','tồn kho','kho hàng','available stock','stock'],price:['giá bán lẻ','giá','retail price','price']},
  ORDERS:{id:['id đơn hàng','mã đơn hàng','order id','thông tin đơn hàng','order information','đơn hàng','order'],
    name:[],status:['trạng thái đơn hàng','order status','trạng thái','status']},
};
const labelText=(value:string)=>value.normalize('NFC').trim().toLowerCase();
export const emptyListing=/^(không có dữ liệu|không tìm thấy (?:sản phẩm|đơn hàng)|chưa có (?:sản phẩm|đơn hàng) nào|no data|no (?:products|orders) found|no (?:products|orders))$/i;

export function observationColumns(module:ObservationModule,headers:string[]) {
  return Object.fromEntries(Object.entries(labels[module]).map(([field,names])=>{
    const indices=headers.flatMap((header,index)=>names.includes(labelText(header))?[index]:[]);
    return [field,indices.length===1?indices[0]:undefined];
  })) as Partial<Record<Field,number>>;
}

export function observationOrderState(text:string):ObservedOrderState {
  const value=labelText(text);
  if (/^(?:đã hoàn tiền|hoàn tiền thành công|refunded)(?:$|\s)/.test(value)) return 'REFUNDED';
  if (/^(?:đã hoàn hàng|đã trả hàng|đã trả lại|đã nhận hàng hoàn|returned)(?:$|\s)/.test(value)) return 'RETURNED';
  if (/^(?:đã hủy|đã huỷ|đã bị hủy|canceled|cancelled)(?:$|\s)/.test(value)) return 'CANCELLED';
  if (/^(?:đã giao|đã hoàn tất|đã hoàn thành|hoàn thành|delivered|completed)(?:$|\s)/.test(value)) return 'DELIVERED';
  if (/^(?:đang vận chuyển|đã vận chuyển|đang giao|đang trung chuyển|đã gửi|đã bàn giao|in transit|shipped)(?:$|\s)/.test(value)) return 'IN_TRANSIT';
  if (/^(?:(?:đang )?chờ vận chuyển|đang chờ gửi hàng|chờ gửi|cần gửi|cần vận chuyển|chờ xác nhận|(?:đang )?chờ lấy hàng|chờ bàn giao|to ship|awaiting shipment|awaiting collection|ready to ship)(?:$|\s)/.test(value)) return 'PENDING_SHIPMENT';
  if (/^(?:chờ xử lý|đang xử lý|chờ thanh toán|pending|unpaid|on hold)(?:$|\s)/.test(value)) return 'PENDING';
  return 'UNKNOWN';
}

export function parseAfterSale(typeLabel:string,statusLabel:string):AfterSale {
  const typeText=labelText(typeLabel),statusText=labelText(statusLabel);
  const type=/^(?:trả hàng và hoàn tiền|return and refund)$/.test(typeText)?'RETURN_REFUND':
    /^(?:chỉ hoàn tiền|hoàn tiền|refund only)$/.test(typeText)?'REFUND_ONLY':'UNKNOWN';
  if (/^(?:đã hoàn tiền|hoàn tiền thành công|đã được hoàn tiền|yêu cầu hoàn tiền đã hoàn tất|refunded|refund successful)$/.test(statusText))
    return {type,state:'REFUNDED'};
  if (/^(?:đã nhận được hàng trả lại|đã nhận hàng hoàn|đã trả hàng|returned|return received)$/.test(statusText))
    return {type,state:'RETURNED'};
  if (/^(?:đã đóng yêu cầu|đã từ chối|người mua đã rút yêu cầu|đã hủy yêu cầu|request closed|rejected|withdrawn)$/.test(statusText))
    return {type,state:'REQUEST_CLOSED'};
  if (/^(?:đang chờ hoàn tiền|đang xử lý hoàn tiền|đang chờ trả hàng|đang chờ bạn xử lý|đang chờ xử lý|pending|awaiting refund|awaiting return)$/.test(statusText))
    return {type,state:type==='RETURN_REFUND'?'RETURN_REQUESTED':type==='REFUND_ONLY'?'REFUND_REQUESTED':'UNKNOWN'};
  return {type,state:'UNKNOWN'};
}

function saleLabel(value:string|undefined) {
  const text=value?.trim().split('\n')[0]?.replace(/\s+/g,' ');
  return text&&/^[0-9., +₫đVNĐ−–-]{1,70}$/iu.test(text)&&/\d/.test(text)?text:undefined;
}

export function parseObservations(module:ObservationModule,rows:string[][],minimumIdLength=8):Observation[] {
  const key=module==='PRODUCTS'?'id sản phẩm|mã sản phẩm|product id':'id đơn hàng|mã đơn hàng|order id';
  const labelledId=new RegExp('(?:^|\\n)\\s*(?:'+key+'|id)\\s*[:：#]\\s*(\\d{8,30})(?=\\s*(?:\\n|$))','gi');
  const byId=new Map<string,Observation>();
  if (rows.length>150) throw new Error('Trang vượt phạm vi đọc thử nghiệm.');
  for (const [rawId,rawName,rawStatus,rawAvailable,rawPrice] of rows) {
    const value=rawId?.trim()??'';
    const ids=[...new Set([...value.matchAll(labelledId)].map(match=>match[1]!))];
    const first=module==='ORDERS'?value.split('\n')[0]?.trim().replace(/^#\s*/,'')??'':value;
    const remoteId=first.length>=minimumIdLength&&first.length<=30&&/^\d+$/.test(first)?first:ids.length===1?ids[0]:undefined;
    if (!remoteId) throw new Error('Thiếu mã bản ghi TikTok Shop.');
    const embeddedTitle=ids.length===1&&value.includes('\n')&&!/^(?:id|mã sản phẩm|product id)\s*[:：#]/i.test(value)?value.split('\n')[0]:undefined;
    const name=module==='PRODUCTS'?(rawName||embeddedTitle)?.normalize('NFC').trim():undefined;
    const status=rawStatus?.trim().split('\n')[0]?.normalize('NFC').replace(/\s+/g,' ').trim();
    if ((name&&name.length>250)||(status&&!/^[\p{L}\p{M}\d _()/-]{1,65}$/u.test(status)))
      throw new Error('Trường quan sát TikTok Shop không hợp lệ.');
    const available=module==='PRODUCTS'?saleLabel(rawAvailable):undefined,price=module==='PRODUCTS'?saleLabel(rawPrice):undefined;
    const record:Observation={remoteId,...(name?{name}:{}),...(status?{status}:{}),...(available?{available}:{}),...(price?{price}:{}),
      ...(module==='ORDERS'?{orderState:observationOrderState(status??'')}: {})};
    const previous=byId.get(remoteId);
    if (previous&&JSON.stringify(previous)!==JSON.stringify(record)) throw new Error('TikTok Shop hiển thị mã trùng khác nội dung.');
    byId.set(remoteId,record);
  }
  return [...byId.values()];
}
