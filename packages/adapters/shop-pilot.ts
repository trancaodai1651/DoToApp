import { createHash } from 'node:crypto';
import { parse } from 'csv-parse/sync';
import { exportOrderFields } from './order-fulfillment-export.js';

const sources = {
  TIKTOK_SHOP: {
    order:['Order ID','ID đơn hàng','Mã đơn hàng'],
    sku:['SKU ID','ID SKU','Seller SKU'],
    state:['Order Status','Trạng thái đơn hàng'],
    quantity:['Quantity','Số lượng'],
  },
  SHOPEE: {
    order:['Mã đơn hàng','Order ID','Order SN'],
    sku:['Mã SKU phân loại hàng','SKU phân loại hàng','Mã phân loại hàng','Mã SKU sản phẩm','SKU Reference No.','Variation SKU','SKU'],
    state:['Trạng thái đơn hàng','Order Status'],
    quantity:['Số lượng','Quantity'],
  },
} as const;
export type PilotPlatform = keyof typeof sources;
export type PilotLine = { order:string; sku:string; state:string; units:number };
const clean = (value:string) => value.normalize('NFC').trim();

export function readPilot(platform:PilotPlatform,csv:string) {
  const columns=sources[platform];
  const rows=parse(csv,{bom:true,skip_empty_lines:true,max_record_size:20_000}) as string[][];
  const header=rows.shift()?.map(value=>clean(value).toLocaleLowerCase('vi')) ?? [];
  const position=Object.fromEntries((Object.entries(columns) as [string,readonly string[]][]).map(([key,candidates])=>{
    const column=candidates.map(label=>header.indexOf(clean(label).toLocaleLowerCase('vi'))).find(index=>index>=0);
    if (column===undefined) throw new Error('Thiếu cột nhận diện trong bản xuất đã chọn.');
    if (header.indexOf(header[column]!,column+1)>=0) throw new Error('Bản xuất có cột nhận diện bị trùng.');
    return [key,column];
  })) as Record<keyof typeof columns,number>;
  if (rows.length<1 || rows.length>5000) throw new Error('Mỗi lần pilot cần 1–5.000 dòng sản phẩm.');
  const records=rows.map((row,index):PilotLine=>{
    const fields=(['order','sku','state','quantity'] as const).map(name=>clean(row[position[name]]??''));
    const [order,sku,state,quantity]=fields as [string,string,string,string];
    if (!order || !sku || !state || [order,sku,state].some(value=>value.length>100||/[\u0000-\u001f\u007f]/.test(value)) ||
      !/^\d{1,7}$/.test(quantity) || Number(quantity)<1)
      throw new Error('Dòng '+(index+2)+' thiếu mã đơn, SKU, trạng thái hoặc số lượng hợp lệ.');
    return {order,sku,state,units:Number(quantity)};
  });
  const normalizedLines=records.map(record=>JSON.stringify(record)).sort();
  const lineFingerprint=createHash('sha256').update(JSON.stringify(normalizedLines)).digest('hex');
  const fulfillment=exportOrderFields(header)(rows,records);
  const fingerprint=fulfillment.length?createHash('sha256').update(JSON.stringify([lineFingerprint,fulfillment])).digest('hex'):lineFingerprint;
  const byState=new Map<string,Set<string>>();
  const orderStates=new Map<string,Set<string>>();
  for (const record of records) {
    if (!byState.has(record.state)) byState.set(record.state,new Set());
    byState.get(record.state)!.add(record.order);
    if (!orderStates.has(record.order)) orderStates.set(record.order,new Set());
    orderStates.get(record.order)!.add(record.state);
  }
  return {
    records,fingerprint,lineFingerprint,fulfillment,totals:{
      lines:records.length,orders:orderStates.size,units:records.reduce((sum,line)=>sum+line.units,0),
      skuCount:new Set(records.map(record=>record.sku)).size,
      mixedStates:[...orderStates.values()].filter(states=>states.size>1).length,
      byState:Object.fromEntries([...byState].map(([state,orders])=>[state,orders.size])),
      ...(fulfillment.length?{withOrderTime:fulfillment.filter(order=>order.placedAt).length,
        withTracking:fulfillment.filter(order=>order.shipments.length).length,deliveryMilestones:fulfillment.reduce((sum,order)=>sum+order.milestones.length,0)}:{}),
    },
  };
}
