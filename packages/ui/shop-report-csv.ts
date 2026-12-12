import { parse } from 'csv-parse/browser/esm/sync';
import { columnsByKind,reportFields,type ReportField,type ReportKind } from '../contracts/shop-report.js';

const aliases:Partial<Record<ReportField,string[]>>={
  campaignId:['Campaign ID','Promotion ID','Flash Sale ID','Mã CTKM','ID chiến dịch'],
  campaign:['Campaign name','Promotion name','Flash Sale name','Flash Sale','Tên chương trình','Tên chương trình Flash Sale'],
  productId:['Product ID','Item ID','ID sản phẩm','Mã mặt hàng'],
  product:['Product name','Item name','Sản phẩm'],
  period:['Date','Day','Ngày','Thời gian'],
  status:['Status','Campaign status','Trạng thái chiến dịch'],
  startsAt:['Start time','Start date','Thời gian bắt đầu'],
  endsAt:['End time','End date','Thời gian kết thúc'],
  promotionPrice:['Promotion price','Flash Sale price','Giá khuyến mãi'],
  sold:['Units sold','Sold units','Số lượng đã bán'],
  impressions:['Impressions','Views','Số lần hiển thị'],
  clicks:['Clicks','Lượt click','Lượt nhấp chuột','Số lượt nhấp'],
  orders:['Orders','Số đơn hàng'],
  spend:['Cost','Spend','Ad spend','Total cost','Chi tiêu'],
  sales:['Revenue','Gross revenue','GMV','Sales','Ads Sales','Doanh thu'],
  roas:['Return on ad spend'],
  currency:['Currency','Tiền tệ'],
};
const normalize=(label:string)=>label.trim().toLocaleLowerCase('vi');
const sameHeader=(header:string,field:ReportField)=>
  [reportFields[field],...(aliases[field]??[])].some(label=>normalize(header)===normalize(label));

export function reportCsv(content:string,headerRow:number) {
  if(!Number.isInteger(headerRow)||headerRow<1||headerRow>500) throw new Error('Hãy chọn số dòng tiêu đề từ 1 đến 500.');
  const layouts:string[][][]=[];
  for(const delimiter of [',',';','\t']) {
    try {
      const rows=parse(content,{delimiter,bom:true,relax_column_count:true,max_record_size:65_536}) as string[][];
      if((rows[headerRow-1]?.length??0)>=2) layouts.push(rows);
    } catch {
      // Quoted CSV may parse with only the separator used by the export.
    }
  }
  layouts.sort((a,b)=>b[headerRow-1]!.length-a[headerRow-1]!.length);
  const rows=layouts[0];
  if(!rows) throw new Error('Không đọc được tiêu đề. Kiểm tra số dòng và lưu tệp dưới dạng CSV UTF-8.');
  const headers=rows[headerRow-1]!.map((text,index)=>text.trim()||'Cột '+(index+1));
  if(headers.length>150) throw new Error('Tệp có hơn 150 cột. Hãy chọn các cột cần báo cáo trước khi xuất.');
  return {headers,rows:rows.slice(headerRow)};
}

export function suggestColumns(kind:ReportKind,headers:string[]) {
  const mapping:Partial<Record<ReportField,number>>={};
  for(const field of columnsByKind[kind]) {
    const hits=headers.flatMap((header,index)=>sameHeader(header,field)?[index]:[]);
    if(hits.length===1) mapping[field]=hits[0];
  }
  return mapping;
}
