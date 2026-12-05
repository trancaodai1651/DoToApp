import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Menu, RefreshCw } from 'lucide-react';
import type { AdsCampaign, AgentProviderId, AutomationJob, ExecutionMode, SocialPostItem } from '../shared/types';
import {
  applyProductOptimalPriceApi,
  createAdsCampaignApi,
  createSocialPostApi,
  deleteSocialPostApi,
  fetchAutomationJobs,
  fetchBrowserAccounts,
  fetchDashboardBundle,
  fetchInventory,
  IS_TAURI,
  replySocialInteractionApi,
  saveHandoffCheckpointApi,
  triggerAgentExecutionApi,
  type BrowserAccountsSnapshot,
  type DashboardBundle,
  type InventorySnapshot,
} from './api/client';
import { eventTypeIn, live, useLiveState } from './api/events';
import { fetchApprovals } from './api/runtime';
import type { NavTabId } from './app/nav';
import { navigate, tabFromRoute, useHashRoute } from './app/route';
import { AdsCampaignStudio } from './components/AdsCampaignStudio';
import { AiAgentWorkspace } from './components/AiAgentWorkspace';
import { BrowserAccountsPanel } from './components/BrowserAccountsPanel';
import { HandoffMemoryExplorer } from './components/HandoffMemoryExplorer';
import { InventorySyncPanel } from './components/InventorySyncPanel';
import { OverviewDashboard } from './components/OverviewDashboard';
import { PricingOptimizerPanel } from './components/PricingOptimizerPanel';
import { Sidebar } from './components/Sidebar';
import { SocialOmnichannelHub } from './components/SocialOmnichannelHub';
import PrintingStudio from './components/printing/PrintingStudio';
import { AgentCenter } from './features/agents/AgentCenter';
import { ApprovalsScreen } from './features/approvals/ApprovalsScreen';
import { AuthProvider } from './features/auth/AuthProvider';
import { LoginScreen, PairScreen, SetupScreen, Splash } from './features/auth/AuthScreens';
import { useAuth } from './features/auth/authContext';
import { DeveloperStudio } from './features/dev/DeveloperStudio';
import { FileManager } from './features/files/FileManager';
import { HomeOverview } from './features/home/HomeOverview';
import { AiManagerScreen } from './features/manager/AiManagerScreen';
import { MemoryScreen } from './features/memory/MemoryScreen';
import { RemoteAccessScreen } from './features/remote/RemoteAccessScreen';
import { SettingsScreen } from './features/settings/SettingsScreen';
import { SkillsLibrary } from './features/skills/SkillsLibrary';
import { BackupScreen } from './features/system/BackupScreen';
import { GithubScreen } from './features/system/GithubScreen';
import { SystemMonitor } from './features/system/SystemMonitor';
import { TaskDetailDrawer } from './features/tasks/TaskDetailDrawer';
import { TaskManager } from './features/tasks/TaskManager';
import { TaskDrawerContext } from './features/tasks/taskDrawerContext';
import { AiUsageScreen } from './features/usage/AiUsageScreen';
import { I18nProvider } from './i18n/I18nProvider';
import { useT, useTr } from './i18n/context';
import { useResource } from './lib/hooks';
import { readStored, writeStored } from './lib/storage';
import { Loading } from './ui/primitives';

const COLLAPSED_KEY = 'doto.nav.collapsed';

