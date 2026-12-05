import { useState } from 'react';
import { ChevronDown, ChevronsLeft, ChevronsRight, LogOut, MonitorSmartphone, UserRound, X } from 'lucide-react';
import { NAV_GROUPS, type NavGroupId, type NavTabId } from '../app/nav';
import { useAuth } from '../features/auth/authContext';
import { useT, type TKey } from '../i18n/context';
import { readStored, writeStored } from '../lib/storage';

export type { NavTabId } from '../app/nav';

interface SidebarProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  /** Số hiển thị cạnh mục menu (phê duyệt chờ, bình luận chưa trả lời...). */
  badges: Partial<Record<NavTabId, number>>;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  runtimeLabel: string;
}

const GROUPS_KEY = 'doto.nav.closedGroups';

export function Sidebar({ activeTab, onSelectTab, badges, collapsed, onToggleCollapsed, mobileOpen, onCloseMobile, runtimeLabel }: SidebarProps) {
  const t = useT();
  const auth = useAuth();
  const [closed, setClosed] = useState<NavGroupId[]>(() => readStored<NavGroupId[]>(GROUPS_KEY, []));

  const toggleGroup = (id: NavGroupId) => {
    setClosed((prev) => {
      const next = prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id];
      writeStored(GROUPS_KEY, next);
      return next;
    });
  };

  return (
    <>
      <div className={`sidebar-backdrop ${mobileOpen ? 'show' : ''}`} onClick={onCloseMobile} aria-hidden="true" />
      <aside className={`sidebar-rail ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`} aria-label={t('nav.aria')}>
        <div className="brand-header">
          <div className="brand-mark">DT</div>
          <div className="brand-text">
            <div className="brand-title">DoTo OmniGrowth</div>
            <div className="brand-subtitle">Windows · macOS · Web</div>
          </div>
          <button type="button" className="icon-btn rail-close" onClick={onCloseMobile} aria-label={t('common.close')}>
            <X size={16} />
          </button>
        </div>

        <nav className="nav-groups">
          {NAV_GROUPS.map((group) => {
            const isClosed = closed.includes(group.id) && !collapsed;
            const containsActive = group.items.some((i) => i.id === activeTab);
            return (
              <div className="nav-group" key={group.id}>
                <button
                  type="button"
                  className="nav-group-toggle"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={!isClosed}
                  id={`nav-group-${group.id}`}
                >
                  <span>{t(`navGroup.${group.id}` as TKey)}</span>
                  <ChevronDown size={13} className={isClosed ? 'rot' : ''} />
                </button>
                {(!isClosed || containsActive) && (
                  <div className="nav-list">
                    {group.items
                      .filter((item) => !isClosed || item.id === activeTab)
                      .map((item) => {
                        const Icon = item.icon;
                        const label = t(`nav.${item.id}` as TKey);
                        const badge = badges[item.id];
                        return (
                          <button
                            key={item.id}
                            id={`nav-tab-${item.id}`}
                            type="button"
                            className={`nav-item-btn ${activeTab === item.id ? 'active' : ''}`}
                            onClick={() => onSelectTab(item.id)}
                            title={collapsed ? label : undefined}
                            aria-current={activeTab === item.id ? 'page' : undefined}
                          >
                            <span className="nav-item-left">
                              <Icon size={17} />
                              <span className="nav-item-text">{label}</span>
                            </span>
                            {badge !== undefined && badge > 0 && <span className="nav-count-pill">{badge}</span>}
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="rail-meta" title={runtimeLabel}>
            <MonitorSmartphone size={15} />
            <span className="rail-meta-text">{runtimeLabel}</span>
          </div>
          {auth.authEnabled && (
            <div className="rail-meta">
              <UserRound size={15} />
              <span className="rail-meta-text">
                {auth.username ?? t('auth.localOwner')} · {t(`role.${auth.role}` as TKey)}
              </span>
            </div>
          )}
          <div className="rail-actions">
            {auth.authEnabled && auth.status?.via !== 'local_token' && (
              <button type="button" id="btn-logout" className="nav-item-btn" onClick={() => void auth.logout()} title={t('auth.logout')}>
                <span className="nav-item-left">
                  <LogOut size={16} />
                  <span className="nav-item-text">{t('auth.logout')}</span>
                </span>
              </button>
            )}
            <button type="button" className="nav-item-btn rail-collapse" onClick={onToggleCollapsed} title={collapsed ? t('nav.expand') : t('nav.collapse')}>
              <span className="nav-item-left">
                {collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
                <span className="nav-item-text">{t('nav.collapse')}</span>
              </span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
