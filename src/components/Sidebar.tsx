import {
  BarChart3,
  Bot,
  Boxes,
  Calculator,
  Clock,
  FolderGit2,
  KeyRound,
  Megaphone,
  MessageSquareShare,
  MonitorSmartphone,
} from 'lucide-react';
import type {
  AgentProviderId,
  FeatureModuleInfo,
} from '../../shared/types';

export type NavTabId =
  | 'overview'
  | 'ads_studio'
  | 'pricing_optimizer'
  | 'social_hub'
  | 'browser_accounts'
  | 'inventory_sync'
  | 'ai_agents'
  | 'handoff_memory';

interface SidebarProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  campaignCount: number;
  unrepliedCount: number;
  /** Số tác vụ trình duyệt đang chờ hoặc cần xử lý. */
  automationPendingCount: number;
  lastAgent: AgentProviderId;
  upcomingModules: FeatureModuleInfo[];
  runtimeLabel: string;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  campaignCount,
  unrepliedCount,
  automationPendingCount,
  lastAgent,
  upcomingModules,
  runtimeLabel,
}: SidebarProps) {
  const navItems: Array<{
    id: NavTabId;
    label: string;
    icon: typeof BarChart3;
    badge?: string | number;
  }> = [
    {
      id: 'overview',
      label: 'Tổng Quan Hệ Sinh Thái',
      icon: BarChart3,
    },
    {
      id: 'ads_studio',
      label: 'Chạy Ads & Bán Kính',
      icon: Megaphone,
      badge: campaignCount,
    },
    {
      id: 'pricing_optimizer',
      label: 'Tối Ưu Ads & Giá Bán',
      icon: Calculator,
    },
    {
      id: 'social_hub',
      label: 'Đăng Bài & Inbox 5 MXH',
      icon: MessageSquareShare,
      badge: unrepliedCount > 0 ? unrepliedCount : undefined,
    },
    {
      id: 'browser_accounts',
      label: 'Tài khoản & Trình duyệt',
      icon: KeyRound,
      badge: automationPendingCount > 0 ? automationPendingCount : undefined,
    },
    {
      id: 'inventory_sync',
      label: 'Kho & Đồng bộ sàn',
      icon: Boxes,
    },
    {
      id: 'ai_agents',
      label: 'Điều Phối 3 AI Agent',
      icon: Bot,
    },
    {
      id: 'handoff_memory',
      label: 'Bàn Giao & Bộ Nhớ Dự Án',
      icon: FolderGit2,
    },
  ];

  return (
    <aside className="sidebar-rail" aria-label="Điều hướng chính">
      <div className="brand-header">
        <div className="brand-mark">DT</div>
        <div>
          <div className="brand-title">DoTo OmniGrowth</div>
          <div className="brand-subtitle">Windows · macOS Universal · Web</div>
        </div>
      </div>

      <div className="nav-section-label">Phân hệ đang hoạt động</div>
      <nav className="nav-list">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              id={`nav-tab-${item.id}`}
              type="button"
              className={`nav-item-btn ${isActive ? 'active' : ''}`}
              onClick={() => onSelectTab(item.id)}
            >
              <span className="nav-item-left">
                <Icon size={17} />
                <span className="nav-item-text">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span className="nav-count-pill">{item.badge}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="nav-section-label" style={{ marginTop: 10 }}>
        Tính năng sắp ra mắt ({upcomingModules.length})
      </div>
      <div className="sidebar-upcoming-box">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {upcomingModules.map((mod) => (
            <div
              key={mod.id}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: 12,
                color: 'var(--text-on-rail-muted)',
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Clock size={13} style={{ flexShrink: 0, opacity: 0.75 }} />
                <span>{mod.title.split('(')[0].trim()}</span>
              </span>
              <span className="mono" style={{ fontSize: 10.5, opacity: 0.8 }}>
                {mod.progressPercent}%
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="sidebar-footer">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 12,
            color: 'var(--text-on-rail)',
          }}
        >
          <MonitorSmartphone size={15} />
          <span>Runtime: {runtimeLabel}</span>
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--text-on-rail-muted)' }}>
          Phiên bàn giao cuối:{' '}
          <strong className="mono" style={{ color: '#fff' }}>
            {lastAgent.toUpperCase()}
          </strong>
        </div>
      </div>
    </aside>
  );
}
