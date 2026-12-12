import { lazy,Suspense,useEffect,useState,type FormEvent,type MouseEvent,type ReactNode } from 'react';
import { api, ApiError } from './api.js';
import { FileStation, HostServices } from './ops.js';
import { UsbScreens } from './usb-screens.js';
import { useDeviceSharing } from './device-display.js';
import { Wireless } from './wireless.js';
import { DatabaseTopology,HostHardware } from './infrastructure.js';
import { Integrations } from './integrations.js';
import { PostgresBackup,usePostgresBackup } from './postgres-backup.js';
import { HostMedia } from './host-media.js';
import { ShopPilot } from './pilots.js';
import { ShopBrowser } from './shop-browser.js';
import type { CatalogDraft,CatalogListing,DraftShop } from './catalog-editor.js';
import { automationEntry,competitorPath,draftPath,listingPath,newProductPath,orderPage,orderPath,normalizePagePath,productPage,productTabs,screenPaths,stockTabs,type ProductPage,type Screen } from './routes.js';
import type { AfterSale } from '../contracts/commerce.js';
import { OrderNotes,OrderPackingList,OrderSummaryPanels,SellerOrderActions,sellerOrderLink } from './seller-order-tools.js';
import { isJtExpress,type CarrierTracking,type MarketplaceOrderKey,type OrderFulfillment,type OrderPackage,type OrderShipment } from '../contracts/marketplace-order.js';
import { evidenceField,localNow,mappingFields,platformField,productFields,proposalForms,providerFields,
  RecordForm,shopField,vietnamTime,type Field } from './forms.js';

type Member={login:string;role:'ADMIN'|'OPERATOR'|'VIEWER'};
type Row=Record<string,unknown>;
const CatalogEditor=lazy(()=>import('./catalog-editor.js').then(module=>({default:module.CatalogEditor})));
const CatalogCompetitors=lazy(()=>import('./catalog-competitors.js').then(module=>({default:module.CatalogCompetitors})));
const TikTokUpdate=lazy(()=>import('./tiktok-product-update.js').then(module=>({default:module.TikTokUpdate})));
const ProductFrameStudio=lazy(()=>import('./frame-studio/studio.js'));
const ShopReportPanel=lazy(()=>import('./shop-reports.js').then(module=>({default:module.ShopReportPanel})));
const number=new Intl.NumberFormat('vi-VN');
const clock=new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'});
const detailClock=new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'medium',timeZone:'Asia/Ho_Chi_Minh'});
const status:Record<string,string>={
  READY:'Chờ xử lý', RUNNING:'Đang xử lý', SUCCEEDED:'Hoàn tất', RETRYABLE:'Đợi thử lại',
  NEEDS_RECONCILIATION:'Cần đối soát', FAILED:'Đã dừng', OPEN:'Đang giữ hàng', SHIPPED:'Đã xuất',
  CANCELLED:'Đã hủy', DRAFT:'Bản nháp', APPROVED_FOR_HANDOFF:'Đã duyệt bàn giao',
  RECORDED:'Đã ghi nhận', ready:'Sẵn sàng', WAITING_FOR_HUMAN:'Chờ người dùng',
  SOURCE_PENDING:'Chờ xác minh nguồn', IN_TRANSFER:'Đang chuyển', DONE:'Hoàn tất',
};
const groups:{label:string;items:[Screen,string][]}[]=[
  {label:'KHÔNG GIAN LÀM VIỆC',items:[['Tổng quan','grid'],['Sản phẩm','box'],['Kho & Đơn','cart'],['Chiến dịch','tag'],
    ['Lợi nhuận','chart'],['Quảng cáo','target'],['SEO','search'],['Nội dung','file'],['Ghép khung sản phẩm','picture']]},
  {label:'VẬN HÀNH',items:[['Tệp','file'],['Tác vụ','tasks'],['Tài khoản','people'],['Hạ tầng','server'],['Tự động hóa','tasks'],['n8n','tasks'],['OpenClaw','server'],['Màn hình USB','server'],['Kết nối không dây','wireless'],['Phát nhạc','music']]},
];
const path:Record<string,string>={
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  box:'M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10',
  picture:'M3 4h18v16H3z M3 16l6-6 4 4 3-3 5 5 M16 8h1',
  cart:'M2 4h3l3 12h11l2-8H6 M10 20h.1 M18 20h.1',
  tag:'M3 12l9-9h8v8l-9 10z M16 7h.1',
  chart:'M3 3v18h18 M7 15l4-5 4 2 5-6',
  target:'M12 3a9 9 0 1 0 .01 0 M12 7a5 5 0 1 0 .01 0 M12 11a1 1 0 1 0 .01 0',
  search:'M10 3a7 7 0 1 0 .01 0 M15 15l5 5',
  file:'M5 3h10l4 4v14H5z M15 3v5h4 M8 12h8 M8 16h8',
  tasks:'M9 5h11 M9 12h11 M9 19h11 M3 5h1 M3 12h1 M3 19h1',
  people:'M9 4a3 3 0 1 0 .01 0 M3 20v-3a6 6 0 0 1 12 0v3 M16 5a3 3 0 0 1 0 6 M17 14a5 5 0 0 1 4 5v1',
  server:'M3 3h18v7H3z M3 14h18v7H3z M7 7h.1 M7 18h.1',
  wireless:'M3 8a14 14 0 0 1 18 0M6 12a9 9 0 0 1 12 0M9 16a4 4 0 0 1 6 0M12 20h.01',
  music:'M9 17V5l11-2v12M9 17a3 2 0 1 1-6 0a3 2 0 1 1 6 0M20 15a3 2 0 1 1-6 0a3 2 0 1 1 6 0',
  arrow:'M4 12h15 M14 7l5 5-5 5',
};
function Icon({name}:{name:string}) {
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path[name]}/></svg>;
}
function value(input:unknown):ReactNode {
  if (input===null||input===undefined) return '—';
  if (typeof input==='number') return number.format(input);
  if (typeof input==='string') return /^\d{4}-\d\d-\d\dT/.test(input)?clock.format(new Date(input)):input;
  return JSON.stringify(input);
}
function pill(input:unknown) {
  const key=String(input);
  const type=['FAILED','NEEDS_RECONCILIATION'].includes(key)?'bad':['SUCCEEDED','SHIPPED','ready'].includes(key)?'good':'';
  return <span className={'pill '+type}>{status[key]??key}</span>;
}

function useData<T>(url:string,revision=0) {
  const [state,setState]=useState<{data?:T;error?:string;pending:boolean}>({pending:true});
  useEffect(()=>{
    const controller=new AbortController();
    setState({pending:true});
    api<T>(url,undefined,controller.signal).then(data=>{
      if (!controller.signal.aborted) setState({data,pending:false});
    }).catch(error=>{
      if (!controller.signal.aborted) setState({error:error.message,pending:false});
    });
    return ()=>controller.abort();
  },[url,revision]);
  return state;
}

type Column=[string,string,((row:Row)=>ReactNode)?];
const stockColumns:Column[]=[
  ['sku','SKU',r=><strong>{value(r.sku)}</strong>],['name','Sản phẩm'],['warehouse','Kho'],
  ['on_hand','Thực có'],['held_orders','Giữ đơn'],['held_campaigns','Giữ CT'],['safety','An toàn'],
  ['allocated','Đã cấp'],['unallocated','Chưa cấp',r=><span className={Number(r.unallocated)<0?'negative':'quantity'}>{value(r.unallocated)}</span>],
];
const orderColumns:Column[]=[['order_id','Mã đơn'],['platform','Kênh'],['shop','Cửa hàng'],
  ['placed_at','Thời gian đặt hàng',r=>r.placed_at?value(r.placed_at):'Chưa có'],['state','Trạng thái',r=>pill(r.state)],
  ['updated_at','Sàn cập nhật'],['observed_at','Đã quan sát'],['returned_at','Nhận hoàn']];
const marketPlatform:Record<string,string>={TIKTOK_SHOP:'TikTok Shop',SHOPEE:'Shopee'};
const observedStates:Record<string,string>={PENDING_SHIPMENT:'Chờ vận chuyển',IN_TRANSIT:'Đang vận chuyển',DELIVERED:'Đã giao',
  CANCELLED:'Đã hủy',RETURNED:'Đã hoàn hàng',REFUNDED:'Đã hoàn tiền',PENDING:'Chờ xử lý',RETURN_REQUESTED:'Đang chờ trả hàng',
  REFUND_REQUESTED:'Đang chờ hoàn tiền',REQUEST_CLOSED:'Đã đóng yêu cầu',UNKNOWN:'Chưa phân loại'};
