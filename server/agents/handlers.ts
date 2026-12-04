import fs from 'node:fs';
import path from 'node:path';
import { calculateOptimalPricing, estimateTargetingBenchmarks } from '../../shared/pricingEngine';
import type {
  AdsCampaign,
  AdsPlatform,
  AudienceTargeting,
  CommerceChannel,
  PricingInput,
  ProductItem,
  SocialPlatform,
  SocialPostItem,
} from '../../shared/types';
import { BrowserSessionAdsAdapter, BrowserSessionSocialAdapter } from '../adapters/browserSessionAdapter';
import { approvalState } from '../core/approvals';
import { systemSnapshot } from '../core/resources';
import { getSetting } from '../core/settings';
import { NonRetryableError, TaskNeedsApprovalError, type ExecutionContext, type TaskHandler } from '../core/scheduler';
import { runProcess } from '../core/supervisor';
import { createWorktree } from '../core/worktrees';
import { kickQueue, newId as jobId } from '../jobs/queue';
import { applyStockDelta, COMMERCE_CHANNELS, computeAvailableQuantity, enqueueJob, ensureListingsForProduct, planProductSync, type SyncState } from '../sync/inventory';
import { ensureStoreInitialized, mutateState } from '../store';
import { backupRepository } from '../system/backup';
import { AGENT_PLATFORM } from './catalog';

/**
 * Handler deterministic cho các agent builtin. Quy tắc:
 * - Kiểm tra input chặt; thiếu dữ liệu thì NonRetryableError kèm danh sách trường thiếu, không tự bịa giá trị.
 * - Ghi kết quả vào output/ của chính task.
 * - Hành động có tác dụng bên ngoài (đăng bài, chạy ads, build) đi qua phê duyệt.
 */

function writeOutput(ctx: ExecutionContext, name: string, data: unknown): string {
  const file = path.join(ctx.workspace.dirs.output, name);
  fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data, null, 2));
  return `output/${name}`;
}

function num(input: Record<string, unknown>, key: string, opts: { min?: number; max?: number; integer?: boolean } = {}): number | undefined {
  const v = input[key];
  if (v === undefined || v === null || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) throw new NonRetryableError(`${key} phải là số`);
  if (opts.integer && !Number.isInteger(n)) throw new NonRetryableError(`${key} phải là số nguyên`);
  if (opts.min !== undefined && n < opts.min) throw new NonRetryableError(`${key} phải ≥ ${opts.min}`);
  if (opts.max !== undefined && n > opts.max) throw new NonRetryableError(`${key} phải ≤ ${opts.max}`);
  return n;
}

