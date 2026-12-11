import { useState,type FormEvent } from 'react';
import type { MarketplaceOrderKey,OrderFulfillment,OrderNote } from '../contracts/marketplace-order.js';
import { api } from './api.js';

const currency=new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:2});
const clock=new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'medium',timeZone:'Asia/Ho_Chi_Minh'});

export function sellerOrderLink(order:MarketplaceOrderKey) {
  if(order.platform!=='TIKTOK_SHOP') return;
  return 'https://seller-vn.tiktok.com/order/detail?'+new URLSearchParams({id:order.order});
}

export function SellerOrderActions({order,data,write}:{order:MarketplaceOrderKey;data:OrderFulfillment;write:boolean}) {
  const seller=sellerOrderLink(order);
  return <div className="row-actions">
    {seller&&data.state==='PENDING_SHIPMENT'&&write&&<a className="button-link primary" href={seller} target="_blank" rel="noreferrer">Sắp xếp vận chuyển trên TikTok</a>}
    {seller&&<a className="button-link" href={seller} target="_blank" rel="noreferrer">Mở đơn trong Seller Center</a>}
    {data.items.length>0&&<button type="button" onClick={()=>window.print()}>In phiếu đóng gói DotoApp</button>}
    {seller&&write&&<details className="order-seller-actions">
      <summary>Thao tác tại Seller Center</summary>
      <ul>
        {data.state==='PENDING_SHIPMENT'&&<>
          <li><a href={seller} target="_blank" rel="noreferrer">Sắp xếp vận chuyển và in</a></li>
          <li><a href={seller} target="_blank" rel="noreferrer">Hủy đơn</a></li>
        </>}
        <li><a href={seller} target="_blank" rel="noreferrer">In giấy tờ của TikTok</a></li>
        <li><a href={seller} target="_blank" rel="noreferrer">Thêm lưu ý trên TikTok</a></li>
        <li><a href={seller} target="_blank" rel="noreferrer">Liên hệ khách hàng</a></li>
      </ul>
    </details>}
  </div>;
}

export function OrderSummaryPanels({order,data}:{order:MarketplaceOrderKey;data:OrderFulfillment}) {
  const summary=data.summary;
  const seller=sellerOrderLink(order);
  const prices=[['Tiền hàng sau giảm giá',summary.itemsTotal],['Phí giao hàng sau giảm giá',summary.shipping],
    ['Tổng tiền đơn',summary.total],['Số tiền hoàn',summary.refunded]] as const;
  return <>
    <section className="panel inset">
      <h3>Thanh toán</h3>
      {summary.payment&&<p>{summary.payment}</p>}
      {prices.some(([,value])=>value!==undefined)?<dl className="order-amounts">{prices.map(([label,amount])=>amount!==undefined&&
        <div key={label}><dt>{label}</dt><dd>{currency.format(Number(amount))}</dd></div>)}</dl>:
        <p>Chưa có số tiền trong dữ liệu đã nhập.</p>}
      {seller&&<a href={seller} target="_blank" rel="noreferrer">Xem chi tiết thanh toán và thu nhập trên TikTok</a>}
    </section>
    {seller&&<section className="panel inset">
      <h3>Khách hàng</h3>
      <a href={seller} target="_blank" rel="noreferrer">Xem thông tin và mở trò chuyện theo quyền trên TikTok</a>
    </section>}
  </>;
}

export function OrderNotes({order,initial,write}:{order:MarketplaceOrderKey;initial:OrderNote[];write:boolean}) {
  const [notes,setNotes]=useState(initial),[note,setNote]=useState(''),[noteId,setNoteId]=useState<string>();
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function save(event:FormEvent) {
    event.preventDefault();
    if(!note.trim()||busy) return;
    const id=noteId??crypto.randomUUID();
    setNoteId(id);setBusy(true);setError('');
    try {
      const saved=await api<OrderNote>('/marketplace/order-fulfillment/notes',{...order,noteId:id,note});
      setNotes(old=>[saved,...old.filter(item=>item.id!==saved.id)].slice(0,50));
      setNote('');setNoteId(undefined);
    } catch(failure) {setError((failure as Error).message);}
    finally {setBusy(false);}
  }
  return <section className="panel inset">
    <h3>Lưu ý nội bộ</h3>
    {write&&<form onSubmit={save}>
      <label>Nội dung lưu ý<textarea value={note} maxLength={500} rows={2} disabled={busy}
        onChange={event=>{setNote(event.target.value);setNoteId(undefined);}}/></label>
      <button type="submit" disabled={busy||!note.trim()}>{busy?'Đang lưu…':'Thêm lưu ý'}</button>
    </form>}
    {error&&<p className="error" role="alert">{error}</p>}
    {notes.length?<ul className="order-notes">{notes.map(item=><li key={item.id}>
      <p>{item.note}</p><small>{item.actor} · {clock.format(new Date(item.createdAt))}</small>
    </li>)}</ul>:<p>Chưa có lưu ý.</p>}
  </section>;
}

export function OrderPackingList({data}:{data:OrderFulfillment}) {
  if(!data.items.length) return null;
  return <section className="order-print" aria-label="Phiếu đóng gói">
    <h1>Phiếu đóng gói DotoApp</h1>
    <p>Mã đơn {data.order_id} · Shop {data.shop}</p>
    {data.shipments.length>0&&<p>Mã vận đơn {data.shipments.map(item=>item.trackingCode).join(', ')}</p>}
    <table><thead><tr><th>Sản phẩm</th><th>Phân loại</th><th>SKU</th><th>Số lượng</th></tr></thead>
      <tbody>{data.items.map((item,index)=><tr key={index}><td>{item.name??'—'}</td><td>{item.variation??'—'}</td>
        <td>{item.sellerSku??item.sku??'—'}</td><td>{item.quantity}</td></tr>)}</tbody></table>
  </section>;
}