const afterSaleTypes={RETURN_REFUND:'Trả hàng và hoàn tiền',REFUND_ONLY:'Chỉ hoàn tiền',UNKNOWN:'Yêu cầu hậu mãi'};
const marketProductColumns:Column[]=[['name','Sản phẩm',r=><strong>{value(r.name)}</strong>],['product','Mã trên sàn'],
  ['platform','Sàn nguồn',r=>marketPlatform[String(r.platform)]??value(r.platform)],['shop','Shop'],['status','Trạng thái'],
  ['channels','Sàn có liên kết',r=>Array.isArray(r.channels)?r.channels.map(channel=>marketPlatform[String(channel)]??String(channel)).join(', '):'—'],
  ['available','Tồn hiển thị'],['price','Giá niêm yết'],['group_name','Nhóm',r=>r.group_name?<>{value(r.group_name)}{r.group_sku?' · '+String(r.group_sku):''}</>:'—'],
  ['observed_at','Đọc lúc']];
const draftColumns:Column[]=[['title','Sản phẩm',r=><strong>{value(r.title)}</strong>],['seller_sku','SKU'],
  ['targets','Cửa hàng đích',r=>(r.targets as DraftShop[]|null)?.map(target=>
    <div key={target.platform+target.shop}>{marketPlatform[target.platform]} · {target.shop}</div>)??'—'],
  ['price_vnd','Giá dự kiến (₫)'],['quantity','Số lượng dự kiến'],['created_at','Tạo lúc']];
const marketOrderColumns:Column[]=[['order_id','Mã đơn'],['platform','Sàn',r=>marketPlatform[String(r.platform)]??value(r.platform)],
  ['shop','Shop'],['placed_at','Thời gian đặt hàng',r=>r.placed_at?value(r.placed_at):'Chưa có'],
  ['state','Nhóm trạng thái',r=>observedStates[String(r.state)]??observedStates.UNKNOWN],['status','Trạng thái trên sàn'],
  ['after_sales','Trả hàng và hoàn tiền',r=>(r.after_sales as AfterSale[]|null)?.map(entry=>
    <div key={entry.type+entry.state}>{afterSaleTypes[entry.type]} · {observedStates[entry.state]}</div>)??'—'],['observed_at','Đọc lúc']];
const transferColumns:Column[]=[
  ['sku','SKU'],['source_shop','Nguồn',r=>String(r.source_platform)+' · '+String(r.source_shop)],
  ['destination_shop','Đích',r=>String(r.destination_platform)+' · '+String(r.destination_shop)],['quantity','Số lượng'],
  ['state','Trạng thái',r=>pill(r.blocked?'NEEDS_RECONCILIATION':r.state)],['updated_at','Cập nhật'],
];
const jobColumns:Column[]=[['id','Mã tác vụ',r=><code>{String(r.id).slice(0,8)}</code>],['shop','Cửa hàng'],
  ['state','Trạng thái',r=>pill(r.state)],['attempts','Lượt'],['result','Kết quả',r=>value((r.result as Row|null)?.message??r.result)],['updated_at','Cập nhật']];
const proposalLabels:Record<string,string>={CAMPAIGN:'Flash Sale',PROFIT:'Bản tính lợi nhuận',ADS:'Ngân sách',SEO:'Nội dung sản phẩm',CONTENT:'Bản nội dung'};
const proposalColumns:Column[]=[
  ['kind','Loại',r=>proposalLabels[String(r.kind)]??String(r.kind)],['state','Trạng thái',r=>pill(r.state)],
  ['actor','Người tạo'],['created_at','Ngày tạo'],
];
function GridTable({rows,columns,actions,empty='Chưa có dữ liệu'}:{rows:Row[];columns:Column[];actions?:(row:Row)=>ReactNode;empty?:string}) {
  return <div className="table-scroll"><table><thead><tr>
    {columns.map(([key,label])=><th key={key}>{label}</th>)}{actions&&<th>Thao tác</th>}
  </tr></thead><tbody>
    {rows.map((row,i)=><tr key={String(row.id??row.order_id??row.sku??i)+'-'+i}>
      {columns.map(([key,_label,render])=><td key={key}>{render?render(row):value(row[key])}</td>)}{actions&&<td>{actions(row)}</td>}
    </tr>)}
    {!rows.length&&<tr><td className="empty" colSpan={columns.length+(actions?1:0)}>{empty}</td></tr>}
  </tbody></table></div>;
}
function List({endpoint,columns,revision,actions,filters,search=false,searchHint='Tìm theo mã hoặc tên',title,extras}:{
  endpoint:string;columns:Column[];revision:number;actions?:(row:Row)=>ReactNode;
  filters?:[string,string][];search?:boolean;searchHint?:string;title:string;extras?:ReactNode;
}) {
  const [q,setQ]=useState(''),[filter,setFilter]=useState(''),[page,setPage]=useState(0);
  const params=new URLSearchParams({q,state:filter,limit:'20',offset:String(page*20)});
  if (endpoint==='/stock'&&filter==='DEFICIT') params.set('deficit','true');
  const rows=useData<Row[]>(endpoint+(endpoint.includes('?')?'&':'?')+params,revision);
  return <section className="panel">
    <header className="panel-head"><h2>{title}</h2>{extras}</header>
    {(search||filters)&&<div className="filters">
      {search&&<label className="search"><Icon name="search"/><input aria-label="Tìm kiếm" placeholder={searchHint} value={q}
        onChange={e=>{setQ(e.target.value);setPage(0);}}/></label>}
      {filters&&<select aria-label="Bộ lọc" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}>
        <option value="">Tất cả</option>{filters.map(([key,label])=><option value={key} key={key}>{label}</option>)}
      </select>}
    </div>}
    {rows.error?<p className="error inset">{rows.error}</p>:<GridTable rows={rows.data??[]} columns={columns} actions={actions} empty={rows.pending?'Đang tải dữ liệu…':'Chưa có kết quả'}/>}
    <footer className="pagination"><span>Trang {page+1}</span><button disabled={!page} onClick={()=>setPage(page-1)}>Trước</button>
      <button disabled={(rows.data?.length??0)<20} onClick={()=>setPage(page+1)}>Sau</button></footer>
  </section>;
}

const milestoneNames={PAID:'Đã thanh toán',READY:'Sẵn sàng giao cho đơn vị vận chuyển',SHIPPED:'Đã bàn giao cho đơn vị vận chuyển',
  DELIVERED:'Đã giao hàng',CANCELLED:'Đã hủy'} as const;
const sellerOrders:Record<string,string>={TIKTOK_SHOP:'https://seller-vn.tiktok.com/order',SHOPEE:'https://banhang.shopee.vn/portal/sale/order'};

function CarrierShipment({item,order,initial,refreshAvailable,packages}:{item:OrderShipment;order:MarketplaceOrderKey;
  initial?:CarrierTracking;refreshAvailable:boolean;packages:OrderPackage[]}) {
  const [tracking,setTracking]=useState(initial),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const jt=isJtExpress(item.carrier);
  const carrierUrl='https://jtexpress.vn/vi/tracking?'+new URLSearchParams({billcode:item.trackingCode,type:'track'});
  async function refresh() {
    setBusy(true);setError('');
    try {
      setTracking(await api<CarrierTracking>('/marketplace/order-fulfillment/refresh',{...order,trackingCode:item.trackingCode}));
    } catch(failure) {setError((failure as Error).message);}
    finally {setBusy(false);}
  }
  return <li>
    <div className="row-actions"><code>{item.trackingCode}</code>{item.carrier&&<span>{item.carrier}</span>}</div>
    {packages.map(box=><small key={box.id}>Kiện {box.id} · {box.quantity} sản phẩm</small>)}
    {jt&&<div className="row-actions">
      <a className="button-link" href={carrierUrl} target="_blank" rel="noreferrer">Tra cứu trên J&amp;T Express</a>
      {refreshAvailable&&<button disabled={busy} onClick={()=>void refresh()}>{busy?'Đang lấy hành trình…':'Cập nhật từ J&T Express'}</button>}
    </div>}
    {error&&<p role="alert" className="error">{error}</p>}
    {tracking&&<>
      <p>J&amp;T Express · Kiểm tra lúc {value(tracking.checkedAt)}</p>
      <ol className="order-timeline" aria-label={'Hành trình '+item.trackingCode}>{tracking.events.map((event,index)=><li key={index}>
        <strong>{event.title}</strong><time dateTime={event.at}>{detailClock.format(new Date(event.at))}</time>{event.location&&<small>{event.location}</small>}
      </li>)}</ol>
    </>}
  </li>;
}

