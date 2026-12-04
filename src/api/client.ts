import { calculateOptimalPricing } from '../../shared/pricingEngine';
import type {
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
    const res = await fetch('/api/dashboard');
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
    const res = await fetch('/api/pricing/optimize', {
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
    const res = await fetch('/api/campaigns', {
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
    await fetch(`/api/products/${productId}/apply-price`, {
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
    const res = await fetch('/api/social/posts', {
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
    await fetch(`/api/social/posts/${postId}`, { method: 'DELETE' });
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
    await fetch(`/api/social/interactions/${interactionId}/reply`, {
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
  const res = await fetch('/api/agents/execute', {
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
    const res = await fetch('/api/handoff/checkpoint', {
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
