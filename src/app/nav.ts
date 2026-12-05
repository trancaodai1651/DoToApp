import {
  Activity,
  BarChart3,
  Bot,
  Boxes,
  BrainCircuit,
  Calculator,
  CheckSquare,
  Code2,
  Database,
  FolderGit2,
  FolderOpen,
  Gauge,
  GitBranch,
  HardDriveDownload,
  KeyRound,
  LayoutDashboard,
  ListTodo,
  Megaphone,
  MessageSquareShare,
  Printer,
  Settings,
  Sparkles,
  Users,
  Wifi,
  type LucideIcon,
} from 'lucide-react';

export type NavTabId =
  | 'overview'
  | 'marketing_overview'
  | 'ai_manager'
  | 'agent_center'
  | 'task_manager'
  | 'approvals'
  | 'ai_usage'
  | 'ai_agents'
  | 'ads_studio'
  | 'pricing_optimizer'
  | 'social_hub'
  | 'browser_accounts'
  | 'inventory_sync'
  | 'printing_studio'
  | 'file_manager'
  | 'developer_studio'
  | 'skills_library'
  | 'github_manager'
  | 'remote_access'
  | 'system_monitor'
  | 'backup'
  | 'memory'
  | 'handoff_memory'
  | 'settings';

export type NavGroupId = 'overview' | 'ai' | 'business' | 'creative' | 'engineering' | 'system';

export interface NavItem {
  id: NavTabId;
  icon: LucideIcon;
}

export const NAV_GROUPS: { id: NavGroupId; items: NavItem[] }[] = [
  {
    id: 'overview',
    items: [
      { id: 'overview', icon: LayoutDashboard },
      { id: 'marketing_overview', icon: BarChart3 },
    ],
  },
  {
    id: 'ai',
    items: [
      { id: 'ai_manager', icon: BrainCircuit },
      { id: 'agent_center', icon: Users },
      { id: 'task_manager', icon: ListTodo },
      { id: 'approvals', icon: CheckSquare },
      { id: 'ai_usage', icon: Gauge },
      { id: 'ai_agents', icon: Bot },
    ],
  },
  {
    id: 'business',
    items: [
      { id: 'ads_studio', icon: Megaphone },
      { id: 'pricing_optimizer', icon: Calculator },
      { id: 'social_hub', icon: MessageSquareShare },
      { id: 'browser_accounts', icon: KeyRound },
      { id: 'inventory_sync', icon: Boxes },
    ],
  },
  {
    id: 'creative',
    items: [
      { id: 'printing_studio', icon: Printer },
      { id: 'file_manager', icon: FolderOpen },
    ],
  },
  {
    id: 'engineering',
    items: [
      { id: 'developer_studio', icon: Code2 },
      { id: 'skills_library', icon: Sparkles },
      { id: 'github_manager', icon: GitBranch },
    ],
  },
  {
    id: 'system',
    items: [
      { id: 'remote_access', icon: Wifi },
      { id: 'system_monitor', icon: Activity },
      { id: 'backup', icon: HardDriveDownload },
      { id: 'memory', icon: Database },
      { id: 'handoff_memory', icon: FolderGit2 },
      { id: 'settings', icon: Settings },
    ],
  },
];

export const ALL_TABS: NavTabId[] = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.id));

export function isNavTab(value: string): value is NavTabId {
  return (ALL_TABS as string[]).includes(value);
}
