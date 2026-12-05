import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ProductItem } from '../../shared/types';
import {
  applyStockDelta,
  computeAvailableQuantity,
  ensureListingsForProduct,
  listingIdFor,
  markJobSucceeded,
  planProductSync,
  type SyncState,
} from './inventory';

const NOW = '2026-12-04T10:00:00.000Z';

function makeProduct(overrides: Partial<ProductItem> = {}): ProductItem {
  return {
    id: 'p1',
    sku: 'SKU-1',
    name: 'Serum rau má',
    category: 'Skincare',
    imageUrl: '',
    cogsVnd: 50000,
    packagingCostVnd: 5000,
    shippingSubsidyVnd: 0,
    currentPriceVnd: 150000,
    recommendedPriceVnd: 150000,
    USP: '',
    stockOnHand: 10,
    ...overrides,
  };
}

function makeState(product: ProductItem): SyncState {
  return { products: [product], listings: [], jobs: [], stockEvents: [] };
}

function idFactory() {
  let n = 0;
  return (prefix: string) => `${prefix}-${++n}`;
}

/** Đánh dấu cả hai sàn đã lên sản phẩm, để kiểm thử đường đồng bộ tồn kho. */
function listAllChannels(state: SyncState, quantity: number) {
  for (const listing of state.listings) {
    listing.status = 'listed';
    listing.lastPushedQuantity = quantity;
  }
}

describe('computeAvailableQuantity', () => {
  it('nhân theo tỉ lệ phân bổ và làm tròn xuống', () => {
    assert.equal(computeAvailableQuantity(10, 100), 10);
    assert.equal(computeAvailableQuantity(10, 50), 5);
    assert.equal(computeAvailableQuantity(7, 50), 3);
  });

  it('kẹp giá trị âm và vượt 100% về miền hợp lệ', () => {
    assert.equal(computeAvailableQuantity(-4, 100), 0);
    assert.equal(computeAvailableQuantity(10, -20), 0);
    assert.equal(computeAvailableQuantity(10, 250), 10);
  });
});

describe('ensureListingsForProduct / planProductSync', () => {
  it('tạo listing cho từng sàn và xếp job add_product cho cả hai', () => {
    const product = makeProduct();
    const state = makeState(product);
    const jobs = planProductSync(state, product, NOW, idFactory());

    assert.equal(state.listings.length, 2);
    assert.deepEqual(
      state.listings.map((l) => l.id).sort(),
      [listingIdFor('p1', 'shopee'), listingIdFor('p1', 'tiktok_shop')].sort()
    );
    assert.equal(jobs.length, 2);
    assert.ok(jobs.every((j) => j.kind === 'add_product' && j.status === 'queued'));
    assert.deepEqual(
      jobs.map((j) => j.account).sort(),
      ['shopee', 'tiktok_shop']
    );
  });

  it('không xếp trùng job add_product khi đã có job đang chờ', () => {
    const product = makeProduct();
    const state = makeState(product);
    const newId = idFactory();
    planProductSync(state, product, NOW, newId);
    const second = planProductSync(state, product, NOW, newId);
    assert.equal(second.length, 0);
    assert.equal(state.jobs.length, 2);
  });

  it('listing đã lên sàn thì xếp update_product thay vì add_product', () => {
    const product = makeProduct();
    const state = makeState(product);
    ensureListingsForProduct(state, product);
    listAllChannels(state, 10);
    const jobs = planProductSync(state, product, NOW, idFactory());
    assert.equal(jobs.length, 2);
    assert.ok(jobs.every((j) => j.kind === 'update_product'));
  });
});

