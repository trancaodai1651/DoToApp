export type ObservationModule='PRODUCTS'|'ORDERS';
export type Observation={remoteId:string;name?:string;status?:string};
const labels:Record<ObservationModule,Record<'id'|'name'|'status',string[]>>={
  PRODUCTS:{id:['mã sản phẩm','id sản phẩm','product id','thông tin sản phẩm','product information','sản phẩm','product'],
    name:['tên sản phẩm','product name'],status:['trạng thái sản phẩm','product status','trạng thái','status']},
  ORDERS:{id:['id đơn hàng','mã đơn hàng','order id','thông tin đơn hàng','order information','đơn hàng','order'],
    name:[],status:['trạng thái đơn hàng','order status','trạng thái','status']},
};
const labelText=(value:string)=>value.normalize('NFC').trim().toLowerCase();
export const emptyListing=/^(không có dữ liệu|không tìm thấy (?:sản phẩm|đơn hàng)|chưa có (?:sản phẩm|đơn hàng) nào|no data|no (?:products|orders) found|no (?:products|orders))$/i;

export function observationColumns(module:ObservationModule,headers:string[]) {
  return Object.fromEntries(Object.entries(labels[module]).map(([field,names])=>{
    const indices=headers.flatMap((header,index)=>names.includes(labelText(header))?[index]:[]);
    return [field,indices.length===1?indices[0]:undefined];
  })) as Record<'id'|'name'|'status',number|undefined>;
}

export function parseObservations(module:ObservationModule,rows:string[][],minimumIdLength=8):Observation[] {
  const key=module==='PRODUCTS'?'id sản phẩm|mã sản phẩm|product id':'id đơn hàng|mã đơn hàng|order id';
  const labelledId=new RegExp('(?:^|\\n)\\s*(?:'+key+'|id)\\s*[:：#]\\s*(\\d{8,30})(?=\\s*(?:\\n|$))','gi');
  const byId=new Map<string,Observation>();
  if (rows.length>150) throw new Error('Trang vượt phạm vi đọc thử nghiệm.');
  for (const [rawId,rawName,rawStatus] of rows) {
    const value=rawId?.trim()??'';
    const ids=[...new Set([...value.matchAll(labelledId)].map(match=>match[1]!))];
    const remoteId=value.length>=minimumIdLength&&value.length<=30&&/^\d+$/.test(value)?value:ids.length===1?ids[0]:undefined;
    if (!remoteId) throw new Error('Thiếu mã bản ghi TikTok Shop.');
    const embeddedTitle=ids.length===1&&value.includes('\n')&&!/^(?:id|mã sản phẩm|product id)\s*[:：#]/i.test(value)?value.split('\n')[0]:undefined;
    const name=module==='PRODUCTS'?(rawName||embeddedTitle)?.normalize('NFC').trim():undefined;
    const status=rawStatus?.trim().split('\n')[0]?.normalize('NFC').replace(/\s+/g,' ').trim();
    if ((name&&name.length>250)||(status&&!/^[\p{L}\p{M}\d _()/-]{1,65}$/u.test(status)))
      throw new Error('Trường quan sát TikTok Shop không hợp lệ.');
    const record:Observation={remoteId,...(name?{name}:{}),...(status?{status}:{})};
    const previous=byId.get(remoteId);
    if (previous&&JSON.stringify(previous)!==JSON.stringify(record)) throw new Error('TikTok Shop hiển thị mã trùng khác nội dung.');
    byId.set(remoteId,record);
  }
  return [...byId.values()];
}
