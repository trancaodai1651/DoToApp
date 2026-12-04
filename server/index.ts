import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { calculateOptimalPricing, estimateTargetingBenchmarks } from '../shared/pricingEngine';
import type {
  AdsCampaign,
  AgentProviderId,
  AgentTaskRun,
  PricingInput,
  SocialPostItem,
} from '../shared/types';
import {
  BrowserSessionAdsAdapter,
  BrowserSessionSocialAdapter,
} from './adapters/browserSessionAdapter';
import {
  ReservedOfficialAdsApiAdapter,
  ReservedOfficialSocialApiAdapter,
} from './adapters/officialApiSlots';
import { submitRequest } from './orchestrator/manager';
import { createRuntimeRouter } from './routes/runtime';
import { createPrintingRouter } from './printing/routes';
import { PRINTING_HANDLERS } from './printing/agentHandlers';
import { registerHandlers, startRuntime, tickScheduler } from './runtime';
import { createAutomationRouter } from './routes/automation';
import { createAccessRouter, networkReportHandler } from './routes/access';
import { startListener } from './net';
import { authMiddleware, isAllowedOrigin, rateLimit, securityHeaders } from './security/auth';
import { kickQueue } from './jobs/queue';
import {
  ensureStoreInitialized,
  getFullDashboardPayload,
  mutateState,
  saveStateAndSyncHandoff,
} from './store';

const ROOT_DIR = process.cwd();
const API_PORT = Number(process.env.DOTO_API_PORT || 3001);
const WEB_PORT = Number(process.env.PORT || 5173);
const isUnifiedMode = process.argv.includes('--unified');