describe('applyStockDelta', () => {
  it('bán trên một sàn trừ kho và đẩy số lượng mới lên tất cả sàn còn lại', () => {
    const product = makeProduct({ stockOnHand: 10 });
    const state = makeState(product);
    ensureListingsForProduct(state, product);
    listAllChannels(state, 10);

    const event = applyStockDelta(state, 'p1', -3, 'channel_sale', NOW, idFactory(), 'shopee');

    assert.equal(product.stockOnHand, 7);
    assert.equal(event.onHandAfter, 7);
    assert.equal(event.sourceChannel, 'shopee');
    const syncJobs = state.jobs.filter((j) => j.kind === 'sync_stock');
    assert.equal(syncJobs.length, 2, 'cả hai sàn đều phải nhận cập nhật tồn kho');
    assert.deepEqual(
      event.affected.map((a) => a.action),
      ['queued', 'queued']
    );
  });

  it('nhiều thay đổi liên tiếp không tạo job trùng khi job vẫn đang chờ', () => {
    const product = makeProduct({ stockOnHand: 10 });
    const state = makeState(product);
    ensureListingsForProduct(state, product);
    listAllChannels(state, 10);
    const newId = idFactory();

    applyStockDelta(state, 'p1', -1, 'manual_adjust', NOW, newId);
    const second = applyStockDelta(state, 'p1', -1, 'manual_adjust', NOW, newId);

    assert.equal(state.jobs.filter((j) => j.kind === 'sync_stock').length, 2);
    assert.ok(second.affected.every((a) => a.action === 'already_queued'));
  });

  it('không xếp job khi số lượng không đổi so với lần đẩy gần nhất', () => {
    const product = makeProduct({ stockOnHand: 10 });
    const state = makeState(product);
    ensureListingsForProduct(state, product);
    listAllChannels(state, 10);

    const event = applyStockDelta(state, 'p1', 0, 'manual_adjust', NOW, idFactory());
    assert.ok(event.affected.every((a) => a.action === 'unchanged'));
    assert.equal(state.jobs.length, 0);
  });

  it('xếp thêm job khi đang có job chạy dở, vì job đó có thể đã đọc số lượng cũ', () => {
    const product = makeProduct({ stockOnHand: 10 });
    const state = makeState(product);
    ensureListingsForProduct(state, product);
    listAllChannels(state, 10);
    const newId = idFactory();

    applyStockDelta(state, 'p1', -2, 'manual_adjust', NOW, newId);
    for (const job of state.jobs) job.status = 'running';

    applyStockDelta(state, 'p1', -1, 'manual_adjust', NOW, newId);
    const queued = state.jobs.filter((j) => j.status === 'queued' && j.kind === 'sync_stock');
    assert.equal(queued.length, 2, 'mỗi sàn phải có một job mới sau khi job cũ đang chạy');
  });

  it('sàn chưa lên sản phẩm được ghi nhận là not_listed và không xếp job', () => {
    const product = makeProduct({ stockOnHand: 4 });
    const state = makeState(product);
    ensureListingsForProduct(state, product);

    const event = applyStockDelta(state, 'p1', 1, 'manual_adjust', NOW, idFactory());
    assert.ok(event.affected.every((a) => a.action === 'not_listed'));
    assert.equal(state.jobs.length, 0);
  });

  it('phân bổ 50% trên một sàn chỉ đẩy nửa tồn kho', () => {
    const product = makeProduct({ stockOnHand: 10 });
    const state = makeState(product);
    ensureListingsForProduct(state, product);
    listAllChannels(state, 10);
    const shopee = state.listings.find((l) => l.channel === 'shopee');
    assert.ok(shopee);
    shopee.allocationPercent = 50;

    const event = applyStockDelta(state, 'p1', -2, 'manual_adjust', NOW, idFactory());
    const shopeeAction = event.affected.find((a) => a.channel === 'shopee');
    assert.equal(shopeeAction?.quantity, 4);
  });

  it('tồn kho không âm và ném lỗi khi sản phẩm không tồn tại', () => {
    const product = makeProduct({ stockOnHand: 2 });
    const state = makeState(product);
    applyStockDelta(state, 'p1', -10, 'manual_adjust', NOW, idFactory());
    assert.equal(product.stockOnHand, 0);
    assert.throws(() => applyStockDelta(state, 'missing', 1, 'manual_adjust', NOW, idFactory()));
  });
});

describe('markJobSucceeded', () => {
  it('add_product thành công chuyển listing sang listed và ghi số lượng đã đẩy', () => {
    const product = makeProduct({ stockOnHand: 6 });
    const state = makeState(product);
    const [job] = planProductSync(state, product, NOW, idFactory());
    assert.ok(job);

    markJobSucceeded(state, job, { quantity: 6, externalListingId: 'SHP-123' }, NOW);

    const listing = state.listings.find((l) => l.id === job.payload.listingId);
    assert.equal(listing?.status, 'listed');
    assert.equal(listing?.lastPushedQuantity, 6);
    assert.equal(listing?.externalListingId, 'SHP-123');
  });
});
