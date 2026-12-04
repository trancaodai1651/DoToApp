import type {
  AutomationJob,
  AutomationJobKind,
  ChannelListing,
  CommerceChannel,
  ProductItem,
  StockSyncEvent,
} from '../../shared/types';

/**
 * Engine đồng bộ sản phẩm & tồn kho đa sàn.
 *
 * Toàn bộ hàm trong file này là HÀM THUẦN theo nghĩa: chỉ đọc/ghi trên đối tượng `SyncState`
 * được truyền vào và không có I/O. Việc lưu state, chạy job và gọi trình duyệt nằm ở nơi khác.
 *
 * Nguyên tắc:
 * - Nguồn sự thật tồn kho là `ProductItem.stockOnHand` trong kho nội bộ.
 * - Số lượng hiển thị trên sàn = floor(onHand × allocationPercent / 100), không âm.
 * - Job `sync_stock` KHÔNG mang số lượng cố định: khi chạy, executor đọc lại state mới nhất.
 *   Nhờ vậy job cũ chạy sau job mới không thể ghi đè số lượng cũ, và job trùng là vô hại.
 * - Không xếp job trùng: nếu đã có job `queued`/`needs_human` cho cùng listing và kind thì bỏ qua.
 */

export const COMMERCE_CHANNELS: CommerceChannel[] = ['shopee', 'tiktok_shop'];

const CHANNEL_ACCOUNT: Record<CommerceChannel, AutomationJob['account']> = {
  shopee: 'shopee',
  tiktok_shop: 'tiktok_shop',
};

const MAX_STOCK_EVENTS = 200;

export interface SyncState {
  products: ProductItem[];
  listings: ChannelListing[];
  jobs: AutomationJob[];
  stockEvents: StockSyncEvent[];
}

export type NewId = (prefix: string) => string;

export interface JobDraft {
  kind: AutomationJobKind;
  listingId: string;
  productId: string;
  channel: CommerceChannel;
  payload?: Record<string, unknown>;
  label: string;
}

export function computeAvailableQuantity(onHand: number, allocationPercent: number): number {
  const pct = Math.min(100, Math.max(0, allocationPercent));
  const stock = Math.max(0, onHand);
  return Math.max(0, Math.floor((stock * pct) / 100));
}

export function listingIdFor(productId: string, channel: CommerceChannel): string {
  return `lst-${productId}-${channel}`;
}

export function listingsForProduct(state: SyncState, productId: string): ChannelListing[] {
  return state.listings.filter((l) => l.productId === productId);
}

/** Job đang chờ (chưa chạy, hoặc đang chờ người dùng xác minh). */
function hasPendingJob(state: SyncState, listingId: string, kind: AutomationJobKind): boolean {
  return state.jobs.some(
    (j) =>
      j.kind === kind &&
      (j.status === 'queued' || j.status === 'needs_human') &&
      j.payload.listingId === listingId
  );
}

function hasRunningJob(state: SyncState, listingId: string, kind: AutomationJobKind): boolean {
  return state.jobs.some(
    (j) => j.kind === kind && j.status === 'running' && j.payload.listingId === listingId
  );
}

/** Tạo bản ghi listing `not_listed` còn thiếu cho mỗi sàn thương mại điện tử. */
export function ensureListingsForProduct(state: SyncState, product: ProductItem): ChannelListing[] {
  const created: ChannelListing[] = [];
  for (const channel of COMMERCE_CHANNELS) {
    const id = listingIdFor(product.id, channel);
    if (state.listings.some((l) => l.id === id)) continue;
    const listing: ChannelListing = {
      id,
      productId: product.id,
      sku: product.sku,
      channel,
      status: 'not_listed',
      allocationPercent: 100,
      lastPushedQuantity: null,
    };
    state.listings.push(listing);
    created.push(listing);
  }
  return created;
}

export function enqueueJob(state: SyncState, draft: JobDraft, now: string, newId: NewId): AutomationJob {
  const job: AutomationJob = {
    id: newId('job'),
    kind: draft.kind,
    account: CHANNEL_ACCOUNT[draft.channel],
    refId: draft.productId,
    label: draft.label,
    payload: { listingId: draft.listingId, productId: draft.productId, ...(draft.payload ?? {}) },
    status: 'queued',
    attempts: 0,
    maxAttempts: 3,
    logs: [`[${now}] Xếp hàng: ${draft.label}`],
    createdAt: now,
    updatedAt: now,
  };
  state.jobs.unshift(job);
  return job;
}

