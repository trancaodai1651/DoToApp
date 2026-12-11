import type { OrderPackage,OrderSummary } from '../contracts/marketplace-order.js';
import { orderTime } from './order-fulfillment-export.js';

const fields={
  warehouse:['warehouse name','tên kho hàng'],
  delivery:['delivery option','cách giao hàng'],
  fulfillment:['fulfillment type','phương thức vận chuyển'],
  channel:['order channel','kênh đặt hàng'],
  payment:['payment method','phương thức thanh toán'],
  total:['order amount','tổng tiền đơn hàng'],
  shipping:['shipping fee after discount','phí vận chuyển sau giảm giá'],
  refunded:['order refund amount','số tiền hoàn đơn hàng'],
  shipBy:['ship by time','ship by date','hạn gửi hàng','giao đơn trước'],
  autoCancelAt:['auto cancel time','auto cancellation time','ngày tự động hủy'],
} as const;
const money=/^\d{1,12}(?:\.\d{1,2})?$/;
type Field=keyof typeof fields;

export function exportOrderSummaries(header:string[],rows:string[][],records:{order:string;units:number}[]) {
  const columns=new Map<Field,number>();
  for(const key of Object.keys(fields) as Field[]) {
    const names:readonly string[]=fields[key];
    const matches=header.flatMap((label,index)=>names.includes(label)?[index]:[]);
    if(matches.length===1) columns.set(key,matches[0]!);
  }
  const subtotalColumn=header.indexOf('sku subtotal after discount');
  const packageColumn=header.indexOf('package id'),trackingColumn=header.indexOf('tracking id');
  const groups=new Map<string,{values:Map<Field,Set<string>>;subtotals:(number|undefined)[];packages:Map<string,OrderPackage>}>();
  for(const [index,row] of rows.entries()) {
    const {order,units}=records[index]!;
    let group=groups.get(order);
    if(!group) {group={values:new Map(),subtotals:[],packages:new Map()};groups.set(order,group);}
    for(const [key,column] of columns) {
      const raw=row[column]?.normalize('NFC').trim();
      if(!raw||raw==='-'||!/^[\p{L}\p{M}\d: .+_'&()/-]{1,100}$/u.test(raw)) continue;
      let value:string|undefined=raw;
      if(key==='total'||key==='shipping'||key==='refunded') value=money.test(raw)?String(Number(raw)):undefined;
      if(key==='shipBy'||key==='autoCancelAt') value=orderTime(raw);
      if(!value) continue;
      const seen=group.values.get(key)??new Set();
      seen.add(value);group.values.set(key,seen);
    }
    const packageId=row[packageColumn]?.trim();
    if(packageId&&/^[A-Za-z0-9][A-Za-z0-9._-]{4,79}$/.test(packageId)) {
      const tracking=row[trackingColumn]?.trim();
      const trackingCode=tracking&&/^[A-Za-z0-9][A-Za-z0-9._-]{4,79}$/.test(tracking)?tracking:undefined;
      const key=JSON.stringify([packageId,trackingCode]);
      const existing=group.packages.get(key);
      if(existing) existing.quantity+=units;
      else group.packages.set(key,{id:packageId,quantity:units,...(trackingCode?{trackingCode}:{})});
    }
    const amount=row[subtotalColumn]?.trim();
    group.subtotals.push(amount&&money.test(amount)?Math.round(Number(amount)*100):undefined);
  }
  return [...groups].sort(([a],[b])=>a.localeCompare(b)).flatMap(([order,group])=>{
    const summary:OrderSummary={};
    for(const [key,values] of group.values) if(values.size===1) summary[key]=[...values][0]!;
    if(group.subtotals.every(amount=>amount!==undefined))
      summary.itemsTotal=String(group.subtotals.reduce<number>((sum,amount)=>sum+amount!,0)/100);
    if(group.packages.size) summary.packages=[...group.packages.values()].sort((a,b)=>a.id.localeCompare(b.id));
    return Object.keys(summary).length?[{order,summary}]:[];
  });
}