/** Dữ liệu của các phân hệ Marketing/thương mại cũ (giữ nguyên hành vi trước v2). */
function useLegacyData() {
  const [bundle, setBundle] = useState<DashboardBundle | null>(null);
  const [liveBackend, setLiveBackend] = useState(false);
  const [accountsSnapshot, setAccountsSnapshot] = useState<BrowserAccountsSnapshot | null>(null);
  const [jobs, setJobs] = useState<AutomationJob[]>([]);
  const [inventory, setInventory] = useState<InventorySnapshot | null>(null);

  const refreshAutomation = useCallback(async () => {
    try {
      const [accounts, jobList, inv] = await Promise.all([fetchBrowserAccounts(), fetchAutomationJobs(), fetchInventory()]);
      setAccountsSnapshot(accounts);
      setJobs(jobList);
      setInventory(inv);
    } catch {
      setAccountsSnapshot(null);
    }
  }, []);

  const loadAll = useCallback(async () => {
    const res = await fetchDashboardBundle();
    setLiveBackend(res.liveBackendConnected);
    setBundle((prev) => (res.liveBackendConnected || !prev ? res.bundle : prev));
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => {
      void loadAll();
      void refreshAutomation();
    }, 0);
    const timer = window.setInterval(() => void refreshAutomation(), 5000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [loadAll, refreshAutomation]);

  return { bundle, setBundle, liveBackend, accountsSnapshot, jobs, inventory, refreshAutomation, loadAll };
}

function Workspace() {
  const tr = useTr();
  const route = useHashRoute();
  const activeTab = tabFromRoute(route);
  const liveState = useLiveState();
  const legacy = useLegacyData();
  const { bundle, setBundle, loadAll } = legacy;
  const [runtimeLabel, setRuntimeLabel] = useState(IS_TAURI ? 'Desktop' : 'Web');
  const [collapsed, setCollapsed] = useState(() => readStored<boolean>(COLLAPSED_KEY, false));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pricingFocusProductId, setPricingFocusProductId] = useState<string | undefined>(undefined);
  const pending = useResource(() => fetchApprovals('pending'), [], { refreshOn: eventTypeIn(['approval.']), intervalMs: 60_000 });

  useEffect(() => {
    live.start();
    return () => live.stop();
  }, []);

  useEffect(() => {
    if (!IS_TAURI) return;
    invoke<{ os: string; arch: string }>('get_desktop_runtime_info')
      .then((info) => setRuntimeLabel(`Desktop · ${info.os === 'macos' ? 'macOS' : info.os === 'windows' ? 'Windows' : info.os} (${info.arch})`))
      .catch(() => setRuntimeLabel('Desktop'));
  }, []);

  const selectTab = (tab: NavTabId) => {
    navigate(tab);
    setMobileOpen(false);
  };

  const legacyReady = (render: (b: DashboardBundle) => React.ReactNode) => (bundle ? render(bundle) : <Loading />);

  const handleCreateCampaign = async (payload: Omit<AdsCampaign, 'id' | 'createdAt' | 'metrics'>): Promise<string[]> => {
    const { campaign, stepLogs } = await createAdsCampaignApi(payload);
    setBundle((prev) => (prev ? { ...prev, campaigns: [campaign, ...prev.campaigns] } : prev));
    await loadAll();
    return stepLogs;
  };
  const handleApplyPrice = async (productId: string, newPriceVnd: number) => {
    await applyProductOptimalPriceApi(productId, newPriceVnd);
    await loadAll();
  };
  const handleCreateSocialPost = async (payload: Omit<SocialPostItem, 'id' | 'stats'>): Promise<string[]> => {
    const { post, stepLogs } = await createSocialPostApi(payload);
    setBundle((prev) => (prev ? { ...prev, socialPosts: [post, ...prev.socialPosts] } : prev));
    await loadAll();
    return stepLogs;
  };
  const handleDeletePost = async (postId: string) => {
    await deleteSocialPostApi(postId);
    setBundle((prev) => (prev ? { ...prev, socialPosts: prev.socialPosts.filter((p) => p.id !== postId) } : prev));
  };
  const handleReplyInteraction = async (interactionId: string, replyText: string, mode: ExecutionMode) => {
    await replySocialInteractionApi(interactionId, replyText, mode, 'user');
    await loadAll();
  };
  const handleExecuteAgentTask = async (agentId: AgentProviderId, prompt: string, productId: string) => {
    const res = await triggerAgentExecutionApi(agentId, prompt, productId);
    if (res.dashboard) setBundle(res.dashboard);
    else await loadAll();
  };
  const handleSaveCheckpoint = async (payload: { agentId: AgentProviderId; sessionTitle: string; completedNote: string; nextStepNote: string }) => {
    const updated = await saveHandoffCheckpointApi(payload);
    if (updated) setBundle((prev) => (prev ? { ...prev, handoff: updated } : prev));
    await loadAll();
  };

  const unreplied = bundle ? bundle.interactions.filter((i) => i.status !== 'replied').length : 0;
  const automationPending = legacy.jobs.filter((j) => j.status === 'queued' || j.status === 'running' || j.status === 'needs_human').length;
  const liveLabel: Record<string, string> = {
    idle: tr('Chưa kết nối', 'Not connected'),
    connecting: tr('Đang kết nối máy host…', 'Connecting to host…'),
    live: tr('Đã kết nối trực tiếp', 'Live'),
    reconnecting: tr('Đang kết nối lại…', 'Reconnecting…'),
    offline: tr('Máy host offline / đang ngủ', 'Host offline / asleep'),
  };

  return (
    <div className={`app-shell ${collapsed ? 'nav-collapsed' : ''}`}>
      <Sidebar
        activeTab={activeTab}
        onSelectTab={selectTab}
        badges={{ approvals: pending.data?.length ?? 0, social_hub: unreplied, browser_accounts: automationPending }}
        collapsed={collapsed}
        onToggleCollapsed={() => {
          setCollapsed((c) => {
            writeStored(COLLAPSED_KEY, !c);
            return !c;
          });
        }}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        runtimeLabel={runtimeLabel}
      />
      <div className="main-workspace">
        <header className="topbar">
          <button type="button" className="btn btn-ghost btn-sm mobile-only" aria-label="menu" onClick={() => setMobileOpen(true)}>
            <Menu size={18} />
          </button>
          <div className="topbar-meta">
            <span className={`badge ${liveState === 'live' ? 'badge-profit' : liveState === 'offline' ? 'badge-danger' : 'badge-amber'}`} data-testid="live-state">
              {liveLabel[liveState]}
            </span>
            <span className="badge badge-neutral hide-mobile">{runtimeLabel}</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm hide-mobile" onClick={() => void loadAll()}>
            <RefreshCw size={13} /> {tr('Đồng bộ', 'Sync')}
          </button>
        </header>
        {liveState === 'offline' && (
          <div className="offline-banner" role="status">
            {tr(
              'Không kết nối được máy host. Kiểm tra máy host còn bật, chưa ngủ và DoToApp đang chạy. Giao diện tự kết nối lại.',
              'Cannot reach the host. Check the host is on, awake and running DoToApp. The UI reconnects automatically.'
            )}
          </div>
        )}
        <main className="workspace-content">
          {activeTab === 'overview' && <HomeOverview />}
          {activeTab === 'ai_manager' && <AiManagerScreen />}
          {activeTab === 'agent_center' && <AgentCenter />}
          {activeTab === 'task_manager' && <TaskManager />}
          {activeTab === 'approvals' && <ApprovalsScreen />}
          {activeTab === 'ai_usage' && <AiUsageScreen />}
          {activeTab === 'printing_studio' && <PrintingStudio />}
          {activeTab === 'file_manager' && <FileManager />}
          {activeTab === 'developer_studio' && <DeveloperStudio />}
          {activeTab === 'skills_library' && <SkillsLibrary />}
          {activeTab === 'github_manager' && <GithubScreen />}
          {activeTab === 'remote_access' && <RemoteAccessScreen />}
          {activeTab === 'system_monitor' && <SystemMonitor />}
          {activeTab === 'backup' && <BackupScreen />}
          {activeTab === 'memory' && <MemoryScreen />}
          {activeTab === 'settings' && <SettingsScreen />}
          {activeTab === 'marketing_overview' &&
            legacyReady((b) => (
              <OverviewDashboard
                features={b.features}
                campaigns={b.campaigns}
                socialPosts={b.socialPosts}
                interactions={b.interactions}
                adapterSlots={b.adapterSlots}
                handoff={b.handoff}
                onNavigate={(tab) => navigate(tab as NavTabId)}
              />
            ))}
          {activeTab === 'ads_studio' &&
            legacyReady((b) => (
              <AdsCampaignStudio
                products={b.products}
                campaigns={b.campaigns}
                onCreateCampaign={handleCreateCampaign}
                onJumpToPricing={(prodId) => {
                  setPricingFocusProductId(prodId);
                  navigate('pricing_optimizer');
                }}
              />
            ))}
          {activeTab === 'pricing_optimizer' && legacyReady((b) => <PricingOptimizerPanel products={b.products} initialProductId={pricingFocusProductId} onApplyPrice={handleApplyPrice} />)}
          {activeTab === 'social_hub' &&
            legacyReady((b) => (
              <SocialOmnichannelHub
                products={b.products}
                posts={b.socialPosts}
                interactions={b.interactions}
                onCreatePost={handleCreateSocialPost}
                onDeletePost={handleDeletePost}
                onReplyInteraction={handleReplyInteraction}
              />
            ))}
          {activeTab === 'ai_agents' && legacyReady((b) => <AiAgentWorkspace agents={b.agents} products={b.products} agentRuns={b.agentRuns} onExecuteAgentTask={handleExecuteAgentTask} />)}
          {activeTab === 'browser_accounts' && <BrowserAccountsPanel live={legacy.liveBackend} snapshot={legacy.accountsSnapshot} jobs={legacy.jobs} onChanged={legacy.refreshAutomation} />}
          {activeTab === 'inventory_sync' && (
            <InventorySyncPanel
              live={legacy.liveBackend}
              inventory={legacy.inventory}
              jobs={legacy.jobs}
              onChanged={async () => {
                await legacy.refreshAutomation();
                await loadAll();
              }}
            />
          )}
          {activeTab === 'handoff_memory' && legacyReady((b) => <HandoffMemoryExplorer handoff={b.handoff} onSaveCheckpoint={handleSaveCheckpoint} />)}
        </main>
      </div>
    </div>
  );
}

function Root() {
  const t = useT();
  const auth = useAuth();
  const route = useHashRoute();
  if (auth.phase === 'loading') return <Splash text={t('common.loading')} />;
  if (route.path === 'pair' && auth.phase !== 'ready') return <PairScreen initialCode={route.params.get('code') ?? ''} />;
  if (auth.phase === 'setup') return <SetupScreen />;
  if (auth.phase === 'login') return <LoginScreen />;
  return <Workspace />;
}

function TaskDrawerHost({ children }: { children: React.ReactNode }) {
  const [taskId, setTaskId] = useState<string | null>(null);
  return (
    <TaskDrawerContext.Provider value={{ openTask: setTaskId }}>
      {children}
      {taskId && <TaskDetailDrawer taskId={taskId} onClose={() => setTaskId(null)} />}
    </TaskDrawerContext.Provider>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <TaskDrawerHost>
          <Root />
        </TaskDrawerHost>
      </AuthProvider>
    </I18nProvider>
  );
}
