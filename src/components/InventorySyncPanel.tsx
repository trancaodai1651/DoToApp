import { useState, type FormEvent } from 'react';
import { PackagePlus, RefreshCw } from 'lucide-react';
import type {
  AutomationJob,
  ChannelListing,
  CommerceChannel,
  ProductItem,
  StockSyncEvent,
} from '../../shared/types';
import {
  adjustStockApi,
  createProductApi,
  recordChannelSaleApi,
  setListingAllocationApi,
  type InventorySnapshot,
} from '../api/client';

interface InventorySyncPanelProps {
  live: boolean;
  inventory: InventorySnapshot | null;
  jobs: AutomationJob[];
  onChanged: () => Promise<void>;
}

const CHANNEL_LABEL: Record<CommerceChannel, string> = {
  shopee: 'Shopee',
  tiktok_shop: 'TikTok Shop',
};

const EVENT_REASON: Record<StockSyncEvent['reason'], string> = {
  manual_adjust: 'Nhập/xuất kho',
  channel_sale: 'Bán trên sàn',
  product_created: 'Tạo sản phẩm',
  product_updated: 'Cập nhật sản phẩm',
};

const ACTION_LABEL: Record<StockSyncEvent['affected'][number]['action'], string> = {
  queued: 'đã xếp job',
  already_queued: 'đã có job chờ',
  unchanged: 'không đổi',
  not_listed: 'chưa lên sàn',
};

function listingFor(listings: ChannelListing[], productId: string, channel: CommerceChannel) {
  return listings.find((l) => l.productId === productId && l.channel === channel);
}

function ListingCell({
  listing,
  pendingJob,
  live,
  busy,
  onAllocation,
}: {
  listing?: ChannelListing;
  pendingJob?: AutomationJob;
  live: boolean;
  busy: boolean;
  onAllocation: (listing: ChannelListing, pct: number) => void;
}) {
  if (!listing) return <span className="field-hint">—</span>;
  const listed = listing.status === 'listed';
  return (
    <div className="listing-cell">
      <span className={listed ? 'badge badge-profit' : 'badge badge-neutral'}>
        {listed ? 'Đã lên sàn' : 'Chưa lên sàn'}
      </span>
      {listed && (
        <span className="field-hint">
          Đã đẩy: {listing.lastPushedQuantity ?? '—'}
          {listing.externalListingId ? ` · #${listing.externalListingId}` : ''}
        </span>
      )}
      {pendingJob && <span className="badge badge-info">{pendingJob.status === 'running' ? 'Đang đồng bộ' : 'Đang chờ'}</span>}
      {listing.lastError && <span className="field-hint">Lỗi: {listing.lastError}</span>}
      <label className="field-hint">
        Tỉ lệ hiển thị %
        <input
          className="input-box mono"
          type="number"
          min={0}
          max={100}
          defaultValue={listing.allocationPercent}
          disabled={!live || busy}
          onBlur={(e) => {
            const pct = Number(e.currentTarget.value);
            if (Number.isFinite(pct) && pct !== listing.allocationPercent) onAllocation(listing, pct);
          }}
        />
      </label>
    </div>
  );
}