/**
 * Lên kế hoạch đưa một sản phẩm lên các sàn:
 * - listing `not_listed` → job `add_product` (nếu chưa có job chờ)
 * - listing `listed` → job `update_product` để đồng bộ tên/giá/mô tả
 * Trả về các job vừa tạo.
 */
export function planProductSync(
  state: SyncState,
  product: ProductItem,
  now: string,
  newId: NewId
): AutomationJob[] {
  ensureListingsForProduct(state, product);
  const created: AutomationJob[] = [];

  for (const listing of listingsForProduct(state, product.id)) {
    const kind: AutomationJobKind = listing.status === 'listed' ? 'update_product' : 'add_product';
    if (hasPendingJob(state, listing.id, kind)) continue;
    created.push(
      enqueueJob(
        state,
        {
          kind,
          listingId: listing.id,
          productId: product.id,
          channel: listing.channel,
          label: `${kind === 'add_product' ? 'Thêm' : 'Cập nhật'} "${product.name}" trên ${listing.channel === 'shopee' ? 'Shopee' : 'TikTok Shop'}`,
        },
        now,
        newId
      )
    );
  }
  return created;
}

/**
 * Thay đổi tồn kho (nhập/xuất thủ công hoặc bán trên một sàn) rồi đưa số lượng mới
 * lên mọi sàn đã có sản phẩm. Trả về sự kiện để ghi log.
 */
export function applyStockDelta(
  state: SyncState,
  productId: string,
  delta: number,
  reason: StockSyncEvent['reason'],
  now: string,
  newId: NewId,
  sourceChannel?: CommerceChannel
): StockSyncEvent {
  const product = state.products.find((p) => p.id === productId);
  if (!product) {
    throw new Error(`Không tìm thấy sản phẩm ${productId}`);
  }

  product.stockOnHand = Math.max(0, Math.round(product.stockOnHand + delta));

  const affected: StockSyncEvent['affected'] = [];
  for (const channel of COMMERCE_CHANNELS) {
    const listing = state.listings.find(
      (l) => l.productId === productId && l.channel === channel
    );
    if (!listing) continue;

    const quantity = computeAvailableQuantity(product.stockOnHand, listing.allocationPercent);
    if (listing.status !== 'listed') {
      affected.push({ channel, quantity, action: 'not_listed' });
      continue;
    }
    if (hasPendingJob(state, listing.id, 'sync_stock')) {
      affected.push({ channel, quantity, action: 'already_queued' });
      continue;
    }
    if (listing.lastPushedQuantity === quantity && !hasRunningJob(state, listing.id, 'sync_stock')) {
      affected.push({ channel, quantity, action: 'unchanged' });
      continue;
    }

    enqueueJob(
      state,
      {
        kind: 'sync_stock',
        listingId: listing.id,
        productId,
        channel,
        label: `Đồng bộ tồn kho "${product.name}" = ${quantity} trên ${channel === 'shopee' ? 'Shopee' : 'TikTok Shop'}`,
      },
      now,
      newId
    );
    affected.push({ channel, quantity, action: 'queued' });
  }

  const event: StockSyncEvent = {
    id: newId('stk'),
    at: now,
    productId,
    sku: product.sku,
    reason,
    sourceChannel,
    delta,
    onHandAfter: product.stockOnHand,
    affected,
  };
  state.stockEvents.unshift(event);
  state.stockEvents.splice(MAX_STOCK_EVENTS);
  return event;
}

/** Cập nhật listing sau khi job thành công. Hàm này không tự gọi trình duyệt. */
export function markJobSucceeded(
  state: SyncState,
  job: AutomationJob,
  result: { quantity?: number; externalListingId?: string },
  now: string
): void {
  const listingId = typeof job.payload.listingId === 'string' ? job.payload.listingId : undefined;
  if (!listingId) return;
  const listing = state.listings.find((l) => l.id === listingId);
  if (!listing) return;

  if (job.kind === 'add_product') {
    listing.status = 'listed';
    listing.externalListingId = result.externalListingId ?? listing.externalListingId;
  }
  if ((job.kind === 'add_product' || job.kind === 'sync_stock') && typeof result.quantity === 'number') {
    listing.lastPushedQuantity = result.quantity;
    listing.lastPushedAt = now;
  }
  listing.lastError = undefined;
}

/** Ghi lỗi vào listing khi job thất bại hẳn (hết số lần thử). */
export function markJobFailed(state: SyncState, job: AutomationJob, error: string): void {
  const listingId = typeof job.payload.listingId === 'string' ? job.payload.listingId : undefined;
  const listing = listingId ? state.listings.find((l) => l.id === listingId) : undefined;
  if (listing) listing.lastError = error;
}
