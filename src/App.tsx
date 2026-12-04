import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  CheckCircle2,
  Laptop,
  RefreshCw,
  Wifi,
} from 'lucide-react';
import type {
  AdsCampaign,
  AgentProviderId,
  ExecutionMode,
  SocialPostItem,
} from '../shared/types';
import {
  applyProductOptimalPriceApi,
  createAdsCampaignApi,
  createSocialPostApi,
  deleteSocialPostApi,
  fetchDashboardBundle,
  replySocialInteractionApi,
  saveHandoffCheckpointApi,
  triggerAgentExecutionApi,
  type DashboardBundle,
} from './api/client';
import { AdsCampaignStudio } from './components/AdsCampaignStudio';
import { AiAgentWorkspace } from './components/AiAgentWorkspace';
import { HandoffMemoryExplorer } from './components/HandoffMemoryExplorer';
import { OverviewDashboard } from './components/OverviewDashboard';
import { PricingOptimizerPanel } from './components/PricingOptimizerPanel';
import { Sidebar, type NavTabId } from './components/Sidebar';
import { SocialOmnichannelHub } from './components/SocialOmnichannelHub';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTabId>('overview');
  const [pricingFocusProductId, setPricingFocusProductId] = useState<
    string | undefined
  >(undefined);
  const [bundle, setBundle] = useState<DashboardBundle | null>(null);
  const [liveBackend, setLiveBackend] = useState<boolean>(false);
  const [runtimeLabel, setRuntimeLabel] = useState<string>('Web App');

  const loadAll = useCallback(async () => {
    const res = await fetchDashboardBundle();
    setLiveBackend(res.liveBackendConnected);
    setBundle((prev) => (res.liveBackendConnected || !prev ? res.bundle : prev));
  }, []);

  useEffect(() => {
    void loadAll();

    // Detect Tauri v2 Desktop shell (Windows x64 or macOS Universal)
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      invoke<{ os: string; arch: string }>('get_desktop_runtime_info')
        .then((info) => {
          const osName =
            info.os === 'macos'
              ? `macOS Universal (${info.arch})`
              : info.os === 'windows'
                ? `Windows (${info.arch})`
                : `${info.os} (${info.arch})`;
          setRuntimeLabel(`Desktop · ${osName}`);
        })
        .catch(() => {
          setRuntimeLabel('Tauri Desktop');
        });
    }
  }, [loadAll]);

  if (!bundle) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          fontWeight: 600,
        }}
      >
        Đang khởi tạo DoTo OmniGrowth & đồng bộ Bộ Nhớ Dự Án...
      </div>
    );
  }

  const upcomingModules = bundle.features.filter(
    (f) => f.category === 'upcoming'
  );
  const unrepliedCount = bundle.interactions.filter(
    (i) => i.status !== 'replied'
  ).length;

  const handleCreateCampaign = async (
    payload: Omit<AdsCampaign, 'id' | 'createdAt' | 'metrics'>
  ): Promise<string[]> => {
    const { campaign, stepLogs } = await createAdsCampaignApi(payload);
    setBundle((prev) =>
      prev ? { ...prev, campaigns: [campaign, ...prev.campaigns] } : prev
    );
    await loadAll();
    return stepLogs;
  };

  const handleApplyPrice = async (productId: string, newPriceVnd: number) => {
    await applyProductOptimalPriceApi(productId, newPriceVnd);
    setBundle((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        products: prev.products.map((p) =>
          p.id === productId
            ? { ...p, recommendedPriceVnd: newPriceVnd, currentPriceVnd: newPriceVnd }
            : p
        ),
      };
    });
    await loadAll();
  };

  const handleCreateSocialPost = async (
    payload: Omit<SocialPostItem, 'id' | 'stats'>
  ): Promise<string[]> => {
    const { post, stepLogs } = await createSocialPostApi(payload);
    setBundle((prev) =>
      prev ? { ...prev, socialPosts: [post, ...prev.socialPosts] } : prev
    );
    await loadAll();
    return stepLogs;
  };

  const handleDeletePost = async (postId: string) => {
    await deleteSocialPostApi(postId);
    setBundle((prev) =>
      prev
        ? {
            ...prev,
            socialPosts: prev.socialPosts.filter((p) => p.id !== postId),
          }
        : prev
    );
  };

  const handleReplyInteraction = async (
    interactionId: string,
    replyText: string,
    mode: ExecutionMode
  ) => {
    await replySocialInteractionApi(interactionId, replyText, mode, 'user');
    setBundle((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        interactions: prev.interactions.map((i) =>
          i.id === interactionId
            ? {
                ...i,
                status: 'replied',
                finalReply: replyText,
                repliedVia: mode,
              }
            : i
        ),
      };
    });
    await loadAll();
  };

  const handleExecuteAgentTask = async (
    agentId: AgentProviderId,
    prompt: string,
    productId: string
  ) => {
    const res = await triggerAgentExecutionApi(agentId, prompt, productId);
    if (res.dashboard) {
      setBundle(res.dashboard);
    } else {
      await loadAll();
    }
  };

  const handleSaveCheckpoint = async (payload: {
    agentId: AgentProviderId;
    sessionTitle: string;
    completedNote: string;
    nextStepNote: string;
  }) => {
    const updated = await saveHandoffCheckpointApi(payload);
    if (updated) {
      setBundle((prev) => (prev ? { ...prev, handoff: updated } : prev));
    }
    await loadAll();
  };

  return (
    <div className="app-shell">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        campaignCount={bundle.campaigns.length}
        unrepliedCount={unrepliedCount}
        lastAgent={bundle.handoff.lastAgent}
        upcomingModules={upcomingModules}
        runtimeLabel={runtimeLabel}
      />

      <div className="main-workspace">
        <header className="topbar">
          <div className="topbar-meta">
            <span className="badge badge-neutral">
              <Laptop size={12} /> Đa nền tảng: Windows · macOS Universal · Web
            </span>
            <span
              className={`badge ${liveBackend ? 'badge-profit' : 'badge-amber'}`}
            >
              <Wifi size={12} />
              {liveBackend
                ? 'Automation & Agent Worker: Đang kết nối thực'
                : 'Chế độ Web Độc lập (Sandbox)'}
            </span>
            <span className="badge badge-info">
              <CheckCircle2 size={12} /> Bàn giao gần nhất:{' '}
              {bundle.handoff.lastAgent.toUpperCase()}
            </span>
          </div>

          <button
            id="btn-refresh-state"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void loadAll()}
          >
            <RefreshCw size={13} /> Đồng bộ Bộ nhớ
          </button>
        </header>

        <main className="workspace-content">
          {activeTab === 'overview' && (
            <OverviewDashboard
              features={bundle.features}
              campaigns={bundle.campaigns}
              socialPosts={bundle.socialPosts}
              interactions={bundle.interactions}
              adapterSlots={bundle.adapterSlots}
              handoff={bundle.handoff}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'ads_studio' && (
            <AdsCampaignStudio
              products={bundle.products}
              campaigns={bundle.campaigns}
              onCreateCampaign={handleCreateCampaign}
              onJumpToPricing={(prodId) => {
                setPricingFocusProductId(prodId);
                setActiveTab('pricing_optimizer');
              }}
            />
          )}

          {activeTab === 'pricing_optimizer' && (
            <PricingOptimizerPanel
              products={bundle.products}
              initialProductId={pricingFocusProductId}
              onApplyPrice={handleApplyPrice}
            />
          )}

          {activeTab === 'social_hub' && (
            <SocialOmnichannelHub
              products={bundle.products}
              posts={bundle.socialPosts}
              interactions={bundle.interactions}
              onCreatePost={handleCreateSocialPost}
              onDeletePost={handleDeletePost}
              onReplyInteraction={handleReplyInteraction}
            />
          )}

          {activeTab === 'ai_agents' && (
            <AiAgentWorkspace
              agents={bundle.agents}
              products={bundle.products}
              agentRuns={bundle.agentRuns}
              onExecuteAgentTask={handleExecuteAgentTask}
            />
          )}

          {activeTab === 'handoff_memory' && (
            <HandoffMemoryExplorer
              handoff={bundle.handoff}
              onSaveCheckpoint={handleSaveCheckpoint}
            />
          )}
        </main>
      </div>
    </div>
  );
}