function OrderTimeline({row,write,canSync}:{row:Row;write:boolean;canSync:boolean}) {
  const order={platform:row.platform,shop:String(row.shop),order:String(row.order_id)} as MarketplaceOrderKey;
  const params=new URLSearchParams(order);
  const {data,error,pending}=useData<OrderFulfillment>('/marketplace/order-fulfillment?'+params);
  if(pending) return <p role="status">Đang tải quá trình vận chuyển…</p>;
  if(error||!data) return <p className="error" role="alert">{error??'Chưa có thông tin vận chuyển.'}</p>;
  const stages=[
    ...(data.placed_at?[{at:data.placed_at,title:'Đã đặt hàng',source:'Thời gian trong bản xuất'}]:[]),
    ...data.milestones.map(event=>({at:event.at,title:milestoneNames[event.kind],source:'Thời gian trong bản xuất',tracking:event.trackingCode})),
    ...data.observations.map(event=>({at:event.seen_at,title:event.status||observedStates[event.state]||'Đã ghi nhận trên sàn',source:'DotoApp đọc trạng thái'})),
  ].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  const seller=sellerOrderLink(order),summary=data.summary;
  const orderFields=[['Kho hàng',summary.warehouse],['Cách giao hàng',summary.delivery],['Phương thức vận chuyển',summary.fulfillment],
    ['Kênh đặt hàng',summary.channel],['Hạn gửi hàng',summary.shipBy],['Ngày tự động hủy',summary.autoCancelAt]] as const;
  return <article className="seller-order-page">
    <header className="panel inset seller-order-header">
      <div><h2>Chi tiết đơn hàng</h2><code>{data.order_id}</code></div>
      <SellerOrderActions order={order} data={data} write={canSync}/>
    </header>
    <div className="seller-order-grid">
    <div className="seller-order-column">
    <section className="panel inset">
      <h3>{data.status||observedStates[data.state]||status[data.state]||observedStates.UNKNOWN}</h3>
      <dl className="details"><div><dt>Cửa hàng</dt><dd>{marketPlatform[data.platform]} · {data.shop}</dd></div>
        <div><dt>Thời gian đặt hàng</dt><dd>{data.placed_at?detailClock.format(new Date(data.placed_at)):'Chưa có trong bản xuất'}</dd></div>
        {orderFields.map(([label,field])=>field&&<div key={label}><dt>{label}</dt><dd>{value(field)}</dd></div>)}
      </dl>
    </section>
    <section className="panel inset">
      <h3>Sản phẩm trong đơn {data.items.length>0&&<small>· {data.items.reduce((total,item)=>total+item.quantity,0)} sản phẩm</small>}</h3>
      {data.items.length>0?<GridTable rows={data.items} columns={[
        ['name','Sản phẩm',item=><>{item.name?value(item.name):'Chưa có tên'}{item.product&&<small className="order-product-code">{value(item.product)}</small>}</>],
        ['variation','Phân loại'],['sku','SKU',item=><><code>{value(item.sellerSku??item.sku)}</code>
          {item.sellerSku&&item.sku&&item.sellerSku!==item.sku&&<small className="order-product-code">Mã SKU {value(item.sku)}</small>}</>],
        ['quantity','SL'],
        ...(data.items.some(item=>item.unitPrice!==undefined)?[['unitPrice','Đơn giá gốc (₫)',(item:Row)=>item.unitPrice===undefined?'—':number.format(Number(item.unitPrice))] as Column]:[]),
      ]}/>:<p>Chưa có dòng sản phẩm. Nhập bản xuất đơn hàng từ sàn để bổ sung.</p>}
    </section>
    <section className="panel inset"><h3>Kiện hàng và thông tin kho vận</h3>
      {data.shipments.length>0?<ul className="order-packages">{data.shipments.map(item=><CarrierShipment key={item.trackingCode}
        item={item} order={order} packages={(summary.packages??[]).filter(box=>box.trackingCode===item.trackingCode)}
        initial={Object.hasOwn(data.tracking,item.trackingCode)?data.tracking[item.trackingCode]:undefined}
        refreshAvailable={canSync&&data.carrierRefreshAvailable}/>)}</ul>:<p>Chưa có mã vận đơn.</p>}
      {summary.packages?.filter(box=>!box.trackingCode||!data.shipments.some(item=>item.trackingCode===box.trackingCode)).map(box=>
        <p key={box.id+String(box.trackingCode)}>Kiện {box.id} · {box.quantity} sản phẩm</p>)}
      {!data.carrierRefreshAvailable&&data.shipments.some(item=>isJtExpress(item.carrier))&&
        <p>Shop chưa kết nối quyền tra cứu J&amp;T Express. Mở trang của hãng để xác thực và lấy hành trình mới nhất.</p>}
      {seller&&data.shipments.length>0&&<a href={seller} target="_blank" rel="noreferrer">
        {data.state==='DELIVERED'?'Xem bằng chứng giao hàng và thông tin kho vận trên TikTok':'Xem thông tin kho vận trên TikTok'}</a>}
    </section>
    <section className="panel inset"><h3>Lịch sử đơn hàng</h3>{stages.length>0?<ol className="order-timeline">{stages.map((step,index)=><li key={index}>
      <strong>{step.title}</strong><time dateTime={step.at}>{detailClock.format(new Date(step.at))}</time><small>{step.source}{'tracking' in step&&step.tracking?' · '+step.tracking:''}</small>
    </li>)}</ol>:<p>Chưa có mốc vận chuyển. Có thể bổ sung bằng bản xuất từ sàn.</p>}</section>
    {!seller&&sellerOrders[data.platform]&&<a className="button-link" href={sellerOrders[data.platform]} target="_blank" rel="noreferrer">Mở danh sách đơn trên {marketPlatform[data.platform]}</a>}
    </div>
    <aside className="seller-order-column"><OrderSummaryPanels order={order} data={data}/><OrderNotes order={order} initial={data.notes} write={write}/></aside>
    </div>
    <OrderPackingList data={data}/>
  </article>;
}

function MarketOrders({revision,openOrder,write,onImported}:{revision:number;openOrder:(row:Row)=>void;write:boolean;onImported:()=>void}) {
  const coverage=useData<Row[]>('/marketplace/order-coverage',revision);
  const [showImport,setShowImport]=useState(false);
  return <>
    {coverage.error&&<p className="error" role="alert">{coverage.error}</p>}
    {coverage.data?.map(row=>{
      const result=row.result as {state?:string;count?:number;scope?:string;successfulAt?:string;
        sweep?:{count:number;scope:string;pages?:number;successfulAt:string}}|null;
      const returns=row.after_sales as {caseCount?:number;scope?:string;successfulAt?:string}|null;
      const scan=result?.sweep??result;
      return <p className="notice" key={String(row.platform)+String(row.shop)}>
        {marketPlatform[String(row.platform)]} · {value(row.shop)} · {scan?.successfulAt?
          <>{scan.count} đơn · {scan.scope==='ALL_ORDERS_TAB'?'Đã đọc các trang trong tab Tất cả':
            scan.scope==='ALL_ORDERS_PARTIAL'?'Đã đọc một phần tab Tất cả':scan.scope==='ALL_ORDERS_FIRST_PAGE'?'Trang đầu của tab Tất cả':'Phạm vi đã đọc'} · {value(scan.successfulAt)}</>:
          'Chưa đọc được trạng thái đơn từ sàn'}
        {result?.scope==='ALL_ORDERS_FIRST_PAGE'&&result.successfulAt&&scan!==result&&<> · Kiểm tra đơn mới {value(result.successfulAt)}</>}
        {row.platform==='TIKTOK_SHOP'&&<><br/>Trả hàng và hoàn tiền · {returns?.successfulAt?
          <>{returns.caseCount} yêu cầu · {returns.scope==='AFTER_SALES_TAB'?'Đã đọc các trang':'Đọc một phần'} · {value(returns.successfulAt)}</>:
          'Chưa đọc được dữ liệu'}</>}
      </p>;
    })}
    {showImport&&write&&<ShopPilot onSaved={onImported}/>}
    <List endpoint="/marketplace/orders" title="Đơn từ sàn · Giờ đặt mới nhất" columns={marketOrderColumns} revision={revision}
      extras={write&&<button type="button" aria-expanded={showImport} onClick={()=>setShowImport(old=>!old)}>{showImport?'Đóng nhập tệp':'Nhập tệp từ sàn'}</button>}
      filters={Object.entries(observedStates)} search searchHint="Tìm theo mã đơn, mã vận đơn hoặc shop"
      actions={row=><button onClick={()=>openOrder(row)}>Chi tiết đơn</button>}/>
  </>;
}

