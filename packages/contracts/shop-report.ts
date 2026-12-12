import { z } from 'zod';
import { platform } from './index.js';

export const reportKind=z.enum(['FLASH_SALE','ADS']);
export type ReportKind=z.infer<typeof reportKind>;
export const reportFields={
  campaignId:'Mã chiến dịch',campaign:'Tên chiến dịch',productId:'Mã sản phẩm',product:'Tên sản phẩm',
  period:'Ngày trong báo cáo',status:'Trạng thái',startsAt:'Bắt đầu',endsAt:'Kết thúc',
  promotionPrice:'Giá Flash Sale',sold:'Đã bán',impressions:'Lượt hiển thị',clicks:'Lượt nhấp',
  orders:'Số đơn',spend:'Chi phí',sales:'Doanh số',roas:'ROAS',currency:'Đơn vị tiền',
} as const;
export type ReportField=keyof typeof reportFields;
export const columnsByKind={
  FLASH_SALE:['campaignId','campaign','productId','product','period','status','startsAt','endsAt','promotionPrice','sold','orders','sales','currency'],
  ADS:['campaignId','campaign','productId','product','period','status','impressions','clicks','orders','spend','sales','roas','currency'],
} as const satisfies Record<ReportKind,readonly ReportField[]>;

const field=z.enum(reportFieldsKeys());
function reportFieldsKeys() {
  return Object.keys(reportFields) as ReportField[];
}
const row=z.partialRecord(field,z.string().trim().min(1).max(240));
const dates=z.iso.date();
export const reportInput=z.object({
  kind:reportKind,platform,shop:z.string().trim().min(1).max(80),from:dates,to:dates,
  rows:z.array(row).min(1).max(5_000),
}).strict().superRefine((report,context)=>{
  if(report.from>report.to) context.addIssue({code:'custom',path:['to'],message:'Ngày kết thúc phải từ ngày bắt đầu trở đi.'});
  const allowed=new Set<ReportField>(columnsByKind[report.kind]);
  const invalid=report.rows.findIndex(item=>Object.keys(item).some(key=>!allowed.has(key as ReportField))||
    !(item.campaign||item.campaignId||item.product||item.productId));
  if(invalid>=0) context.addIssue({code:'custom',path:['rows',invalid],message:'Mỗi dòng cần mã hoặc tên chiến dịch hay sản phẩm.'});
});
export type ReportInput=z.infer<typeof reportInput>;
export type ReportRow=z.infer<typeof row>;
export type ShopReport={id:string;platform:z.infer<typeof platform>;shop:string;from:string;to:string;count:number;importedAt:string};
