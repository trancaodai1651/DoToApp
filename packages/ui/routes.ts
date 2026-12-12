export const screenPaths = {
  'Tổng quan':'/tong-quan', 'Sản phẩm':'/san-pham', 'Kho & Đơn':'/kho-don', 'Chiến dịch':'/chien-dich',
  'Lợi nhuận':'/loi-nhuan', 'Quảng cáo':'/quang-cao', 'SEO':'/seo', 'Nội dung':'/noi-dung', 'Ghép khung sản phẩm':'/ghep-khung-san-pham',
  'Tác vụ':'/tac-vu', 'Tài khoản':'/tai-khoan', 'Hạ tầng':'/ha-tang', 'Tự động hóa':'/tu-dong-hoa', 'Tệp':'/tep',
  'n8n':'/n8n', 'OpenClaw':'/OpenClaw',
  'Màn hình USB':'/man-hinh-usb', 'Kết nối không dây':'/ket-noi-khong-day', 'Phát nhạc':'/phat-nhac',
} as const;

export type Screen=keyof typeof screenPaths;
// n8n and OpenClaw have their own hostnames on the same Cloudflare tunnel as DotoApp.
export const automationEntry=(name:string)=>name==='n8n'?'https://n8n.cloud09.id.vn/':'https://openclaw.cloud09.id.vn/';
export const productTabs={
  'Sản phẩm từ shop':'/san-pham', 'Danh mục SKU':'/san-pham/sku', 'Bản nháp nhiều sàn':'/san-pham/ban-nhap',
} as const;
export const stockTabs={
  'Tồn kho':'/kho-don', 'Đơn từ sàn':'/kho-don/tu-san', 'Đơn hàng':'/kho-don/don-hang',
  'Chuyển phân bổ':'/kho-don/chuyen-phan-bo', 'Shop':'/kho-don/shop', 'Pilot dữ liệu sàn':'/kho-don/pilot',
} as const;

export const draftPath=(id:unknown)=>'/san-pham/ban-nhap/'+encodeURIComponent(String(id));
export const orderPath=(row:{platform?:unknown;shop?:unknown;order_id?:unknown})=>stockTabs['Đơn từ sàn']+'/'+
  [row.platform,row.shop,row.order_id].map(value=>encodeURIComponent(String(value))).join('/');

export function orderPage(path:string) {
  const match=path.match(/^\/kho-don\/tu-san\/(TIKTOK_SHOP|SHOPEE)\/([^/]+)\/([^/]+)$/);
  if(!match) return;
  try {
    const shop=decodeURIComponent(match[2]!),order_id=decodeURIComponent(match[3]!);
    if(shop.length>80||order_id.length>80||!shop.trim()||!order_id.trim()) return;
    return {platform:match[1]!,shop,order_id};
  } catch {return undefined;}
}

export const newProductPath='/san-pham/them';
export const competitorPath=(url:string)=>url+'/doi-thu';
export const listingPath=(row:{platform?:unknown;shop?:unknown;product?:unknown})=>'/san-pham/shop/'+
  [row.platform,row.shop,row.product].map(value=>encodeURIComponent(String(value))).join('/');

export type ProductPage={kind:'new'}|{kind:'draft';id:string;compare:boolean}|
  {kind:'listing';listing:{platform:string;shop:string;product:string};compare:boolean};

export function productPage(path:string):ProductPage|undefined {
  if(path===newProductPath) return {kind:'new'};
  const draft=path.match(/^\/san-pham\/ban-nhap\/([\da-f-]{36})(\/doi-thu)?$/i);
  if(draft) return {kind:'draft',id:draft[1]!,compare:Boolean(draft[2])};
  const listing=path.match(/^\/san-pham\/shop\/(TIKTOK_SHOP|SHOPEE)\/([^/]+)\/([^/]+)(\/doi-thu)?$/);
  if(listing) {
    try {
      return {kind:'listing',listing:{platform:listing[1]!,shop:decodeURIComponent(listing[2]!),
        product:decodeURIComponent(listing[3]!)},compare:Boolean(listing[4])};
    } catch { return undefined; }
  }
}

export function normalizePagePath(path:string) { return path.replace(/\/+$/,'')||'/'; }

export function isPagePath(path:string) {
  const canonical=normalizePagePath(path);
  return canonical==='/'||[...Object.values(screenPaths),...Object.values(productTabs),...Object.values(stockTabs)]
    .some(page=>page===canonical)||Boolean(productPage(canonical)||orderPage(canonical));
}
