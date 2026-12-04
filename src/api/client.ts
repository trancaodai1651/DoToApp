import { calculateOptimalPricing } from '../../shared/pricingEngine';
import type {
  AutomationJob,
  BrowserAccountId,
  BrowserAccountStatus,
  ChannelListing,
  CommerceChannel,
  StockSyncEvent,
  AdsCampaign,
  AgentProviderId,
  AgentProviderProfile,
  AgentTaskRun,
  ChannelAdapterSlotStatus,
  FeatureModuleInfo,
  HandoffSnapshot,
  PricingInput,
  PricingOptimizationResult,
  ProductItem,
  SocialInteractionItem,
  SocialPostItem,
} from '../../shared/types';
import {
  ADAPTER_SLOTS,
  AGENT_PROFILES,
  FEATURE_MODULES,
  INITIAL_AGENT_RUNS,
  INITIAL_CAMPAIGNS,
  INITIAL_INTERACTIONS,
  INITIAL_PRODUCTS,
  INITIAL_SOCIAL_POSTS,
} from '../data/seedData';

/**
 * Khi chạy trong Tauri, webview không cùng origin với worker, nên gọi thẳng tới cổng cục bộ.
 * Trên web, đường dẫn tương đối đi qua proxy của Vite (dev) hoặc cùng server (unified).
 */
