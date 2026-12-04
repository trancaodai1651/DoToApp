/**
 * Hợp đồng dữ liệu dùng chung giữa server (Task Scheduler, Agent Runtime) và giao diện.
 * Mọi trạng thái/khóa ở đây là nguồn sự thật duy nhất: server kiểm tra chuyển trạng thái
 * bằng TASK_TRANSITIONS, UI chỉ hiển thị.
 */

export const TASK_STATUSES = [
  'DRAFT',
  'PLANNING',
  'QUEUED',
  'RUNNING',
  'WAITING_APPROVAL',
  'WAITING_QUOTA',
  'WAITING_RESOURCE',
  'PAUSED',
  'RETRYING',
  'REVIEWING',
  'TESTING',
  'COMPLETED',
  'BLOCKED',
  'FAILED',
  'CANCELLED',
  'INTERRUPTED',
] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

/** Bảng chuyển trạng thái hợp lệ. Trạng thái không có trong danh sách đích là bị cấm. */
export const TASK_TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  DRAFT: ['PLANNING', 'QUEUED', 'CANCELLED'],
  PLANNING: ['QUEUED', 'WAITING_APPROVAL', 'BLOCKED', 'FAILED', 'CANCELLED'],
  QUEUED: [
    'RUNNING',
    'WAITING_APPROVAL',
    'WAITING_QUOTA',
    'WAITING_RESOURCE',
    'PAUSED',
    'BLOCKED',
    'CANCELLED',
  ],
  RUNNING: [
    'REVIEWING',
    'TESTING',
    'COMPLETED',
    'FAILED',
    'RETRYING',
    'WAITING_APPROVAL',
    'PAUSED',
    'CANCELLED',
    'INTERRUPTED',
  ],
  WAITING_APPROVAL: ['QUEUED', 'CANCELLED', 'PAUSED'],
  WAITING_QUOTA: ['QUEUED', 'CANCELLED', 'PAUSED'],
  WAITING_RESOURCE: ['QUEUED', 'CANCELLED', 'PAUSED'],
  PAUSED: ['QUEUED', 'CANCELLED'],
  RETRYING: ['QUEUED', 'FAILED', 'CANCELLED'],
  REVIEWING: ['TESTING', 'COMPLETED', 'RETRYING', 'FAILED', 'CANCELLED', 'INTERRUPTED'],
  TESTING: ['COMPLETED', 'RETRYING', 'FAILED', 'CANCELLED', 'INTERRUPTED'],
  COMPLETED: [],
  BLOCKED: ['QUEUED', 'CANCELLED'],
  FAILED: ['QUEUED'],
  CANCELLED: [],
  INTERRUPTED: ['QUEUED', 'FAILED', 'CANCELLED'],
};

export const ACTIVE_STATUSES: readonly TaskStatus[] = ['RUNNING', 'REVIEWING', 'TESTING'];
export const TERMINAL_STATUSES: readonly TaskStatus[] = ['COMPLETED', 'CANCELLED'];

export function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  return TASK_TRANSITIONS[from].includes(to);
}

export type ProviderId = 'claude_code' | 'codex' | 'antigravity';
export const PROVIDER_IDS: readonly ProviderId[] = ['claude_code', 'codex', 'antigravity'];

/** Executor quyết định task chạy bằng gì: CLI của AI provider, hoặc code deterministic nội bộ. */
export type ExecutorKind = 'provider' | 'builtin';

export interface RetryPolicy {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

export interface ResourceLimits {
  timeoutMs: number;
  maxConcurrent: number;
  /** Giới hạn RAM ước tính cho một task (MB). Scheduler dùng để từ chối khi máy thiếu RAM. */
  memoryMb?: number;
  budgetLimitUsd?: number;
}

export interface TaskPermissions {
  /** Đọc/ghi workspace của chính task (luôn có). */
  workspaceWrite: boolean;
  /** Đường dẫn repo được phép (dành cho agent lập trình, chạy trong git worktree riêng). */
  repoPaths: string[];
  network: boolean;
  /** Hành động cần phê duyệt trước (push, đăng bài, chi tiền, in...). */
  requiresApprovalFor: ApprovalAction[];
}

export type ApprovalAction =
  | 'git_push'
  | 'git_merge'
  | 'release_publish'
  | 'delete_data'
  | 'system_change'
  | 'privileged_install'
  | 'spend_money'
  | 'publish_post'
  | 'send_message'
  | 'ads_change'
  | 'print_start'
  | 'printer_motion';

export interface TaskContract {
  id: string;
  parentId: string | null;
  projectId: string;
  agentId: string;
  provider: ProviderId | null;
  model: string | null;
  effort: string | null;
  title: string;
  objective: string;
  requirements: string[];
  constraints: string[];
  inputArtifacts: string[];
  expectedOutputs: string[];
  acceptanceCriteria: string[];
  /** Tham số cho executor builtin (ví dụ productId cho Pricing Agent). */
  input: Record<string, unknown>;
  workspace: string | null;
  permissions: TaskPermissions;
  dependencies: string[];
  /** Tài nguyên cần khóa khi chạy (vd. `printer:creator5-01`, `repo:/path`). */
  resources: string[];
  priority: number;
  retryPolicy: RetryPolicy;
  timeoutMs: number;
  budgetLimitUsd: number | null;
  status: TaskStatus;
  attempts: number;
  notBefore: string | null;
  recurringMs: number | null;
  idempotencyKey: string | null;
  /** Task có thể chạy lại an toàn sau khi host khởi động lại (không gây tác dụng phụ trùng). */
  idempotent: boolean;
  executionId: string | null;
  checkpoint: Record<string, unknown> | null;
  result: TaskResult | null;
  error: string | null;
  deadLetter: boolean;
  routingReason: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskResult {
  summary: string;
  outputs: string[];
  data?: Record<string, unknown>;
  providerSessionId?: string;
  usage?: { inputTokens?: number; outputTokens?: number; cachedTokens?: number; costUsd?: number };
}

export interface TaskEvent {
  id: number;
  at: string;
  type: string;
  taskId: string | null;
  agentId: string | null;
  payload: Record<string, unknown>;
}

/** Trạng thái năng lực: không bao giờ giả lập thành công. */
export type CapabilityState = 'supported' | 'unsupported' | 'not_installed' | 'not_verified';

export interface CapabilityReport {
  name: string;
  state: CapabilityState;
  detail?: string;
}