const listingKey=(row:Row)=>({platform:String(row.platform),shop:String(row.shop),product:String(row.product)});

const goPath=()=>normalizePagePath('__TAURI_INTERNALS__' in window?window.location.hash.slice(1):window.location.pathname);
const pageHref=(to:string)=>'__TAURI_INTERNALS__' in window?'#'+to:to;
type Navigate=(to:string,replace?:boolean)=>void;

function PageLink({to,go,children,className,current}:{to:string;go:Navigate;children:ReactNode;className?:string;current?:boolean}) {
  function click(event:MouseEvent<HTMLAnchorElement>) {
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey) return;
    event.preventDefault();go(to);
  }
  return <a href={pageHref(to)} className={className} aria-current={current?'page':undefined} onClick={click}>{children}</a>;
}

type CatalogPageProps={go:Navigate;revision:number;admin:boolean;canSync:boolean;
  link:(rows:Row[])=>void;archive:(draft:CatalogDraft,version:number)=>void};

function CreateCatalogProduct({source,title,description,compareLink,saved}:{source?:CatalogListing;title?:string;description?:string;
  compareLink?:ReactNode;saved:(id:string)=>void}) {
  const shops=useData<DraftShop[]>('/marketplace/draft-shops');
  if(shops.pending) return <p>Đang tải các shop đã xác minh…</p>;
  return <>{shops.error&&<p className="error" role="alert">{shops.error}</p>}
    <CatalogEditor shops={shops.data??[]} source={source} title={title} description={description} compareLink={compareLink} onSaved={saved}/></>;
}

function CatalogDraftPage({id,compare,base,sourcePage,go,revision,archive,canSync}:{id:string;compare:boolean;base:string;sourcePage?:ReactNode}&
  Pick<CatalogPageProps,'go'|'revision'|'archive'|'canSync'>) {
  const draft=useData<CatalogDraft>('/marketplace/product-draft?'+new URLSearchParams({id}),revision);
  const [saved,setSaved]=useState<{title:string;version:number}>();
  if(draft.pending) return <p>Đang tải bản nháp sản phẩm…</p>;
  if(draft.error||!draft.data) return <p className="error" role="alert">{draft.error??'Không có chi tiết bản nháp.'}</p>;
  const data=draft.data;
  if(compare) return <CatalogCompetitors title={data.title} draft={data} back={<PageLink to={base} go={go}>Chi tiết sản phẩm</PageLink>}/>;
  return <>
    <div className="catalog-breadcrumb"><PageLink to={sourcePage?screenPaths['Sản phẩm']:productTabs['Bản nháp nhiều sàn']} go={go}>
      {sourcePage?'Sản phẩm từ shop':'Bản nháp nhiều sàn'}</PageLink><span aria-hidden="true">/</span> Chi tiết sản phẩm</div>
    <div className="page-title"><div><h1>{saved?.title??data.title}</h1><p>Bản nháp DotoApp</p></div>
      {data.source&&!sourcePage&&<PageLink className="button-link" to={listingPath(data.source)} go={go}>Sản phẩm trên shop</PageLink>}</div>
    {sourcePage}
    <CatalogEditor draft={data} shops={[]} onSaved={(_id,title,version)=>setSaved({title,version})}
      onArchive={version=>archive(saved?{...data,title:saved.title}:data,version)}
      compareLink={<PageLink className="button-link" to={competitorPath(base)} go={go}>So sánh đối thủ</PageLink>}
      publishLink={canSync&&data.source?.platform==='TIKTOK_SHOP'&&<button type="button" onClick={()=>document.getElementById('tiktok-publish')?.scrollIntoView({behavior:'smooth'})}>
        Cập nhật TikTok Shop</button>}/>
    {data.source?.platform==='TIKTOK_SHOP'&&<TikTokUpdate draftId={data.id} version={Math.max(saved?.version??0,data.version)} interactive={canSync}/>}
  </>;
}

function CatalogListingPage({listing,compare,go,revision,admin,link,archive,canSync}:{listing:CatalogListing;compare:boolean}&CatalogPageProps) {
  const detail=useData<Row>('/marketplace/product-detail?'+new URLSearchParams(listing),revision);
  if(detail.pending) return <p>Đang tải chi tiết sản phẩm…</p>;
  if(detail.error||!detail.data) return <p className="error" role="alert">{detail.error??'Không có chi tiết sản phẩm.'}</p>;
  const row=detail.data,base=listingPath(listing);
  const name=String(row.name??'').slice(0,120);
  const listings=row.listings as Row[],candidates=row.candidates as Row[];
  const columns=marketProductColumns.filter(([key])=>['platform','shop','product','name','status','price','available','observed_at'].includes(key));
  const observations=<details className="panel catalog-panel" open={!admin}>
    <summary>Dữ liệu trên sàn và liên kết gian hàng</summary>
    <GridTable rows={listings.length?listings:[row]} columns={columns}/>
    {candidates.length>0&&<><h3>Sản phẩm cùng tên trên sàn khác</h3>
      <GridTable rows={candidates} columns={columns.slice(0,4)} actions={admin?candidate=>
        <button onClick={()=>link([row,candidate])}>Đối chiếu và liên kết</button>:undefined}/></>}
  </details>;
  if(row.draft_id&&admin) return <CatalogDraftPage id={String(row.draft_id)} compare={compare} base={base} sourcePage={observations}
    go={go} revision={revision} archive={archive} canSync={canSync}/>;
  if(compare) return <CatalogCompetitors title={name||listing.product} back={<PageLink to={base} go={go}>Chi tiết sản phẩm</PageLink>}
    saveLink={admin&&<PageLink to={base} go={go}>Mở trình chỉnh sửa</PageLink>}/>;
  return <>
    <div className="catalog-breadcrumb"><PageLink to={screenPaths['Sản phẩm']} go={go}>Sản phẩm từ shop</PageLink><span aria-hidden="true">/</span> Chi tiết sản phẩm</div>
    <div className="page-title"><div><h1>{name||listing.product}</h1><p>{marketPlatform[listing.platform]} · {listing.shop} · {listing.product}</p></div>
      <PageLink className="button-link" to={competitorPath(base)} go={go}>So sánh đối thủ</PageLink></div>
    {observations}
    {admin&&<CreateCatalogProduct source={listing} title={name} description={typeof row.description==='string'?row.description.slice(0,5000):undefined}
      saved={id=>go(draftPath(id),true)}/>}
  </>;
}

function CatalogPage({page,...props}:{page:ProductPage}&CatalogPageProps) {
  if(page.kind==='listing') return <CatalogListingPage {...props} listing={page.listing} compare={page.compare}/>;
  if(!props.admin) return <p className="error" role="alert">Bản nháp sản phẩm cần quyền quản trị.</p>;
  if(page.kind==='draft') return <CatalogDraftPage id={page.id} compare={page.compare} base={draftPath(page.id)}
    go={props.go} revision={props.revision} archive={props.archive} canSync={props.canSync}/>;
  return <>
    <div className="catalog-breadcrumb"><PageLink to={productTabs['Bản nháp nhiều sàn']} go={props.go}>Bản nháp nhiều sàn</PageLink></div>
    <div className="page-title"><div><h1>Thêm sản phẩm nhiều sàn</h1><p>Bản nháp DotoApp</p></div></div>
    <CreateCatalogProduct saved={id=>props.go(draftPath(id),true)}/>
  </>;
}

