import { Router, type Request, type Response } from 'express';
import type { BrowserAccountId, CommerceChannel, ProductItem } from '../../shared/types';
import {
  checkSession,
  friendlyError,
  closeLoginWindow,
  getAccountStatuses,
  installBundledChromium,
  isHeadless,
  openLoginWindow,
  resolveBrowserExecutable,
} from '../browser/session';
import { getBrowserAccount } from '../browser/accounts';
import { COMMERCE_CHANNELS, applyStockDelta, planProductSync, type SyncState } from '../sync/inventory';
import { kickQueue, newId, retryAutomationJob } from '../jobs/queue';
import { ensureStoreInitialized, mutateState } from '../store';

/**
 * Các route cho tài khoản trình duyệt, hàng đợi job, sản phẩm và tồn kho đa sàn.
 * Mọi route đều trả JSON. Lỗi nghiệp vụ trả 4xx kèm `error` tiếng Việt để hiển thị trực tiếp trên UI.
 */

function sendError(res: Response, status: number, error: unknown) {
  res.status(status).json({ error: friendlyError(error) });
}

function parseInteger(value: unknown): number | undefined {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : undefined;
}

function isChannel(value: unknown): value is CommerceChannel {
  return typeof value === 'string' && (COMMERCE_CHANNELS as string[]).includes(value);
}

function accountParam(req: Request): BrowserAccountId | undefined {
  const id = String(req.params.id);
  return getBrowserAccount(id) ? (id as BrowserAccountId) : undefined;
}