function str(input: Record<string, unknown>, key: string, max = 2000): string | undefined {
  const v = input[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string') throw new NonRetryableError(`${key} phải là chuỗi`);
  return v.slice(0, max);
}

function findProduct(input: Record<string, unknown>): ProductItem {
  const id = str(input, 'productId', 80);
  const products = ensureStoreInitialized().products;
  const product = id ? products.find((p) => p.id === id || p.sku === id) : undefined;
  if (!product) throw new NonRetryableError(id ? `Không tìm thấy sản phẩm ${id}` : 'Cần productId');
  return product;
}

const PRICING_FIELDS: (keyof PricingInput)[] = [
  'cogsVnd',
  'packagingVnd',
  'shippingSubsidyVnd',
  'platformFeePercent',
  'paymentFeePercent',
  'dailyAdBudgetVnd',
  'estimatedCpcVnd',
  'baseConversionRatePercent',
  'competitorAvgPriceVnd',
  'targetMinMarginPercent',
];

/** Ghép giá vốn từ sản phẩm với các thông số người dùng cung cấp. Thiếu trường nào báo trường đó. */
function pricingInputFor(input: Record<string, unknown>): { product: ProductItem | null; pricing: PricingInput } {
  const product = input.productId ? findProduct(input) : null;
  const raw = (input.pricing ?? {}) as Record<string, unknown>;
  const merged: Record<string, number | undefined> = {
    cogsVnd: product?.cogsVnd,
    packagingVnd: product?.packagingCostVnd,
    shippingSubsidyVnd: product?.shippingSubsidyVnd,
  };
  for (const f of PRICING_FIELDS) {
    const v = num(raw, f, { min: 0 });
    if (v !== undefined) merged[f] = v;
  }
  const missing = PRICING_FIELDS.filter((f) => merged[f] === undefined);
  if (missing.length) throw new NonRetryableError(`Thiếu thông số định giá: ${missing.join(', ')}`);
  return { product, pricing: merged as unknown as PricingInput };
}

function feeRates(input: Record<string, unknown>): { platformFeePercent: number; paymentFeePercent: number; adCostPerOrderVnd: number } {
  const platformFeePercent = num(input, 'platformFeePercent', { min: 0, max: 60 });
  const paymentFeePercent = num(input, 'paymentFeePercent', { min: 0, max: 20 });
  const missing = [platformFeePercent === undefined && 'platformFeePercent', paymentFeePercent === undefined && 'paymentFeePercent'].filter(Boolean);
  if (missing.length) throw new NonRetryableError(`Thiếu: ${missing.join(', ')}`);
  return { platformFeePercent: platformFeePercent!, paymentFeePercent: paymentFeePercent!, adCostPerOrderVnd: num(input, 'adCostPerOrderVnd', { min: 0 }) ?? 0 };
}

function unitEconomics(p: ProductItem, priceVnd: number, fees: ReturnType<typeof feeRates>) {
  const platformFee = Math.round((priceVnd * fees.platformFeePercent) / 100);
  const paymentFee = Math.round((priceVnd * fees.paymentFeePercent) / 100);
  const net = priceVnd - p.cogsVnd - p.packagingCostVnd - p.shippingSubsidyVnd - platformFee - paymentFee - fees.adCostPerOrderVnd;
  return {
    productId: p.id,
    sku: p.sku,
    name: p.name,
    priceVnd,
    cogsVnd: p.cogsVnd,
    packagingVnd: p.packagingCostVnd,
    shippingSubsidyVnd: p.shippingSubsidyVnd,
    platformFeeVnd: platformFee,
    paymentFeeVnd: paymentFee,
    adCostPerOrderVnd: fees.adCostPerOrderVnd,
    netProfitPerUnitVnd: net,
    netMarginPercent: priceVnd > 0 ? Math.round((net / priceVnd) * 10000) / 100 : null,
  };
}

function targetingFrom(input: Record<string, unknown>): AudienceTargeting {
  const t = input.targeting as AudienceTargeting | undefined;
  if (!t || typeof t !== 'object') throw new NonRetryableError('Cần targeting (độ tuổi, giới tính, khu vực, thiết bị, bán kính)');
  const ageMin = num(t as unknown as Record<string, unknown>, 'ageMin', { min: 13, max: 65, integer: true });
  const ageMax = num(t as unknown as Record<string, unknown>, 'ageMax', { min: 13, max: 65, integer: true });
  if (ageMin === undefined || ageMax === undefined || ageMin > ageMax) throw new NonRetryableError('Độ tuổi không hợp lệ');
  const radius = t.geoPin?.radiusKm;
  if (typeof radius !== 'number' || radius < 1 || radius > 100) throw new NonRetryableError('Bán kính phải từ 1 đến 100 km');
  return t;
}

function hasPending(state: SyncState, listingId: string, kind: string): boolean {
  return state.jobs.some((j) => j.payload.listingId === listingId && j.kind === kind && (j.status === 'queued' || j.status === 'running'));
}

async function requireApproval(ctx: ExecutionContext, action: Parameters<typeof approvalState>[1][number], summary: string): Promise<void> {
  const { missing, rejected } = approvalState(ctx.task.id, [action]);
  if (rejected.length) throw new NonRetryableError(`Hành động ${action} bị từ chối`);
  if (missing.length) throw new TaskNeedsApprovalError(action, summary);
}

function allowedRepo(ctx: ExecutionContext): string {
  const repo = str(ctx.task.input, 'repoPath', 1000);
  if (!repo) throw new NonRetryableError('Cần repoPath');
  if (!ctx.task.permissions.repoPaths.includes(repo)) throw new NonRetryableError(`Task chưa được cấp quyền repo ${repo}`);
  return repo;
}

async function gitOut(cwd: string, args: string[]): Promise<string> {
  const r = await runProcess({ command: 'git', args, cwd, timeoutMs: 60_000 });
  if (r.exitCode !== 0) throw new Error(`git ${args[0]}: ${r.stderr.trim()}`);
  return r.stdout.trim();
}

export const BUILTIN_HANDLERS: Record<string, TaskHandler> = {
  async pricing(ctx) {
    const { product, pricing } = pricingInputFor(ctx.task.input);
    ctx.step('Tính 3 mức giá');
    const result = calculateOptimalPricing(pricing);
    const out = writeOutput(ctx, 'pricing.json', { product: product?.id ?? null, input: pricing, result });
    const sweet = result.recommendations.find((r) => r.tierKey === 'optimal_sweet_spot');
    return {
      summary: sweet
        ? `Giá điểm ngọt ${sweet.suggestedPriceVnd.toLocaleString('vi-VN')}đ, lãi ròng ${sweet.netProfitPerUnitVnd.toLocaleString('vi-VN')}đ/đơn`
        : 'Không tìm được mức giá có lãi với thông số hiện tại',
      outputs: [out],
      data: { recommendations: result.recommendations, breakEvenRoas: result.breakEvenRoas },
    };
  },

  async profit_analysis(ctx) {
    const fees = feeRates(ctx.task.input);
    const products = ctx.task.input.productId ? [findProduct(ctx.task.input)] : ensureStoreInitialized().products;
    const rows = products.map((p) => unitEconomics(p, p.currentPriceVnd, fees));
    const losing = rows.filter((r) => r.netProfitPerUnitVnd <= 0);
    const out = writeOutput(ctx, 'profit.json', { fees, rows });
    return { summary: `${rows.length} sản phẩm, ${losing.length} sản phẩm đang lỗ ở giá hiện tại`, outputs: [out], data: { rows } };
  },

  async cost_breakdown(ctx) {
    const product = findProduct(ctx.task.input);
    const fees = feeRates(ctx.task.input);
    const price = num(ctx.task.input, 'priceVnd', { min: 0 }) ?? product.currentPriceVnd;
    const row = unitEconomics(product, price, fees);
    const out = writeOutput(ctx, 'cost.json', row);
    return { summary: `Giá thành ${product.name}: lãi ròng ${row.netProfitPerUnitVnd.toLocaleString('vi-VN')}đ/đơn ở giá ${price.toLocaleString('vi-VN')}đ`, outputs: [out], data: row };
  },

  async ads_forecast(ctx) {
    const platforms = (ctx.task.input.platforms ?? []) as AdsPlatform[];
    if (!Array.isArray(platforms) || !platforms.length || platforms.some((p) => !['facebook', 'tiktok', 'shopee'].includes(p))) {
      throw new NonRetryableError('platforms phải gồm facebook/tiktok/shopee');
    }
    const benchmarks = estimateTargetingBenchmarks(platforms, targetingFrom(ctx.task.input));
    const out = writeOutput(ctx, 'ads-forecast.json', { platforms, benchmarks, note: 'Ước tính từ hệ số tham chiếu nội bộ, không phải số liệu thật của nền tảng.' });
    return { summary: `CPC ước tính ${benchmarks.estimatedCpcVnd.toLocaleString('vi-VN')}đ, CVR ${benchmarks.estimatedBaseCvrPercent}%`, outputs: [out], data: benchmarks };
  },

  async ads_budget(ctx) {
    const { pricing } = pricingInputFor(ctx.task.input);
    const orders = num(ctx.task.input, 'targetOrdersPerDay', { min: 1, max: 100000, integer: true });
    if (!orders) throw new NonRetryableError('Cần targetOrdersPerDay');
    const result = calculateOptimalPricing(pricing);
    const maxCpa = result.maxAllowableCpaAtSweetSpotVnd;
    const budget = { maxAllowableCpaVnd: maxCpa, targetOrdersPerDay: orders, maxDailyBudgetVnd: maxCpa * orders, breakEvenRoas: result.breakEvenRoas };
    const out = writeOutput(ctx, 'ads-budget.json', budget);
    return { summary: `Ngân sách tối đa ${budget.maxDailyBudgetVnd.toLocaleString('vi-VN')}đ/ngày cho ${orders} đơn (CPA ≤ ${maxCpa.toLocaleString('vi-VN')}đ)`, outputs: [out], data: budget };
  },

  async ads_campaign(ctx) {
    const platform = AGENT_PLATFORM[ctx.agent.id] as AdsPlatform | undefined;
    if (!platform) throw new NonRetryableError('Agent không gắn với nền tảng quảng cáo');
    const product = findProduct(ctx.task.input);
    const dailyBudgetVnd = num(ctx.task.input, 'dailyBudgetVnd', { min: 10000 });
    const sellingPriceVnd = num(ctx.task.input, 'sellingPriceVnd', { min: 1000 }) ?? product.currentPriceVnd;
    if (!dailyBudgetVnd) throw new NonRetryableError('Cần dailyBudgetVnd');
    const autoPublish = ctx.task.input.autoPublish === true;
    if (autoPublish) await requireApproval(ctx, 'spend_money', `Tự bấm Publish chiến dịch ${platform} ${dailyBudgetVnd.toLocaleString('vi-VN')}đ/ngày`);
    const campaign: AdsCampaign = {
      id: `camp-${Date.now().toString(36)}`,
      name: str(ctx.task.input, 'name', 120) ?? `${product.name} — ${platform}`,
      productId: product.id,
      platforms: [platform],
      executionMode: 'browser_session',
      status: 'draft_ready',
      dailyBudgetVnd,
      sellingPriceVnd,
      targeting: targetingFrom(ctx.task.input),
      metrics: { impressions: 0, clicks: 0, ctrPercent: 0, orders: 0, adSpendVnd: 0, revenueVnd: 0, netProfitVnd: 0, roas: 0 },
      createdAt: new Date().toISOString(),
      autoPublish,
    };
    ctx.step('Xếp job điền chiến dịch trên trình duyệt');
    const receipt = await new BrowserSessionAdsAdapter(platform, 'browser_session').deployCampaign(campaign);
    mutateState((s) => {
      s.campaigns.unshift(campaign);
    });
    kickQueue();
    const out = writeOutput(ctx, 'campaign.json', { campaign, receipt });
    return { summary: `Đã xếp job ${receipt.externalReferenceId} điền chiến dịch nháp trên ${platform}. ${receipt.humanReviewNote}`, outputs: [out], data: { campaignId: campaign.id, browserJobId: receipt.externalReferenceId } };
  },

  async social_publish(ctx) {
    const platform = AGENT_PLATFORM[ctx.agent.id] as SocialPlatform | undefined;
    if (!platform) throw new NonRetryableError('Agent không gắn với nền tảng mạng xã hội');
    const title = str(ctx.task.input, 'title', 200);
    const caption = str(ctx.task.input, 'caption', 5000);
    if (!title || !caption) throw new NonRetryableError('Cần title và caption');
    const product = ctx.task.input.productId ? findProduct(ctx.task.input) : ensureStoreInitialized().products[0];
    const hashtags = Array.isArray(ctx.task.input.hashtags) ? (ctx.task.input.hashtags as unknown[]).map(String).slice(0, 30) : [];
    const post: SocialPostItem = {
      id: `post-${Date.now().toString(36)}`,
      title,
      caption,
      productId: product?.id ?? '',
      platforms: [platform],
      executionMode: 'browser_session',
      status: 'queued_browser',
      scheduledAt: str(ctx.task.input, 'scheduledAt', 40) ?? new Date().toISOString(),
      mediaUrl: str(ctx.task.input, 'mediaUrl', 2000) ?? '',
      hashtags,
      stats: { views: 0, likes: 0, comments: 0, shares: 0 },
    };
    const receipt = await new BrowserSessionSocialAdapter(platform, 'browser_session').publishPost(post);
    mutateState((s) => {
      s.socialPosts.unshift(post);
    });
    kickQueue();
    const out = writeOutput(ctx, 'post.json', { post, receipt });
    return { summary: `Đã xếp job ${receipt.externalReferenceId} đăng bài lên ${platform}`, outputs: [out], data: { postId: post.id, browserJobId: receipt.externalReferenceId } };
  },

  async channel_sync(ctx) {
    const channel = AGENT_PLATFORM[ctx.agent.id] as CommerceChannel | undefined;
    if (!channel || !COMMERCE_CHANNELS.includes(channel)) throw new NonRetryableError('Agent không gắn với sàn');
    const onlyId = ctx.task.input.productId ? findProduct(ctx.task.input).id : null;
    const now = new Date().toISOString();
    const actions = mutateState((state) => {
      const s = state as SyncState;
      const list: { productId: string; action: string; quantity?: number }[] = [];
      for (const product of s.products) {
        if (onlyId && product.id !== onlyId) continue;
        const listing = ensureListingsForProduct(s, product).find((l) => l.channel === channel)!;
        const quantity = computeAvailableQuantity(product.stockOnHand, listing.allocationPercent);
        if (listing.status === 'not_listed') {
          if (hasPending(s, listing.id, 'add_product')) list.push({ productId: product.id, action: 'already_queued' });
          else {
            enqueueJob(s, { kind: 'add_product', listingId: listing.id, productId: product.id, channel, label: `Thêm "${product.name}" trên ${channel}` }, now, jobId);
            list.push({ productId: product.id, action: 'add_product' });
          }
        } else if (listing.lastPushedQuantity !== quantity) {
          if (hasPending(s, listing.id, 'sync_stock')) list.push({ productId: product.id, action: 'already_queued', quantity });
          else {
            enqueueJob(s, { kind: 'sync_stock', listingId: listing.id, productId: product.id, channel, label: `Đồng bộ tồn kho "${product.name}" = ${quantity} trên ${channel}` }, now, jobId);
            list.push({ productId: product.id, action: 'sync_stock', quantity });
          }
        } else list.push({ productId: product.id, action: 'unchanged', quantity });
      }
      return list;
    });
    kickQueue();
    const out = writeOutput(ctx, 'sync.json', { channel, actions });
    const queued = actions.filter((a) => a.action === 'add_product' || a.action === 'sync_stock').length;
    return { summary: `${channel}: xếp ${queued} job, ${actions.length - queued} sản phẩm không cần đẩy`, outputs: [out], data: { actions } };
  },

  async product_listing(ctx) {
    const name = str(ctx.task.input, 'name', 200);
    const sku = str(ctx.task.input, 'sku', 64);
    if (!name || !sku) throw new NonRetryableError('Cần name và sku');
    const priceVnd = num(ctx.task.input, 'priceVnd', { min: 0 });
    if (priceVnd === undefined) throw new NonRetryableError('Cần priceVnd');
    const now = new Date().toISOString();
    const product = mutateState((state) => {
      if (state.products.some((p) => p.sku === sku)) throw new NonRetryableError(`SKU ${sku} đã tồn tại`);
      const created: ProductItem = {
        id: jobId('prod'),
        sku,
        name,
        category: str(ctx.task.input, 'category', 80) ?? 'Khác',
        imageUrl: str(ctx.task.input, 'imageUrl', 2000) ?? '',
        cogsVnd: num(ctx.task.input, 'cogsVnd', { min: 0 }) ?? 0,
        packagingCostVnd: num(ctx.task.input, 'packagingVnd', { min: 0 }) ?? 0,
        shippingSubsidyVnd: num(ctx.task.input, 'shippingSubsidyVnd', { min: 0 }) ?? 0,
        currentPriceVnd: priceVnd,
        recommendedPriceVnd: priceVnd,
        USP: str(ctx.task.input, 'usp', 500) ?? '',
        stockOnHand: num(ctx.task.input, 'stockOnHand', { min: 0, integer: true }) ?? 0,
      };
      state.products.push(created);
      planProductSync(state as SyncState, created, now, jobId);
      return created;
    });
    kickQueue();
    const out = writeOutput(ctx, 'product.json', product);
    return { summary: `Đã tạo sản phẩm ${product.sku} và xếp job đăng lên các sàn`, outputs: [out], data: { productId: product.id } };
  },

  async inventory_adjust(ctx) {
    const product = findProduct(ctx.task.input);
    const delta = num(ctx.task.input, 'delta', { integer: true });
    if (!delta) throw new NonRetryableError('delta phải là số nguyên khác 0');
    const event = mutateState((state) => applyStockDelta(state as SyncState, product.id, delta, 'manual_adjust', new Date().toISOString(), jobId));
    kickQueue();
    const out = writeOutput(ctx, 'stock-event.json', event);
    return { summary: `Tồn kho ${product.sku}: ${event.onHandAfter} (${delta > 0 ? '+' : ''}${delta})`, outputs: [out], data: { event } };
  },

  async backup(ctx) {
    const repo = str(ctx.task.input, 'repoPath', 1000) ?? process.cwd();
    const dest = str(ctx.task.input, 'destination', 1000) ?? process.env.DOTO_BACKUP_DIR ?? getSetting<string | null>('backup.destination', null);
    if (!dest) throw new NonRetryableError('Chưa cấu hình thư mục backup (Cài đặt → Backup)');
    ctx.step('Sao lưu bằng git');
    const result = await backupRepository(repo, dest);
    const out = writeOutput(ctx, 'backup.json', result);
    if (!result.verify.ok) throw new NonRetryableError(`Backup chưa đạt kiểm tra: ${JSON.stringify(result.verify)}`);
    return { summary: `Backup ${result.mode} tới ${result.target} @ ${result.sha.slice(0, 10)} (đã xác minh)`, outputs: [out], data: { target: result.target, sha: result.sha } };
  },

  async github_status(ctx) {
    const repo = allowedRepo(ctx);
    const branch = await gitOut(repo, ['rev-parse', '--abbrev-ref', 'HEAD']);
    const status = await gitOut(repo, ['status', '--porcelain']);
    const log = await gitOut(repo, ['log', '--oneline', '-n', '10']);
    const remotes = (await gitOut(repo, ['remote', '-v'])).replace(/\/\/[^@/\s]+@/g, '//');
    const report = { branch, changedFiles: status ? status.split('\n').length : 0, status: status.split('\n').filter(Boolean), recentCommits: log.split('\n'), remotes };
    const out = writeOutput(ctx, 'git-status.json', report);
    return { summary: `${branch}: ${report.changedFiles} file thay đổi`, outputs: [out], data: report };
  },

  async build_check(ctx) {
    const repo = allowedRepo(ctx);
    const scripts = (Array.isArray(ctx.task.input.scripts) ? ctx.task.input.scripts : ['lint', 'test', 'build']) as string[];
    const allowed = new Set(['lint', 'test', 'build', 'typecheck']);
    if (scripts.some((s) => !allowed.has(s))) throw new NonRetryableError(`Chỉ cho phép script: ${[...allowed].join(', ')}`);
    const trusted = getSetting<string[]>('security.trustedRepos', []);
    if (!trusted.includes(repo)) await requireApproval(ctx, 'system_change', `Chạy npm ${scripts.join(', ')} (thực thi mã của repo ${repo})`);
    const wt = await createWorktree(repo, 'build', ctx.task.id);
    const pkg = JSON.parse(fs.readFileSync(path.join(wt.path, 'package.json'), 'utf8')) as { scripts?: Record<string, string> };
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const results: { step: string; exitCode: number | null; durationMs: number }[] = [];
    const run = async (step: string, args: string[]) => {
      ctx.step(step);
      const r = await runProcess({
        command: npm,
        args,
        cwd: wt.path,
        timeoutMs: 20 * 60_000,
        signal: ctx.signal,
        onSpawn: ctx.onPid,
        onStdoutLine: (l) => ctx.log(l, 'stdout'),
        onStderrLine: (l) => ctx.log(l, 'stderr'),
      });
      results.push({ step, exitCode: r.exitCode, durationMs: r.durationMs });
      if (r.cancelled) throw new Error('Bị hủy');
      return r.exitCode === 0;
    };
    if (!(await run('npm ci', ['ci', '--no-audit', '--no-fund']))) throw new NonRetryableError('npm ci thất bại');
    for (const s of scripts) {
      if (!pkg.scripts?.[s]) {
        results.push({ step: `${s} (không có)`, exitCode: null, durationMs: 0 });
        continue;
      }
      await run(`npm run ${s}`, ['run', s]);
    }
    const out = writeOutput(ctx, 'build.json', { worktree: wt, results });
    const failed = results.filter((r) => r.exitCode !== 0 && r.exitCode !== null);
    if (failed.length) throw new NonRetryableError(`Thất bại: ${failed.map((f) => f.step).join(', ')}`);
    return { summary: `Đạt: ${results.map((r) => r.step).join(', ')}`, outputs: [out], data: { results } };
  },

  async system_report(ctx) {
    const snap = await systemSnapshot();
    const out = writeOutput(ctx, 'system.json', snap);
    return {
      summary: `CPU ${snap.cpu.usagePercent}% (${snap.cpu.cores} lõi), RAM ${snap.memory.usedPercent}%, ổ trống ${snap.disk.freeGb ?? 'N/A'} GB`,
      outputs: [out],
      data: { cpu: snap.cpu, memory: snap.memory, disk: snap.disk },
    };
  },
};