type OrderNotice={id:string;platform:string;shop:string;order_id:string;created_at:string;unread:boolean};
type OrderInbox={unread:number;items:OrderNotice[]};
function NoticeInbox({inbox,refresh}:{inbox:OrderInbox;refresh:()=>void}) {
  const [marked,setMarked]=useState<string[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function mark() {
    const ids=inbox.items.filter(row=>row.unread&&!marked.includes(row.id)).map(row=>row.id);
    if (!ids.length) return;
    setBusy(true);setError('');
    try {await api('/order-notices',{ids});setMarked(previous=>[...previous,...ids]);refresh();}
    catch (failure) {setError((failure as Error).message);}
    finally {setBusy(false);}
  }
  return <>
    {error&&<p className="error" role="alert">{error}</p>}
    <ul className="notice-inbox">{inbox.items.map(row=><li key={row.id}>
      <strong>{row.unread&&!marked.includes(row.id)?'Đơn mới ':''}{row.order_id}</strong><br/>
      {marketPlatform[row.platform]??row.platform} · {row.shop} · {value(row.created_at)}
    </li>)}</ul>
    {!inbox.items.length&&<p>Chưa có thông báo đơn hàng.</p>}
    {inbox.items.some(row=>row.unread&&!marked.includes(row.id))&&<button disabled={busy} onClick={()=>void mark()}>Đánh dấu đã đọc</button>}
  </>;
}

function SignIn({onSignIn,initial}:{onSignIn:(user:Member)=>void;initial:string}) {
  const [error,setError]=useState(initial),[pending,setPending]=useState(false);
  async function signIn(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);setError('');
    const data=new FormData(event.currentTarget);
    try { onSignIn(await api<Member>('/auth/login',{login:data.get('login'),password:data.get('password')})); }
    catch(error) { setError((error as Error).message); }
    finally { setPending(false); }
  }
  return <main className="signin">
    <aside className="signin-brand"><Brand/><div><p className="overline">KHÔNG GIAN LÀM VIỆC</p>
      <h1>Điều hành<br/>thương mại.</h1><p>Sản phẩm, tồn kho và đơn hàng trong cùng một nơi.</p></div>
      <span>TikTok Shop &nbsp;·&nbsp; Shopee</span></aside>
    <section className="signin-panel"><form onSubmit={signIn}><h2>Đăng nhập</h2>
      <label>Tài khoản<input name="login" required autoComplete="username" autoCapitalize="none"/></label>
      <label>Mật khẩu<input name="password" type="password" required autoComplete="current-password"/></label>
      {error&&<p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={pending}>{pending?'Đang đăng nhập…':'Đăng nhập'}<Icon name="arrow"/></button>
    </form></section>
  </main>;
}
function Brand() {
  return <div className="brand"><img className="brand-mark" src="/doto.svg" width="36" height="36" alt=""/><strong>DotoApp</strong></div>;
}
function Drawer({title,close,children}:{title:string;close:()=>void;children:ReactNode}) {
  useEffect(()=>{
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape') close();};
    window.addEventListener('keydown',escape);
    return ()=>window.removeEventListener('keydown',escape);
  },[close]);
  return <div className="scrim" onClick={close}><section className="drawer" role="dialog" aria-modal="true" aria-label={title} onClick={e=>e.stopPropagation()}>
    <header><h2>{title}</h2><button onClick={close} autoFocus aria-label="Đóng">×</button></header>{children}
  </section></div>;
}

function Importer({saved}:{saved:(message:string)=>void}) {
  const [input,setInput]=useState<Record<string,unknown>|null>(null),[preview,setPreview]=useState<{total:number;preview:Row[]}|null>(null);
  const [pending,setPending]=useState(false),[error,setError]=useState('');
  async function read(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data=new FormData(event.currentTarget),file=data.get('file');
    setPending(true);setError('');setPreview(null);setInput(null);
    try {
      if (!(file instanceof File)||file.size>900000) throw new Error('Chọn CSV có dung lượng tối đa 900 KB.');
      const body={platform:data.get('platform'),shop:data.get('shop'),observedAt:vietnamTime(String(data.get('observedAt'))),csv:await file.text()};
      setPreview(await api('/orders/preview',body));
      setInput(body);
    } catch(error) {setError((error as Error).message);}
    finally {setPending(false);}
  }
  async function enqueue() {
    setPending(true);setError('');
    try {
      const job=await api<{id:string;state:string}>('/orders/import',input);
      saved('Tác vụ '+job.id.slice(0,8)+' · '+(status[job.state]??job.state));
    } catch(error){setError((error as Error).message);}
    finally{setPending(false);}
  }
  return <div><p>Chuẩn hóa tệp xuất của sàn về đúng mẫu. Chỉ giữ mã đơn, mã hàng, trạng thái, giờ cập nhật và số lượng.</p>
    <p><a href="/mau-don-hang.csv" download>Tải CSV mẫu</a></p>
    <form onSubmit={read}><fieldset className="form-grid" disabled={pending}>
      <label>Kênh<select name="platform"><option value="TIKTOK_SHOP">TikTok Shop</option><option value="SHOPEE">Shopee</option></select></label>
      <label>Mã cửa hàng<input name="shop" required/></label>
      <label>Giờ xuất (Việt Nam)<input name="observedAt" type="datetime-local" defaultValue={localNow()} required/></label>
      <label>CSV<input name="file" type="file" accept=".csv,text/csv" required/></label>
    </fieldset><button disabled={pending}>Xem trước</button></form>
    {error&&<p className="error" role="alert">{error}</p>}
    {preview&&<section><h3>{preview.total} đơn trong tệp</h3>
      <GridTable rows={preview.preview} columns={[['orderId','Mã đơn'],['state','Trạng thái',r=>pill(r.state)],['updatedAt','Giờ cập nhật'],['lines','Dòng hàng',r=>(r.lines as unknown[]).length]]}/>
      <div className="form-end"><button className="primary" disabled={pending} onClick={()=>void enqueue()}>Xác nhận nhập tệp đã xem</button></div>
    </section>}
  </div>;
}

function Overview({revision,go,write,open}:{revision:number;go:(screen:Screen)=>void;write:boolean;open:()=>void}) {
  const counts=useData<{sku:number;deficits:number;open:number;pending:number;attention:number}>('/dashboard',revision);
  const health=useData<{status:string;version:string}>('/health/ready',revision);
  const metrics:[string,keyof NonNullable<typeof counts.data>,string,Screen][]=[
    ['SKU đang quản lý','sku','box','Sản phẩm'],['SKU thiếu hàng','deficits','target','Kho & Đơn'],
    ['Đơn đang giữ hàng','open','cart','Kho & Đơn'],['Tác vụ cần đối soát','attention','tasks','Tác vụ'],
  ];
  return <>
    <section className="hero"><div><p className="overline"><span className={'dot '+(health.data?'healthy':'')}/>{health.data?'HỆ THỐNG SẴN SÀNG':health.pending?'ĐANG KIỂM TRA':'KẾT NỐI GIÁN ĐOẠN'}</p>
      <h2>Vận hành gian hàng</h2><p>Theo dõi tồn khả dụng và xử lý đơn TikTok Shop, Shopee.</p></div>
      {write&&<button onClick={open}>Nhập đơn CSV <Icon name="arrow"/></button>}</section>
    <div className="metrics">{metrics.map(([label,key,icon,screen])=><button className="metric" key={key} onClick={()=>go(screen)}>
      <span className="metric-icon"><Icon name={icon}/></span><span>{label}</span>
      <strong>{value(counts.data?.[key])}</strong><span className="metric-link">Xem chi tiết <Icon name="arrow"/></span></button>)}</div>
    {counts.error&&<p className="error">{counts.error}</p>}
    <List endpoint="/jobs" columns={jobColumns} revision={revision} title="Tác vụ gần đây" extras={<button onClick={()=>go('Tác vụ')}>Mở tác vụ</button>}/>
  </>;
}

function Freshness({revision}:{revision:number}) {
  const state=useData<Row[]>('/orders/freshness',revision);
  return <section className="panel"><header className="panel-head"><h2>Độ mới dữ liệu sàn</h2></header>
    {state.error?<p className="error inset">{state.error}</p>:<GridTable rows={state.data??[]} columns={[
      ['platform','Kênh'],['shop','Cửa hàng'],['max_updated_at','Mốc đơn gần nhất'],['last_observed_at','Lần xuất tệp'],
      ['fresh','Độ mới',r=>Date.now()-Date.parse(String(r.last_observed_at))>86_400_000?<span className="pill bad">Quá 24 giờ</span>:<span className="pill good">Trong 24 giờ</span>],
    ]} empty={state.pending?'Đang tải…':'Chưa nhận tệp đơn của cửa hàng'}/>}
  </section>;
}

const dateInput=(key:string,label:string):Field=>({key,label,type:'date',value:localNow()});
const kind:Partial<Record<Screen,string>>={ 'Chiến dịch':'CAMPAIGN','Lợi nhuận':'PROFIT','Quảng cáo':'ADS',SEO:'SEO','Nội dung':'CONTENT' };
const descriptions:Partial<Record<Screen,string>>={
  'Sản phẩm':'Xem sản phẩm đã đọc từ các shop và quản lý SKU chuẩn.',
  'Kho & Đơn':'Kiểm kê, phân bổ, nhập đơn và nhận hàng hoàn.',
  'Chiến dịch':'Tính lãi dự kiến, duyệt giữ hàng và bàn giao Flash Sale.',
  'Lợi nhuận':'Tính theo đồng Việt Nam và theo dõi trạng thái đối soát.',
  'Quảng cáo':'Đối chiếu ngân sách theo các ngưỡng và bằng chứng đã nhập.',
  SEO:'Lưu nội dung trước, sau và dữ kiện đã kiểm tra.',
  'Nội dung':'Chuẩn bị, duyệt và xuất bản thảo để bàn giao theo kênh.',
};

function Desk({member,signOut}:{member:Member;signOut:()=>void}) {
  const [route,setRoute]=useState(goPath),[revision,bump]=useState(0);
  const [notice,setNotice]=useState(''),[drawer,setDrawer]=useState<{title:string;content:ReactNode}|null>(null);
  const [selectedProducts,setSelectedProducts]=useState<Row[]>([]);
  const [orderInbox,setOrderInbox]=useState<OrderInbox>({unread:0,items:[]});
  const [inboxOpen,setInboxOpen]=useState(false);
  const admin=member.role==='ADMIN',write=member.role!=='VIEWER';
  const screen=(Object.keys(screenPaths) as Screen[]).find(name=>route===screenPaths[name]||route.startsWith(screenPaths[name]+'/'))??'Tổng quan';
  const consoleName=screen==='n8n'?'n8n':screen==='OpenClaw'?'openclaw':undefined;
  const desktop='__TAURI_INTERNALS__' in window;
  const canSync=desktop&&write;
  useEffect(()=>{
    // The ingress serves the full n8n and OpenClaw interfaces under these paths.
    if(consoleName&&admin&&!desktop) window.location.assign(automationEntry(screen));
  },[consoleName,admin,desktop,screen]);
  const productView=(Object.keys(productTabs) as (keyof typeof productTabs)[]).find(tab=>productTabs[tab]===route)??'Sản phẩm từ shop';
  const selectedOrder=orderPage(route);
  const stockView=selectedOrder?'Đơn từ sàn':(Object.keys(stockTabs) as (keyof typeof stockTabs)[]).find(tab=>stockTabs[tab]===route)??'Tồn kho';
  const catalog=productPage(route);
  const deviceSharing=useDeviceSharing(admin);
  const backup=usePostgresBackup(admin,revision);
  const backupCount=backup.data?.alerts.length??0;
  const refresh=()=>bump(x=>x+1);
  const close=()=>setDrawer(null);
  const go:Navigate=(to,replace=false)=>{
    if(to===route) return;
    const href=pageHref(to);
    if(replace) window.history.replaceState(null,'',href);
    else window.history.pushState(null,'',href);
    setRoute(to);setNotice('');setDrawer(null);window.scrollTo(0,0);
  };
  const setScreen=(name:Screen)=>go(screenPaths[name]);
  const saved=(message='Đã lưu dữ liệu.')=>{close();setNotice(message);refresh();};
  const open=(title:string,content:ReactNode)=>setDrawer({title,content});
  const openOrder=(row:Row)=>go(orderPath(row));
  const refreshInbox=()=>void api<OrderInbox>('/order-notices').then(setOrderInbox).catch(()=>undefined);
  useEffect(()=>{
    if(goPath()==='/') {
      window.history.replaceState(null,'',pageHref(screenPaths['Tổng quan']));
      setRoute(screenPaths['Tổng quan']);
    }
    const changed=()=>{setRoute(goPath());setNotice('');setDrawer(null);};
    window.addEventListener('popstate',changed);
    return ()=>window.removeEventListener('popstate',changed);
  },[]);
  useEffect(()=>{
    refreshInbox();
    const timer=window.setInterval(()=>{if(!document.hidden)refreshInbox();},15000);
    const onVisible=()=>{if(!document.hidden)refreshInbox();};
    document.addEventListener('visibilitychange',onVisible);
    return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',onVisible);};
  },[]);
  const productKey=(row:Row)=>JSON.stringify([row.platform,row.shop,row.product]);
  function toggleProduct(row:Row) {
    setSelectedProducts(selected=>selected.some(item=>productKey(item)===productKey(row))?
      selected.filter(item=>productKey(item)!==productKey(row)):[...selected,row]);
  }
  function createGroup(rows=selectedProducts) {
    const products=rows.map(listingKey);
    open('Liên kết cùng sản phẩm giữa các shop', <>
      <p>Chọn sản phẩm có cùng tiêu đề. Ánh xạ biến thể vẫn cần mã biến thể chính xác trên từng sàn.</p>
      <GridTable rows={rows} columns={marketProductColumns.filter(([key])=>['name','platform','shop','available','price'].includes(key))}/>
      <RecordForm endpoint="/marketplace/product-groups" fields={[{key:'name',label:'Tên nhóm',value:String(rows[0]?.name??'').slice(0,125)},
        {key:'sku',label:'SKU chuẩn để đối chiếu',optional:true}]} prepare={body=>({name:body.name,...(String(body.sku??'').trim()?{sku:body.sku}:{}),products})}
        onSaved={()=>{setSelectedProducts([]);saved('Đã tạo nhóm sản phẩm.');}} label="Lưu nhóm"/>
    </>);
  }
  function archiveDraft(draft:CatalogDraft,version:number) {
    open('Xóa bản nháp sản phẩm',<>
      <p>Xóa bản nháp <strong>{draft.title}</strong> khỏi danh sách DotoApp.</p>
      <RecordForm fields={[]} endpoint="/marketplace/product-drafts/archive" locked={{id:draft.id,version}}
        label="Xác nhận xóa bản nháp" onSaved={()=>{go(productTabs['Bản nháp nhiều sàn'],true);saved('Đã xóa bản nháp khỏi danh sách.');}}/>
    </>);
  }
  const form=(title:string,endpoint:string,fields:Field[],locked:Row={})=>open(title,
    <RecordForm endpoint={endpoint} fields={fields} locked={locked} onSaved={()=>saved()}/>);
  const importer=()=>open('Nhập đơn từ CSV',<Importer saved={saved}/>);
  const transfer=()=>open('Tạo phiếu chuyển phân bổ',<RecordForm endpoint="/stock/transfers" fields={[
    {key:'sku',label:'SKU chuẩn'},{...platformField,key:'from',label:'Kênh nguồn'},{key:'fromShop',label:'Cửa hàng nguồn'},
    {...platformField,key:'to',label:'Kênh đích'},{key:'toShop',label:'Cửa hàng đích'},
    {key:'quantity',label:'Số lượng chuyển',type:'number'},evidenceField,
  ]} onSaved={()=>saved()} prepare={body=>({
    sku:body.sku,source:{platform:body.from,shop:body.fromShop},destination:{platform:body.to,shop:body.toShop},
    quantity:body.quantity,evidence:body.evidence,
  })}/>);
  function transferActions(row:Row) {
    if (row.state!=='SOURCE_PENDING'&&row.state!=='IN_TRANSFER') return null;
    const options:[string,string][]=row.state==='SOURCE_PENDING'
      ?[['SOURCE_CONFIRMED','Đã xác minh sàn giảm ở nguồn'],['SOURCE_UNCHANGED','Đã xác minh nguồn chưa giảm, hủy phiếu']]
      :[['DESTINATION_CONFIRMED','Đã xác minh sàn tăng ở đích']];
    options.push(['UNCERTAIN','Kết quả chưa rõ, giữ nguyên số lượng']);
    return <button onClick={()=>form('Xác minh chuyển phân bổ','/stock/transfers/'+row.id,[
      {key:'action',label:'Kết quả xác minh',options},evidenceField,
    ])}>Xác minh</button>;
  }
  const setup=proposalForms[screen];
  const applyMessage=async()=>{try{await api('/auth/logout',{});signOut();}catch(error){setNotice((error as Error).message);}};
  function inventoryActions(row:Row) {
    if (!write||row.virtual) return null;
    return <div className="row-actions"><button onClick={()=>form('Kiểm kê '+row.sku,'/stock/count',[
      {key:'onHand',label:'Tồn thực tế',type:'number',value:String(row.on_hand)},
      {key:'safety',label:'Tồn an toàn',type:'number',value:String(row.safety)},
      {key:'reason',label:'Lý do và chứng từ',type:'textarea'},
    ],{sku:row.sku,version:row.version})}>Kiểm kê</button>
    {admin&&<button onClick={()=>form('Ghi nhận phân bổ '+row.sku,'/stock/allocate',[
      platformField,shopField,{key:'quantity',label:'Mức phân bổ xác nhận trên sàn',type:'number'},
      dateInput('observedAt','Giờ xác nhận (Việt Nam)'),evidenceField,
    ],{sku:row.sku,version:row.version})}>Phân bổ</button>}</div>;
  }
  function reviewProposal(row:Row) {
    const details=row.input as Row;
    const result=row.result as Row;
    const download=()=>{
      const url=URL.createObjectURL(new Blob([JSON.stringify({id:row.id,state:row.state,input:details,result},null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='dotoapp-'+row.id+'.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
    open('Chi tiết '+(proposalLabels[String(row.kind)]??'đề xuất'),<>
      <dl className="details">{Object.entries({...details,...result}).map(([key,detail])=><div key={key}><dt>{detailLabels[key]??key}</dt><dd>{value(detail)}</dd></div>)}</dl>
      {row.state==='APPROVED_FOR_HANDOFF'&&<button onClick={download}>Tải hồ sơ bàn giao</button>}
      {admin&&row.state==='DRAFT'&&<RecordForm endpoint={'/proposals/'+row.id+'/review'}
        fields={[{key:'decision',label:'Quyết định',options:[['APPROVE','Duyệt bàn giao'],['CANCEL','Hủy bản nháp']]},evidenceField]}
        onSaved={()=>saved()}/>}
      {admin&&row.kind==='CAMPAIGN'&&row.state==='APPROVED_FOR_HANDOFF'&&<RecordForm endpoint={'/proposals/'+row.id+'/finish'}
        fields={[{key:'confirmedUnsold',label:'Đã đối soát xác nhận chưa bán từ chiến dịch',type:'check'},evidenceField]}
        onSaved={()=>saved()} label="Bỏ giữ hàng"/>}
    </>);
  }
  return <div className="shell">
    <aside className="sidebar"><Brand/>{groups.map(group=><nav key={group.label} aria-label={group.label}>
      <p>{group.label}</p>{group.items.filter(([name])=>{
        if (name==='n8n'||name==='OpenClaw') return admin&&!desktop;
        return admin||!['Màn hình USB','Kết nối không dây','Phát nhạc','Tự động hóa'].includes(name);
      }).map(([name,icon])=>name==='n8n'||name==='OpenClaw'?
        // Full n8n and OpenClaw interfaces, served by the ingress outside this app.
        <a key={name} href={automationEntry(name)}><Icon name={icon}/>{name}</a>:
        <PageLink key={name} to={screenPaths[name]} go={go}
        className={screen===name?'selected':''} current={screen===name}><Icon name={icon}/>{name}</PageLink>)}
    </nav>)}<footer className="sidebar-footer"><span className="avatar">{member.login.slice(0,2).toUpperCase()}</span>
      <div><strong>{member.login}</strong><small>{{ADMIN:'Quản trị',OPERATOR:'Vận hành',VIEWER:'Chỉ đọc'}[member.role]}</small></div>
      <button onClick={()=>void applyMessage()} aria-label="Đăng xuất" title="Đăng xuất">↗</button></footer></aside>
    <main className="stage"><header className="topbar"><span>DotoApp <span aria-hidden="true">/</span> {screen}</span>
      <div className="row-actions">
        {admin&&(backupCount>0||backup.error)&&<button className="backup-alert" aria-live="polite" onClick={()=>{
          setScreen('Hạ tầng');window.setTimeout(()=>document.getElementById('postgres-backup')?.scrollIntoView(),50);
        }}>Cảnh báo sao lưu{backupCount?' ('+backupCount+')':''}</button>}
        <button aria-live="polite" onClick={()=>{setInboxOpen(true);refreshInbox();}}>
        Thông báo{orderInbox.unread?` (${orderInbox.unread})`:''}</button>
      <button onClick={refresh} aria-label="Tải lại dữ liệu">↻ &nbsp;Làm mới</button></div></header>
      <div className={consoleName?'container automation-container':screen==='Ghép khung sản phẩm'?'container studio-container':'container'}>{!catalog&&<header className="page-title"><div><h1>{screen}</h1>{descriptions[screen]&&<p>{descriptions[screen]}</p>}</div>
        {write&&screen==='Sản phẩm'&&<div className="row-actions">
          {admin&&<PageLink className="button-link primary" to={newProductPath} go={go}>+ Thêm sản phẩm nhiều sàn</PageLink>}
          <button onClick={()=>form('Thêm sản phẩm','/stock',productFields)}>+ Thêm SKU</button>
        </div>}
        {canSync&&screen==='Kho & Đơn'&&<button className="primary" onClick={importer}>Nhập đơn CSV</button>}
        {write&&setup&&<button className="primary" onClick={()=>form('Tạo '+screen.toLowerCase(),setup.endpoint,setup.fields)}>+ Tạo bản ghi</button>}
      </header>}
      {notice&&<p className="notice" role="status">{notice}</p>}
      {screen==='Tổng quan'&&<Overview revision={revision} go={setScreen} write={canSync} open={importer}/>}
      {catalog&&<Suspense fallback={<p>Đang mở trang sản phẩm…</p>}><CatalogPage key={route} page={catalog} go={go} revision={revision}
        admin={admin} canSync={canSync} link={createGroup} archive={archiveDraft}/></Suspense>}
      {screen==='Sản phẩm'&&!catalog&&<>
        <nav className="tabs" aria-label="Trang sản phẩm">{Object.entries(productTabs).filter(([tab])=>admin||tab!=='Bản nháp nhiều sàn').map(([tab,to])=>
          <PageLink className={'button-link '+(productView===tab?'active':'')} key={tab} to={to} go={go} current={productView===tab}>{tab}</PageLink>)}</nav>
        {productView==='Sản phẩm từ shop'?<List endpoint="/marketplace/products" columns={marketProductColumns}
          revision={revision} title="Sản phẩm đã đọc từ shop" search filters={[...Object.entries(marketPlatform),['BOTH','Có trên cả hai sàn']]}
          actions={row=><div className="row-actions">
            <PageLink className="button-link" to={listingPath(row)} go={go}>Xem chi tiết</PageLink>
            {admin&&!row.group_id&&<label><input type="checkbox" aria-label={'Chọn sản phẩm '+String(row.product)+' của '+String(row.shop)}
              checked={selectedProducts.some(item=>productKey(item)===productKey(row))} onChange={()=>toggleProduct(row)}/></label>}
          </div>}
          extras={admin&&<button onClick={()=>createGroup()} disabled={selectedProducts.length<2}>Tạo nhóm ({selectedProducts.length})</button>}/>:
          productView==='Bản nháp nhiều sàn'?admin?<List endpoint="/marketplace/product-drafts" columns={draftColumns} revision={revision}
            title="Bản nháp sản phẩm nhiều sàn" actions={row=><PageLink className="button-link" to={draftPath(row.id)} go={go}>Xem chi tiết</PageLink>}/>:
            <p className="error" role="alert">Bản nháp sản phẩm cần quyền quản trị.</p>:<>
        <List endpoint="/stock" columns={[...stockColumns.slice(0,3),['unit','Đơn vị'],['virtual','Loại',r=>r.virtual?'Combo':'SKU vật lý'],['cost','Giá vốn (₫)']]}
          revision={revision} title="Danh mục SKU" search/>
        <List endpoint="/mappings" columns={[['platform','Sàn'],['shop','Shop'],['product','Mã sản phẩm'],['variant','Mã biến thể'],['sku','SKU'],['warehouse','Kho']]}
          revision={revision} title="Ánh xạ biến thể" extras={write&&<button onClick={()=>form('Thêm ánh xạ','/mappings',mappingFields)}>+ Ánh xạ</button>}/>
        </>}
      </>}
      {screen==='Kho & Đơn'&&<>
        <nav className="tabs" aria-label="Trang kho và đơn">{Object.entries(stockTabs).filter(([tab])=>(admin||tab!=='Shop')&&(write||tab!=='Pilot dữ liệu sàn')).map(([tab,to])=>
          <PageLink className={'button-link '+(stockView===tab?'active':'')} key={tab} to={to} go={go} current={stockView===tab}>{tab}</PageLink>)}</nav>
        {stockView==='Tồn kho'?<List key="stock" endpoint="/stock" title="Sổ tồn" columns={stockColumns} revision={revision} search
          filters={[[ 'DEFICIT','Thiếu hàng' ]]} actions={write?inventoryActions:undefined}/>:
          stockView==='Shop'?(admin?<ShopBrowser interactive={desktop}/>:<p className="error" role="alert">Trang Shop cần quyền quản trị.</p>):stockView==='Đơn từ sàn'?
          selectedOrder?<OrderTimeline key={route} row={selectedOrder} write={write} canSync={canSync}/>:
            <MarketOrders revision={revision} openOrder={openOrder} write={canSync} onImported={refresh}/>:
          stockView==='Pilot dữ liệu sàn'?(write?<ShopPilot interactive={canSync}/>:<p className="error" role="alert">Trang này cần quyền vận hành.</p>):
          stockView==='Chuyển phân bổ'?<List key="transfer" endpoint="/stock/transfers" title="Phiếu chuyển phân bổ" revision={revision}
            columns={transferColumns} extras={admin&&<button onClick={transfer}>+ Tạo phiếu</button>} actions={admin?transferActions:undefined}/>:
          <><List key="orders" endpoint="/orders" title="Đơn đã nhập" columns={orderColumns} revision={revision} search
            filters={['OPEN','SHIPPED','CANCELLED'].map(state=>[state,status[state]!])}
            actions={r=><div className="row-actions"><button onClick={()=>openOrder(r)}>Chi tiết đơn</button>
              {write&&r.state==='SHIPPED'&&!r.returned_at&&<button onClick={()=>form('Nhận đủ hàng hoàn','/orders/return',[evidenceField],
                {platform:r.platform,shop:r.shop,orderId:r.order_id})}>Nhận hoàn</button>}</div>}/>
          <Freshness revision={revision}/></>}
      </>}
      {setup&&<List key={screen} endpoint={'/proposals?kind='+kind[screen]} title={'Hồ sơ '+screen.toLowerCase()} columns={proposalColumns} revision={revision}
        actions={row=><button onClick={()=>reviewProposal(row)}>Chi tiết</button>}/>}
      {(screen==='Chiến dịch'||screen==='Quảng cáo')&&<Suspense fallback={<p role="status">Đang tải báo cáo sàn…</p>}>
        <ShopReportPanel key={screen} kind={screen==='Chiến dịch'?'FLASH_SALE':'ADS'} interactive={canSync} revision={revision}/>
      </Suspense>}
      {screen==='Chiến dịch'&&<List endpoint="/marketplace/vouchers" title="Voucher đã đọc từ Shopee" revision={revision}
        columns={[[ 'name','Tên voucher' ],['voucher','Mã trên sàn'],['shop','Shop'],['status','Trạng thái'],['observed_at','Đọc lúc']]}/>}
      {screen==='Tác vụ'&&<List endpoint="/jobs" title="Hàng đợi nhập dữ liệu" columns={jobColumns} revision={revision}
        filters={['READY','RUNNING','SUCCEEDED','NEEDS_RECONCILIATION','FAILED'].map(state=>[state,status[state]!])}
        actions={admin&&canSync?r=>r.state==='NEEDS_RECONCILIATION'?<button onClick={()=>form('Ghi nhận đối soát','/jobs/'+r.id+'/resolve',[
          {key:'resolution',label:'Xử lý',options:[['RETRY','Đã xử lý nguyên nhân, thử lại'],['DISCARD','Loại tệp sau khi đối soát']]},evidenceField,
        ])}>Đối soát</button>:null:undefined}/>}
      {screen==='Tài khoản'&&<section className="panel inset"><h2>Phiên hiện tại</h2>
        <p>{member.login} · {{ADMIN:'Quản trị',OPERATOR:'Vận hành',VIEWER:'Chỉ đọc'}[member.role]}</p>
        {!('__TAURI_INTERNALS__' in window)&&<PasswordForm changed={signOut}/>}
        <button onClick={()=>void applyMessage()}>Đăng xuất</button></section>}
      {screen==='Tệp'&&<FileStation revision={revision} admin={admin}/>}
      {screen==='Màn hình USB'&&admin&&<UsbScreens sharing={deviceSharing}/>}
      {screen==='Kết nối không dây'&&admin&&<Wireless/>}
      {screen==='Phát nhạc'&&admin&&<HostMedia/>}
      {screen==='Ghép khung sản phẩm'&&<Suspense fallback={<p role="status">Đang mở bộ ghép khung…</p>}>
        <ProductFrameStudio key={member.login} account={member.login} desktop={desktop}/>
      </Suspense>}
      {screen==='Tự động hóa'&&(admin?<Integrations go={desktop?undefined:go}/>:<p role="alert">Trang này cần quyền quản trị.</p>)}
      {consoleName&&(admin&&!desktop?<p role="status">Đang mở giao diện đầy đủ… <a href={automationEntry(screen)}>Mở {screen}</a></p>:
        <p role="alert">Giao diện này dành cho quản trị trên DoToApp web.</p>)}
      {screen==='Hạ tầng'&&<><Infrastructure revision={revision}/>{admin&&<>
        <PageLink className="button-link" to={screenPaths['Tự động hóa']} go={go}>Quản lý n8n và OpenClaw</PageLink>
        <DatabaseTopology/>
        <PostgresBackup {...backup} refresh={refresh}/>
        <HostHardware/>
        <HostServices revision={revision}/>
        <List endpoint="/providers" revision={revision} title="Hồ sơ nhà cung cấp AI"
          columns={[['id','Mã hồ sơ'],['config','Nhà cung cấp',r=>value((r.config as Row).provider)],['status','Trạng thái',r=>value((r.config as Row).status)],['updated_at','Cập nhật']]}
          extras={<button onClick={()=>form('Cập nhật hồ sơ nhà cung cấp','/providers',providerFields)}>+ Hồ sơ AI</button>}/>
        <List endpoint="/audit" revision={revision} title="Nhật ký thao tác"
          columns={[['recorded_at','Thời gian'],['actor','Người thực hiện'],['action','Sự kiện'],['subject','Đối tượng']]}/>
      </>}</>}
      </div></main>{drawer&&<Drawer title={drawer.title} close={close}>{drawer.content}</Drawer>}
    {inboxOpen&&<Drawer title="Thông báo đơn hàng" close={()=>setInboxOpen(false)}>
      <NoticeInbox inbox={orderInbox} refresh={refreshInbox}/>
    </Drawer>}
  </div>;
}

function PasswordForm({changed}:{changed:()=>void}) {
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function update(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value=new FormData(event.currentTarget);
    if (value.get('password')!==value.get('confirm')) {setError('Hai lần nhập mật khẩu mới chưa khớp.');return;}
    setBusy(true);setError('');
    try {await api('/auth/password',{current:value.get('current'),password:value.get('password')});changed();}
    catch(failure) {setError((failure as Error).message);}
    finally {setBusy(false);}
  }
  return <form className="ops-password" onSubmit={update}>
    <h3>Đổi mật khẩu</h3>
    <fieldset className="form-grid" disabled={busy}>
      <label>Mật khẩu hiện tại<input type="password" name="current" autoComplete="current-password" required/></label>
      <label>Mật khẩu mới (ít nhất 14 ký tự)<input type="password" name="password" autoComplete="new-password" minLength={14} required/></label>
      <label>Nhập lại mật khẩu mới<input type="password" name="confirm" autoComplete="new-password" minLength={14} required/></label>
    </fieldset>
    {error&&<p className="error" role="alert">{error}</p>}
    <button className="primary" disabled={busy}>Đổi mật khẩu và đăng nhập lại</button>
  </form>;
}
const detailLabels:Record<string,string>={netRevenue:'Doanh thu thuần',contribution:'Lợi nhuận đóng góp',
  beforeAds:'Lợi nhuận trước quảng cáo',afterFixed:'Lợi nhuận sau chi phí cố định',breakEvenRoas:'ROAS hòa vốn',
  perUnit:'Lãi dự kiến trên một đơn vị',reasons:'Lý do',copy:'Nội dung',brief:'Yêu cầu',verifiedFacts:'Dữ kiện đã xác minh'};
function Infrastructure({revision}:{revision:number}) {
  const health=useData<Row>('/health/ready',revision);
  return <section className="panel inset"><h2>Kết nối hệ thống</h2>
    {health.error?<p className="error">{health.error}</p>:<p>{health.data?pill(health.data.status):'Đang kiểm tra…'}</p>}
    <p>Phiên bản <code>{value(health.data?.version)}</code></p>
    <p>Chế độ TikTok Shop và Shopee <strong>Nhập tệp thủ công</strong></p></section>;
}
export function Workspace() {
  const [user,setUser]=useState<Member|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    api<Member>('/auth/me',undefined,controller.signal).then(setUser).catch(reason=>{
      if (!controller.signal.aborted&&(!(reason instanceof ApiError)||reason.status!==401)) setError(reason.message);
    }).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[]);
  if (loading) return <main className="loading"><Brand/><p>Đang kết nối…</p></main>;
  return user?<Desk member={user} signOut={()=>{setUser(null);setError('');}}/>:<SignIn onSignIn={setUser} initial={error}/>;
}