export function createAutomationRouter(): Router {
  const router = Router();

  // ---------- Tài khoản trình duyệt ----------

  router.get('/browser/accounts', (_req, res) => {
    res.json({
      accounts: getAccountStatuses(),
      browserFound: Boolean(resolveBrowserExecutable()),
      headless: isHeadless(),
    });
  });

  router.post('/browser/accounts/:id/login-window', async (req, res) => {
    const id = accountParam(req);
    if (!id) return sendError(res, 404, 'Không tìm thấy tài khoản');
    try {
      await openLoginWindow(id);
      res.json({ accounts: getAccountStatuses() });
    } catch (error) {
      sendError(
        res,
        500,
        `Không mở được cửa sổ đăng nhập: ${friendlyError(error)}. Kiểm tra Chrome/Edge đã cài và máy có màn hình hiển thị.`
      );
    }
  });

  router.delete('/browser/accounts/:id/login-window', async (req, res) => {
    const id = accountParam(req);
    if (!id) return sendError(res, 404, 'Không tìm thấy tài khoản');
    await closeLoginWindow(id);
    kickQueue();
    res.json({ accounts: getAccountStatuses() });
  });

  router.post('/browser/accounts/:id/check', async (req, res) => {
    const id = accountParam(req);
    if (!id) return sendError(res, 404, 'Không tìm thấy tài khoản');
    await checkSession(id);
    kickQueue();
    res.json({ accounts: getAccountStatuses() });
  });

  router.post('/browser/install-chromium', async (_req, res) => {
    try {
      const message = await installBundledChromium();
      res.json({ ok: true, message });
    } catch (error) {
      sendError(res, 500, error);
    }
  });

  // ---------- Hàng đợi tác vụ ----------

  router.get('/jobs', (_req, res) => {
    const state = ensureStoreInitialized();
    res.json({ jobs: state.jobs.slice(0, 200) });
  });

  router.post('/jobs/:id/retry', (req, res) => {
    const job = retryAutomationJob(req.params.id);
    if (!job) return sendError(res, 409, 'Không thể thử lại: tác vụ không tồn tại hoặc đang chạy');
    res.json({ job });
  });

  // ---------- Sản phẩm & tồn kho đa sàn ----------

  router.get('/inventory', (_req, res) => {
    const state = ensureStoreInitialized();
    res.json({
      channels: COMMERCE_CHANNELS,
      products: state.products,
      listings: state.listings,
      stockEvents: state.stockEvents.slice(0, 50),
    });
  });

  router.post('/products', (req, res) => {
    const body = req.body as Partial<ProductItem>;
    if (!body.name || !body.sku) {
      return sendError(res, 400, 'Cần tên sản phẩm và SKU');
    }
    const now = new Date().toISOString();
    try {
      const product = mutateState((state) => {
        if (state.products.some((p) => p.sku === body.sku)) {
          throw new Error(`SKU ${body.sku} đã tồn tại`);
        }
        const created: ProductItem = {
          id: newId('prod'),
          sku: String(body.sku).trim(),
          name: String(body.name).trim(),
          category: body.category ?? 'Khác',
          imageUrl: body.imageUrl ?? '',
          cogsVnd: parseInteger(body.cogsVnd) ?? 0,
          packagingCostVnd: parseInteger(body.packagingCostVnd) ?? 0,
          shippingSubsidyVnd: parseInteger(body.shippingSubsidyVnd) ?? 0,
          currentPriceVnd: parseInteger(body.currentPriceVnd) ?? 0,
          recommendedPriceVnd: parseInteger(body.currentPriceVnd) ?? 0,
          USP: body.USP ?? '',
          stockOnHand: Math.max(0, parseInteger(body.stockOnHand) ?? 0),
        };
        state.products.unshift(created);
        planProductSync(state as SyncState, created, now, newId);
        return created;
      });
      kickQueue();
      res.status(201).json({ product });
    } catch (error) {
      sendError(res, 400, error);
    }
  });

  router.patch('/products/:id', (req, res) => {
    const patch = req.body as Partial<ProductItem>;
    const now = new Date().toISOString();
    try {
      const product = mutateState((state) => {
        const target = state.products.find((p) => p.id === req.params.id);
        if (!target) throw new Error('Không tìm thấy sản phẩm');
        if (typeof patch.name === 'string' && patch.name.trim()) target.name = patch.name.trim();
        if (typeof patch.USP === 'string') target.USP = patch.USP;
        if (typeof patch.category === 'string') target.category = patch.category;
        const price = parseInteger(patch.currentPriceVnd);
        if (price !== undefined && price >= 0) {
          target.currentPriceVnd = price;
          target.recommendedPriceVnd = price;
        }
        planProductSync(state as SyncState, target, now, newId);
        return target;
      });
      kickQueue();
      res.json({ product });
    } catch (error) {
      sendError(res, 400, error);
    }
  });

  router.post('/inventory/:productId/adjust', (req, res) => {
    const delta = parseInteger((req.body as { delta?: unknown }).delta);
    if (delta === undefined || delta === 0) {
      return sendError(res, 400, 'Số lượng điều chỉnh phải là số nguyên khác 0');
    }
    try {
      const event = mutateState((state) =>
        applyStockDelta(state as SyncState, req.params.productId, delta, 'manual_adjust', new Date().toISOString(), newId)
      );
      kickQueue();
      res.json({ event });
    } catch (error) {
      sendError(res, 404, error);
    }
  });

  router.post('/inventory/:productId/sale', (req, res) => {
    const { channel, quantity } = req.body as { channel?: unknown; quantity?: unknown };
    const qty = parseInteger(quantity);
    if (!isChannel(channel)) return sendError(res, 400, 'Sàn không hợp lệ');
    if (qty === undefined || qty <= 0) return sendError(res, 400, 'Số lượng bán phải lớn hơn 0');
    try {
      const event = mutateState((state) =>
        applyStockDelta(
          state as SyncState,
          req.params.productId,
          -qty,
          'channel_sale',
          new Date().toISOString(),
          newId,
          channel
        )
      );
      kickQueue();
      res.json({ event });
    } catch (error) {
      sendError(res, 404, error);
    }
  });

  router.post('/inventory/listings/:listingId/allocation', (req, res) => {
    const pct = parseInteger((req.body as { allocationPercent?: unknown }).allocationPercent);
    if (pct === undefined || pct < 0 || pct > 100) {
      return sendError(res, 400, 'Tỉ lệ phân bổ phải từ 0 đến 100');
    }
    try {
      const productId = mutateState((state) => {
        const listing = state.listings.find((l) => l.id === req.params.listingId);
        if (!listing) throw new Error('Không tìm thấy listing');
        listing.allocationPercent = pct;
        return listing.productId;
      });
      // delta 0 chỉ để đối chiếu và xếp job đồng bộ theo tỉ lệ mới.
      const event = mutateState((state) =>
        applyStockDelta(state as SyncState, productId, 0, 'manual_adjust', new Date().toISOString(), newId)
      );
      kickQueue();
      res.json({ event });
    } catch (error) {
      sendError(res, 404, error);
    }
  });

  return router;
}