export function InventorySyncPanel({ live, inventory, jobs, onChanged }: InventorySyncPanelProps) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [adjustDraft, setAdjustDraft] = useState<Record<string, string>>({});
  const [saleDraft, setSaleDraft] = useState<Record<string, { channel: CommerceChannel; qty: string }>>({});
  const [newProduct, setNewProduct] = useState({
    name: '',
    sku: '',
    category: '',
    currentPriceVnd: '',
    cogsVnd: '',
    stockOnHand: '',
    USP: '',
  });

  const run = async (action: () => Promise<unknown>, successText?: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await action();
      if (successText) setNotice({ tone: 'ok', text: successText });
      await onChanged();
    } catch (error) {
      setNotice({ tone: 'error', text: error instanceof Error ? error.message : 'Có lỗi xảy ra' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(
      async () => {
        await createProductApi({
          name: newProduct.name,
          sku: newProduct.sku,
          category: newProduct.category || 'Khác',
          currentPriceVnd: Number(newProduct.currentPriceVnd) || 0,
          cogsVnd: Number(newProduct.cogsVnd) || 0,
          stockOnHand: Number(newProduct.stockOnHand) || 0,
          USP: newProduct.USP,
        });
        setNewProduct({ name: '', sku: '', category: '', currentPriceVnd: '', cogsVnd: '', stockOnHand: '', USP: '' });
      },
      'Đã thêm sản phẩm và xếp job đưa lên Shopee & TikTok Shop'
    );
  };

  const products: ProductItem[] = inventory?.products ?? [];
  const listings = inventory?.listings ?? [];
  const events = inventory?.stockEvents ?? [];
  const pendingFor = (listing?: ChannelListing) =>
    listing
      ? jobs.find(
          (j) =>
            j.payload.listingId === listing.id &&
            (j.status === 'queued' || j.status === 'running' || j.status === 'needs_human')
        )
      : undefined;

  return (
    <div className="page-stack">
      <header className="page-header-row">
        <div>
          <h1 className="page-h1">Kho & Đồng bộ sàn</h1>
          <p className="page-lead">
            Tồn kho nội bộ là nguồn sự thật. Mỗi khi tồn kho hoặc số lượng bán thay đổi, app xếp job đưa số lượng mới
            lên Shopee và TikTok Shop qua trình duyệt đã đăng nhập. Job trùng sẽ được gộp.
          </p>
        </div>
      </header>

      {notice && (
        <div className="toast-banner" role={notice.tone === 'error' ? 'alert' : 'status'}>
          {notice.text}
        </div>
      )}

      <section className="surface-panel">
        <header className="surface-header">
          <div>
            <h2 className="surface-title">Sản phẩm & số lượng trên từng sàn</h2>
            <p className="surface-subtitle">Điều chỉnh kho, ghi nhận đơn bán trên một sàn, hoặc đổi tỉ lệ hiển thị.</p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!live || busy}
            onClick={() => void onChanged()}
          >
            <RefreshCw size={13} /> Làm mới
          </button>
        </header>

        {products.length === 0 ? (
          <p className="field-hint">Chưa có sản phẩm. Thêm sản phẩm bằng form bên dưới.</p>
        ) : (
          <div className="clean-table-wrap">
            <table className="clean-table">
              <thead>
                <tr>
                  <th>Sản phẩm</th>
                  <th>Tồn kho</th>
                  <th>Shopee</th>
                  <th>TikTok Shop</th>
                  <th>Nhập / xuất kho</th>
                  <th>Ghi nhận bán</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => {
                  const draft = adjustDraft[product.id] ?? '';
                  const sale = saleDraft[product.id] ?? { channel: 'shopee' as CommerceChannel, qty: '' };
                  return (
                    <tr key={product.id}>
                      <td>
                        <strong>{product.name}</strong>
                        <div className="field-hint mono">{product.sku}</div>
                      </td>
                      <td className="mono">{product.stockOnHand}</td>
                      {(['shopee', 'tiktok_shop'] as CommerceChannel[]).map((channel) => {
                        const listing = listingFor(listings, product.id, channel);
                        return (
                          <td key={channel}>
                            <ListingCell
                              listing={listing}
                              pendingJob={pendingFor(listing)}
                              live={live}
                              busy={busy}
                              onAllocation={(l, pct) =>
                                void run(() => setListingAllocationApi(l.id, pct), 'Đã cập nhật tỉ lệ hiển thị')
                              }
                            />
                          </td>
                        );
                      })}
                      <td>
                        <div className="inline-row">
                          <input
                            className="input-box mono"
                            type="number"
                            placeholder="+10 / -3"
                            value={draft}
                            disabled={!live || busy}
                            onChange={(e) => setAdjustDraft((prev) => ({ ...prev, [product.id]: e.target.value }))}
                          />
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={!live || busy || !draft || Number(draft) === 0}
                            onClick={() =>
                              void run(async () => {
                                await adjustStockApi(product.id, Math.round(Number(draft)));
                                setAdjustDraft((prev) => ({ ...prev, [product.id]: '' }));
                              }, 'Đã cập nhật tồn kho')
                            }
                          >
                            Áp dụng
                          </button>
                        </div>
                      </td>
                      <td>
                        <div className="inline-row">
                          <select
                            className="select-box"
                            value={sale.channel}
                            disabled={!live || busy}
                            onChange={(e) =>
                              setSaleDraft((prev) => ({
                                ...prev,
                                [product.id]: { ...sale, channel: e.target.value as CommerceChannel },
                              }))
                            }
                          >
                            <option value="shopee">Shopee</option>
                            <option value="tiktok_shop">TikTok Shop</option>
                          </select>
                          <input
                            className="input-box mono"
                            type="number"
                            min={1}
                            placeholder="SL"
                            value={sale.qty}
                            disabled={!live || busy}
                            onChange={(e) =>
                              setSaleDraft((prev) => ({ ...prev, [product.id]: { ...sale, qty: e.target.value } }))
                            }
                          />
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={!live || busy || !sale.qty || Number(sale.qty) <= 0}
                            onClick={() =>
                              void run(async () => {
                                await recordChannelSaleApi(product.id, sale.channel, Math.round(Number(sale.qty)));
                                setSaleDraft((prev) => ({ ...prev, [product.id]: { channel: sale.channel, qty: '' } }));
                              }, `Đã ghi nhận đơn bán trên ${CHANNEL_LABEL[sale.channel]}`)
                            }
                          >
                            Ghi nhận
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="surface-panel">
        <header className="surface-header">
          <div>
            <h2 className="surface-title">Thêm sản phẩm mới</h2>
            <p className="surface-subtitle">
              Sản phẩm được lưu trong kho nội bộ và xếp job thêm lên cả Shopee và TikTok Shop.
            </p>
          </div>
        </header>
        <form className="form-grid" onSubmit={handleCreate}>
          <label className="field-group">
            <span className="field-label">Tên sản phẩm</span>
            <input className="input-box" required value={newProduct.name} onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })} />
          </label>
          <label className="field-group">
            <span className="field-label">SKU</span>
            <input className="input-box mono" required value={newProduct.sku} onChange={(e) => setNewProduct({ ...newProduct, sku: e.target.value })} />
          </label>
          <label className="field-group">
            <span className="field-label">Giá bán (VNĐ)</span>
            <input className="input-box mono" type="number" min={0} value={newProduct.currentPriceVnd} onChange={(e) => setNewProduct({ ...newProduct, currentPriceVnd: e.target.value })} />
          </label>
          <label className="field-group">
            <span className="field-label">Giá vốn (VNĐ)</span>
            <input className="input-box mono" type="number" min={0} value={newProduct.cogsVnd} onChange={(e) => setNewProduct({ ...newProduct, cogsVnd: e.target.value })} />
          </label>
          <label className="field-group">
            <span className="field-label">Tồn kho ban đầu</span>
            <input className="input-box mono" type="number" min={0} value={newProduct.stockOnHand} onChange={(e) => setNewProduct({ ...newProduct, stockOnHand: e.target.value })} />
          </label>
          <label className="field-group">
            <span className="field-label">Danh mục</span>
            <input className="input-box" value={newProduct.category} onChange={(e) => setNewProduct({ ...newProduct, category: e.target.value })} />
          </label>
          <label className="field-group" style={{ gridColumn: '1 / -1' }}>
            <span className="field-label">Mô tả ngắn / điểm bán</span>
            <input className="input-box" value={newProduct.USP} onChange={(e) => setNewProduct({ ...newProduct, USP: e.target.value })} />
          </label>
          <div className="inline-row" style={{ gridColumn: '1 / -1' }}>
            <button type="submit" className="btn btn-primary" disabled={!live || busy}>
              <PackagePlus size={14} /> Thêm & đưa lên sàn
            </button>
          </div>
        </form>
      </section>

      <section className="surface-panel">
        <header className="surface-header">
          <div>
            <h2 className="surface-title">Nhật ký đồng bộ tồn kho</h2>
            <p className="surface-subtitle">{events.length} sự kiện gần nhất</p>
          </div>
        </header>
        {events.length === 0 ? (
          <p className="field-hint">Chưa có thay đổi tồn kho nào.</p>
        ) : (
          <ul className="event-list">
            {events.slice(0, 20).map((event) => (
              <li key={event.id}>
                <span className="mono">{new Date(event.at).toLocaleTimeString('vi-VN')}</span>{' '}
                <strong>{EVENT_REASON[event.reason]}</strong> · {event.sku} · {event.delta > 0 ? '+' : ''}
                {event.delta} → còn {event.onHandAfter}
                <div className="field-hint">
                  {event.affected
                    .map((a) => `${CHANNEL_LABEL[a.channel]}: ${a.quantity} (${ACTION_LABEL[a.action]})`)
                    .join(' · ')}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
