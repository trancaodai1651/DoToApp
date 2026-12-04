import type {
  ApprovalAction,
  ExecutorKind,
  ProviderId,
  ResourceLimits,
  RetryPolicy,
} from './tasks';

export type AgentGroup =
  | 'management'
  | 'marketing'
  | 'advertising'
  | 'social'
  | 'ecommerce'
  | 'finance'
  | 'creative'
  | 'development'
  | 'printing'
  | 'system';

/**
 * - active: có công cụ thực thi thật và đã có kiểm thử.
 * - experimental: có công cụ thật nhưng chưa kiểm chứng đủ (vd. cần tài khoản/thiết bị thật).
 * - planned: chỉ có định nghĩa; giao task sẽ bị từ chối với lý do rõ ràng.
 */
export type AgentMaturity = 'active' | 'experimental' | 'planned';

export interface AgentManifest {
  id: string;
  name: string;
  nameEn: string;
  group: AgentGroup;
  description: string;
  systemPrompt: string;
  capabilities: string[];
  /** Từ khóa (vi/en) để router deterministic nhận diện công việc. */
  keywords: string[];
  executor: ExecutorKind;
  /** Tên handler builtin khi executor = builtin. */
  builtinHandler?: string;
  supportedProviders: ProviderId[];
  defaultProvider: ProviderId | null;
  defaultModel: string | null;
  defaultEffort: string | null;
  allowedSkills: string[];
  allowedTools: string[];
  approvalRequiredFor: ApprovalAction[];
  /** Agent lập trình chạy trong git worktree riêng. */
  usesWorktree: boolean;
  memoryNamespace: string;
  limits: ResourceLimits;
  retry: RetryPolicy;
  maturity: AgentMaturity;
  maturityNote?: string;
  version: string;
}

export interface AgentRecord {
  manifest: AgentManifest;
  enabled: boolean;
  /** Người dùng chỉnh provider/model/effort riêng cho agent. */
  overrides: Partial<Pick<AgentManifest, 'defaultProvider' | 'defaultModel' | 'defaultEffort' | 'allowedSkills' | 'limits'>>;
  custom: boolean;
  updatedAt: string;
}

export interface AgentRuntimeStatus {
  agentId: string;
  health: 'idle' | 'busy' | 'degraded' | 'disabled' | 'planned';
  running: number;
  queued: number;
  waiting: number;
  completed: number;
  failed: number;
  currentTaskId: string | null;
  currentStep: string | null;
  lastError: string | null;
  circuitOpenUntil: string | null;
}