function createApiRouter() {
  const router = express.Router();
  router.use(createAutomationRouter());
  router.use(createAccessRouter());
  router.use(createRuntimeRouter());
  router.use(createPrintingRouter());

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'DoToApp OmniGrowth Automation & Agent Engine',
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/dashboard', (_req, res) => {
    res.json(getFullDashboardPayload());
  });

  router.post('/pricing/optimize', (req, res) => {
    const input = req.body as PricingInput;
    const result = calculateOptimalPricing(input);
    res.json(result);
  });

  router.post('/campaigns', async (req, res) => {
    const body = req.body as Omit<AdsCampaign, 'id' | 'createdAt' | 'metrics'>;
    const state = ensureStoreInitialized();
    const benchmarks = estimateTargetingBenchmarks(body.platforms, body.targeting);

    const estClicks = Math.max(40, Math.round(body.dailyBudgetVnd / benchmarks.estimatedCpcVnd));
    const estOrders = Math.max(
      1,
      Math.round(estClicks * (benchmarks.estimatedBaseCvrPercent / 100))
    );
    const product = state.products.find((p) => p.id === body.productId) || state.products[0];
    const fixedCost = product.cogsVnd + product.packagingCostVnd + product.shippingSubsidyVnd;
    const estRevenue = estOrders * body.sellingPriceVnd;
    const estFees = estRevenue * ((benchmarks.platformFeePercent + 2) / 100);
    const estNetProfit = Math.round(
      estRevenue - estOrders * fixedCost - estFees - body.dailyBudgetVnd
    );

    const campaign: AdsCampaign = {
      ...body,
      id: `camp-${Date.now().toString(36)}`,
      createdAt: new Date().toISOString(),
      metrics: {
        impressions: estClicks * 34,
        clicks: estClicks,
        ctrPercent: 2.94,
        orders: estOrders,
        adSpendVnd: body.dailyBudgetVnd,
        revenueVnd: estRevenue,
        netProfitVnd: estNetProfit,
        roas: Number((estRevenue / Math.max(1, body.dailyBudgetVnd)).toFixed(2)),
      },
    };

    const receipts = [];
    for (const platform of campaign.platforms) {
      const adapter =
        campaign.executionMode === 'official_api_slot'
          ? new ReservedOfficialAdsApiAdapter(platform)
          : new BrowserSessionAdsAdapter(platform, campaign.executionMode);
      receipts.push(await adapter.deployCampaign(campaign));
    }

    if (campaign.executionMode === 'browser_session') {
      campaign.status = 'draft_ready';
    }
    mutateState((latest) => {
      latest.campaigns.unshift(campaign);
      latest.completedItems.unshift(
        `Khởi tạo chiến dịch Ads "${campaign.name}" trên [${campaign.platforms.join(', ')}] (bán kính ${campaign.targeting.geoPin.radiusKm}km)`
      );
    });
    saveStateAndSyncHandoff(ensureStoreInitialized(), false);
    kickQueue();

    res.json({ campaign, receipts });
  });

  router.patch('/campaigns/:id/status', (req, res) => {
    const { id } = req.params;
    const { status } = req.body as { status: AdsCampaign['status'] };
    const state = ensureStoreInitialized();
    const target = state.campaigns.find((c) => c.id === id);
    if (!target) {
      res.status(404).json({ error: 'Không tìm thấy chiến dịch' });
      return;
    }
    target.status = status;
    saveStateAndSyncHandoff(state, false);
    res.json({ campaign: target });
  });

  router.post('/products/:id/apply-price', (req, res) => {
    const { id } = req.params;
    const { newPriceVnd } = req.body as { newPriceVnd: number };
    const state = ensureStoreInitialized();
    const product = state.products.find((p) => p.id === id);
    if (!product) {
      res.status(404).json({ error: 'Không tìm thấy sản phẩm' });
      return;
    }
    product.recommendedPriceVnd = newPriceVnd;
    product.currentPriceVnd = newPriceVnd;
    state.completedItems.unshift(
      `Áp dụng giá bán tối ưu ${newPriceVnd.toLocaleString('vi-VN')}đ cho sản phẩm "${product.name}"`
    );
    saveStateAndSyncHandoff(state, false);
    res.json({ product });
  });

  router.post('/social/posts', async (req, res) => {
    const body = req.body as Omit<SocialPostItem, 'id' | 'stats'>;

    const post: SocialPostItem = {
      ...body,
      id: `post-${Date.now().toString(36)}`,
      stats: {
        views: 0,
        likes: 0,
        comments: 0,
        shares: 0,
      },
    };

    const receipts = [];
    for (const ch of post.platforms) {
      const adapter =
        post.executionMode === 'official_api_slot'
          ? new ReservedOfficialSocialApiAdapter(ch)
          : new BrowserSessionSocialAdapter(ch, post.executionMode);
      receipts.push(await adapter.publishPost(post));
    }

    if (post.executionMode === 'browser_session') {
      post.status = 'queued_browser';
    }
    mutateState((latest) => {
      latest.socialPosts.unshift(post);
      latest.completedItems.unshift(
        `Đăng/lên lịch bài viết "${post.title}" trên [${post.platforms.join(', ')}]`
      );
    });
    saveStateAndSyncHandoff(ensureStoreInitialized(), false);
    kickQueue();

    res.json({ post, receipts });
  });

  router.delete('/social/posts/:id', (req, res) => {
    const { id } = req.params;
    const state = ensureStoreInitialized();
    state.socialPosts = state.socialPosts.filter((p) => p.id !== id);
    saveStateAndSyncHandoff(state, false);
    res.json({ ok: true });
  });

  router.post('/social/interactions/:id/reply', async (req, res) => {
    const { id } = req.params;
    const { replyText, mode = 'browser_session', agentId = 'user' } = req.body as {
      replyText: string;
      mode?: SocialPostItem['executionMode'];
      agentId?: AgentProviderId | 'user';
    };
    const state = ensureStoreInitialized();
    const interaction = state.interactions.find((item) => item.id === id);
    if (!interaction) {
      res.status(404).json({ error: 'Không tìm thấy bình luận / tin nhắn' });
      return;
    }

    const adapter =
      mode === 'official_api_slot'
        ? new ReservedOfficialSocialApiAdapter(interaction.channel)
        : new BrowserSessionSocialAdapter(interaction.channel, mode);

    const receipt = await adapter.sendInteractionReply(interaction, replyText);

    if (!receipt.ok) {
      res.status(501).json({ error: receipt.humanReviewNote ?? 'Chưa hỗ trợ trả lời tự động', receipt });
      return;
    }

    const updated = mutateState((latest) => {
      const target = latest.interactions.find((item) => item.id === id);
      if (!target) return undefined;
      target.status = 'replied';
      target.finalReply = replyText;
      target.repliedVia = mode;
      target.repliedBy = agentId;
      latest.completedItems.unshift(
        `Phản hồi ${target.kind === 'comment' ? 'comment' : 'tin nhắn'} của ${target.customerName} trên ${target.channel.toUpperCase()}`
      );
      return target;
    });
    saveStateAndSyncHandoff(ensureStoreInitialized(), false);

    res.json({ interaction: updated ?? interaction, receipt });
  });

  /**
   * Endpoint cũ của giao diện "Điều phối 3 AI Agent": nay giao yêu cầu cho AI Manager thật
   * (chọn agent chuyên biệt theo yêu cầu, chạy bằng provider người dùng chọn) thay vì mô phỏng.
   */
  router.post('/agents/execute', (req, res) => {
    const { agentId, prompt, targetProductId } = req.body as {
      agentId: AgentProviderId;
      prompt: string;
      targetProductId?: string;
    };
    const providerMap = { claude: 'claude_code', codex: 'codex', antigravity: 'antigravity' } as const;
    const provider = providerMap[agentId];
    if (!provider || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Cần agentId (claude/codex/antigravity) và nội dung yêu cầu' });
      return;
    }
    try {
      const startedAt = new Date().toISOString();
      const result = submitRequest(
        { request: prompt.trim(), projectId: 'default', mode: 'auto_model', provider, input: targetProductId ? { productId: targetProductId } : {} },
        { title: prompt.trim().slice(0, 90) }
      );
      tickScheduler();
      const run: AgentTaskRun = {
        id: result.managerTask?.id ?? result.tasks[0]?.id ?? 'n/a',
        agentId,
        prompt,
        status: 'in_progress',
        preRunHandoffRead: true,
        postRunHandoffWritten: false,
        actionsExecuted: result.plan.subtasks.map((s) => `[${s.agentId}] ${s.title} — ${s.reasons.join(' · ')}`).concat(result.plan.warnings.map((w) => `[CẢNH BÁO] ${w}`)),
        summary: `Đã giao cho AI Manager (task ${result.managerTask?.id}). Theo dõi tiến độ ở Task Manager.`,
        startedAt,
        completedAt: startedAt,
        handoffLogFile: '',
      };
      res.json({ run, dashboard: getFullDashboardPayload() });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  router.post('/handoff/checkpoint', (req, res) => {
    const {
      agentId,
      sessionTitle,
      completedNote,
      nextStepNote,
    } = req.body as {
      agentId: AgentProviderId;
      sessionTitle: string;
      completedNote?: string;
      nextStepNote?: string;
    };

    const state = ensureStoreInitialized();
    state.lastAgent = agentId;
    if (sessionTitle && sessionTitle.trim()) {
      state.sessionTitle = sessionTitle.trim();
    }
    if (completedNote && completedNote.trim()) {
      state.completedItems.unshift(`[${agentId.toUpperCase()}] ${completedNote.trim()}`);
    }
    if (nextStepNote && nextStepNote.trim()) {
      state.nextStepsForNextAgent.unshift(nextStepNote.trim());
    }
    saveStateAndSyncHandoff(state, true);

    res.json(getFullDashboardPayload().handoff);
  });

  return router;
}

/** Áp chính sách origin: chỉ webview Tauri, dev server và chính origin của server được gọi API kèm credential. */
function originPolicy(req: express.Request, res: express.Response, next: express.NextFunction) {
  const origin = req.headers.origin;
  if (origin) {
    if (!isAllowedOrigin(origin, req.headers.host)) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.status(403).json({ error: 'Origin không được phép' });
        return;
      }
    } else {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token, Last-Event-ID');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
}

const WEB_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

/** Tạo app Express dùng chung cho cổng API (desktop/remote) và cổng web unified (dev). */
export function createApp(distDir: string | null): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback');
  app.use(securityHeaders);
  app.use(originPolicy);
  app.use(express.json({ limit: '5mb' }));
  app.use('/api', rateLimit({ windowMs: 60_000, max: 1200, keyPrefix: 'api' }));
  app.use('/api', authMiddleware);
  app.use('/api', createApiRouter());
  app.use('/products', express.static(path.join(ROOT_DIR, 'public', 'products')));
  if (distDir) {
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) res.setHeader('Content-Security-Policy', WEB_CSP);
      next();
    });
    app.use(express.static(distDir, { index: 'index.html' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }
  return app;
}

function webDistDir(): string | null {
  const dir = process.env.DOTO_WEB_DIST ?? path.join(ROOT_DIR, 'dist');
  return fs.existsSync(path.join(dir, 'index.html')) ? dir : null;
}

async function bootstrap() {
  ensureStoreInitialized();
  registerHandlers(PRINTING_HANDLERS);
  registerHandlers({ network_report: networkReportHandler });
  startRuntime();

  // Cổng API cũng phục vụ giao diện web (nếu có bản build) để điện thoại/máy tính khác mở cùng origin.
  await startListener('API + Web', createApp(webDistDir()), API_PORT);

  // Đánh thức hàng đợi định kỳ để chạy các job đã đến hạn retry hoặc đã gỡ chặn đăng nhập.
  kickQueue();
  setInterval(kickQueue, 15_000).unref();

  if (isUnifiedMode) {
    const dist = path.join(ROOT_DIR, 'dist');
    await startListener('Unified Web', createApp(fs.existsSync(dist) ? dist : null), WEB_PORT);
  }
}

// Test import module để lấy createApp mà không mở cổng/khởi động runtime.
if (process.env.DOTO_NO_BOOTSTRAP !== '1') {
  void bootstrap().catch((error) => {
    console.error('[DoToApp] Không khởi động được worker:', error);
    process.exit(1);
  });
}