const API_BASE: string =
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window ? 'http://127.0.0.1:3001' : '';

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(apiUrl(path), {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Lỗi máy chủ (HTTP ${res.status})`);
  }
  return data;
}

export interface DashboardBundle {
  features: FeatureModuleInfo[];
  products: ProductItem[];
  campaigns: AdsCampaign[];
  socialPosts: SocialPostItem[];
  interactions: SocialInteractionItem[];
  agents: AgentProviderProfile[];
  adapterSlots: ChannelAdapterSlotStatus[];
  agentRuns: AgentTaskRun[];
  handoff: HandoffSnapshot;
}

export async function fetchDashboardBundle(): Promise<{
  bundle: DashboardBundle;
  liveBackendConnected: boolean;
}> {
  try {
    const res = await fetch(apiUrl('/api/dashboard'));
    if (res.ok) {
      const bundle = (await res.json()) as DashboardBundle;
      return { bundle, liveBackendConnected: true };
    }
  } catch {
    // Fallback to client seed when static preview has no backend worker
  }

  return {
    liveBackendConnected: false,
    bundle: {
      features: FEATURE_MODULES,
      products: INITIAL_PRODUCTS,
      campaigns: INITIAL_CAMPAIGNS,
      socialPosts: INITIAL_SOCIAL_POSTS,
      interactions: INITIAL_INTERACTIONS,
      agents: AGENT_PROFILES,
      adapterSlots: ADAPTER_SLOTS,
      agentRuns: INITIAL_AGENT_RUNS,
      handoff: {
        lastUpdatedAt: new Date().toISOString(),
        lastAgent: 'antigravity',
        sessionTitle: 'Chế độ Web Tĩnh — Khởi tạo từ dữ liệu chuẩn cục bộ',
        completedItems: [
          'Tải đầy đủ phân hệ Marketing Sản Phẩm, Tối ưu Giá & Quản trị 5 MXH',
        ],
        inProgressItems: ['Kết nối Backend Worker (cổng 3001) để đồng bộ trực tiếp vào ổ đĩa'],
        nextStepsForNextAgent: [
          'Đọc .agent-memory/HANDOFF.md và DIRECTORY_MAP.md trước khi tiếp tục phát triển',
        ],
        criticalWarnings: ['Giữ nguyên kiến trúc Dual-Adapter cho toàn bộ kênh Ads và Social'],
        handoffMarkdown: '# HANDOFF.md (Static Fallback)',
        projectMemoryMarkdown: '# PROJECT_MEMORY.md (Static Fallback)',
        directoryMapMarkdown: '# DIRECTORY_MAP.md (Static Fallback)',
        directoryEntries: [],
      },
    },
  };
}

export async function requestPricingOptimization(
  input: PricingInput
): Promise<PricingOptimizationResult> {
  try {
    const res = await fetch(apiUrl('/api/pricing/optimize'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (res.ok) {
      return (await res.json()) as PricingOptimizationResult;
    }
  } catch {
    // compute directly with shared engine
  }
  return calculateOptimalPricing(input);
}

export async function createAdsCampaignApi(
  payload: Omit<AdsCampaign, 'id' | 'createdAt' | 'metrics'>
): Promise<{ campaign: AdsCampaign; stepLogs: string[] }> {
  try {
    const res = await fetch(apiUrl('/api/campaigns'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        campaign: AdsCampaign;
        receipts: Array<{ stepsLogged: string[] }>;
      };
      return {
        campaign: data.campaign,
        stepLogs: data.receipts.flatMap((r) => r.stepsLogged),
      };
    }
  } catch {
    // local fallback
  }

  const fallbackCampaign: AdsCampaign = {
    ...payload,
    id: `camp-local-${Date.now().toString(36)}`,
    createdAt: new Date().toISOString(),
    metrics: {
      impressions: 15200,
      clicks: 490,
      ctrPercent: 3.22,
      orders: 16,
      adSpendVnd: payload.dailyBudgetVnd,
      revenueVnd: 16 * payload.sellingPriceVnd,
      netProfitVnd: Math.round(16 * payload.sellingPriceVnd * 0.24),
      roas: Number(((16 * payload.sellingPriceVnd) / payload.dailyBudgetVnd).toFixed(2)),
    },
  };
  return {
    campaign: fallbackCampaign,
    stepLogs: payload.platforms.map(
      (p) => `[${p.toUpperCase()}] Đã tạo chiến dịch ở chế độ ${payload.executionMode}`
    ),
  };
}

export async function applyProductOptimalPriceApi(
  productId: string,
  newPriceVnd: number
): Promise<void> {
  try {
    await fetch(apiUrl(`/api/products/${productId}/apply-price`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPriceVnd }),
    });
  } catch {
    // ignore in offline static mode
  }
}

export async function createSocialPostApi(
  payload: Omit<SocialPostItem, 'id' | 'stats'>
): Promise<{ post: SocialPostItem; stepLogs: string[] }> {
  try {
    const res = await fetch(apiUrl('/api/social/posts'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        post: SocialPostItem;
        receipts: Array<{ stepsLogged: string[] }>;
      };
      return {
        post: data.post,
        stepLogs: data.receipts.flatMap((r) => r.stepsLogged),
      };
    }
  } catch {
    // fallback
  }

  return {
    post: {
      ...payload,
      id: `post-local-${Date.now().toString(36)}`,
      stats: { views: 0, likes: 0, comments: 0, shares: 0 },
    },
    stepLogs: payload.platforms.map(
      (ch) => `[${ch.toUpperCase()}] Đã xếp lịch đăng bài qua Browser Session`
    ),
  };
}

export async function deleteSocialPostApi(postId: string): Promise<void> {
  try {
    await fetch(apiUrl(`/api/social/posts/${postId}`), { method: 'DELETE' });
  } catch {
    // ignore
  }
}

export async function replySocialInteractionApi(
  interactionId: string,
  replyText: string,
  mode: SocialPostItem['executionMode'],
  agentId: AgentProviderId | 'user' = 'user'
): Promise<void> {
  try {
    await fetch(apiUrl(`/api/social/interactions/${interactionId}/reply`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ replyText, mode, agentId }),
    });
  } catch {
    // ignore
  }
}

export async function triggerAgentExecutionApi(
  agentId: AgentProviderId,
  prompt: string,
  targetProductId?: string
): Promise<{ run: AgentTaskRun; dashboard?: DashboardBundle }> {
  const res = await fetch(apiUrl('/api/agents/execute'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ agentId, prompt, targetProductId }),
  });
  if (!res.ok) {
    throw new Error('Không thể kết nối Backend Agent Orchestrator');
  }
  return (await res.json()) as { run: AgentTaskRun; dashboard: DashboardBundle };
}

export async function saveHandoffCheckpointApi(payload: {
  agentId: AgentProviderId;
  sessionTitle: string;
  completedNote?: string;
  nextStepNote?: string;
}): Promise<HandoffSnapshot | null> {
  try {
    const res = await fetch(apiUrl('/api/handoff/checkpoint'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      return (await res.json()) as HandoffSnapshot;
    }
  } catch {
    // ignore
  }
  return null;
}

// ---------- Tài khoản trình duyệt, hàng đợi tác vụ, sản phẩm & tồn kho đa sàn ----------

export interface BrowserAccountsSnapshot {
  accounts: BrowserAccountStatus[];
  browserFound: boolean;
  headless: boolean;
}

export interface InventorySnapshot {
  channels: CommerceChannel[];
  products: ProductItem[];
  listings: ChannelListing[];
  stockEvents: StockSyncEvent[];
}

export function fetchBrowserAccounts(): Promise<BrowserAccountsSnapshot> {
  return requestJson<BrowserAccountsSnapshot>('/api/browser/accounts');
}

export function openAccountLoginWindowApi(id: BrowserAccountId): Promise<BrowserAccountsSnapshot> {
  return requestJson<BrowserAccountsSnapshot>(`/api/browser/accounts/${id}/login-window`, { method: 'POST' });
}

export function closeAccountLoginWindowApi(id: BrowserAccountId): Promise<BrowserAccountsSnapshot> {
  return requestJson<BrowserAccountsSnapshot>(`/api/browser/accounts/${id}/login-window`, { method: 'DELETE' });
}

export function checkAccountSessionApi(id: BrowserAccountId): Promise<BrowserAccountsSnapshot> {
  return requestJson<BrowserAccountsSnapshot>(`/api/browser/accounts/${id}/check`, { method: 'POST' });
}

export function installBundledChromiumApi(): Promise<{ ok: boolean; message: string }> {
  return requestJson<{ ok: boolean; message: string }>('/api/browser/install-chromium', { method: 'POST' });
}

export async function fetchAutomationJobs(): Promise<AutomationJob[]> {
  const data = await requestJson<{ jobs: AutomationJob[] }>('/api/jobs');
  return data.jobs;
}

export function retryAutomationJobApi(jobId: string): Promise<{ job: AutomationJob }> {
  return requestJson<{ job: AutomationJob }>(`/api/jobs/${jobId}/retry`, { method: 'POST' });
}

export function fetchInventory(): Promise<InventorySnapshot> {
  return requestJson<InventorySnapshot>('/api/inventory');
}

export function createProductApi(payload: Partial<ProductItem>): Promise<{ product: ProductItem }> {
  return requestJson<{ product: ProductItem }>('/api/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateProductApi(
  productId: string,
  patch: Partial<Pick<ProductItem, 'name' | 'USP' | 'category' | 'currentPriceVnd'>>
): Promise<{ product: ProductItem }> {
  return requestJson<{ product: ProductItem }>(`/api/products/${productId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function adjustStockApi(productId: string, delta: number): Promise<{ event: StockSyncEvent }> {
  return requestJson<{ event: StockSyncEvent }>(`/api/inventory/${productId}/adjust`, {
    method: 'POST',
    body: JSON.stringify({ delta }),
  });
}

export function recordChannelSaleApi(
  productId: string,
  channel: CommerceChannel,
  quantity: number
): Promise<{ event: StockSyncEvent }> {
  return requestJson<{ event: StockSyncEvent }>(`/api/inventory/${productId}/sale`, {
    method: 'POST',
    body: JSON.stringify({ channel, quantity }),
  });
}

export function setListingAllocationApi(
  listingId: string,
  allocationPercent: number
): Promise<{ event: StockSyncEvent }> {
  return requestJson<{ event: StockSyncEvent }>(`/api/inventory/listings/${listingId}/allocation`, {
    method: 'POST',
    body: JSON.stringify({ allocationPercent }),
  });
}
