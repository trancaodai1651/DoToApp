/**
 * Kiểu dữ liệu phía giao diện, phản chiếu đúng response của server (`server/routes/runtime.ts`
 * và các API remote/backup/github/auth). Kiểu task/agent lấy trực tiếp từ `shared/contracts`.
 * Các kiểu nằm trong `server/` được chép lại ở đây vì cấu hình TypeScript của giao diện
 * không biên dịch mã Node.
 */
import type { AgentGroup, AgentManifest, AgentMaturity, AgentRecord, AgentRuntimeStatus } from '../../shared/contracts/agents';
import type { ApprovalAction, CapabilityReport, ProviderId, TaskContract, TaskEvent, TaskStatus } from '../../shared/contracts/tasks';

export type {
  AgentGroup,
  AgentManifest,
  AgentMaturity,
  AgentRecord,
  AgentRuntimeStatus,
  ApprovalAction,
  CapabilityReport,
  ProviderId,
  TaskContract,
  TaskEvent,
  TaskStatus,
};

export type Role = 'owner' | 'operator' | 'viewer';

export interface AuthStatus {
  setupRequired: boolean;
  authenticated: boolean;
  user: { username: string; role: Role } | null;
  csrfToken: string | null;
  via: 'local_token' | 'session' | null;
}

export interface PairingCode {
  code: string;
  expiresAt: string;
  pairUrl: string;
}

export interface DeviceRecord {
  id: string;
  name: string;
  userAgent: string;
  pairedAt: string;
  lastSeenAt: string | null;
  revokedAt: string | null;
  username: string;
  role: Role;
}

export interface UserRecord {
  username: string;
  role: Role;
  createdAt?: string;
}

// ---------- Agent ----------
export interface AgentView extends AgentRecord {
  status?: AgentRuntimeStatus;
}

export interface AgentExport {
  version: 1;
  exportedAt: string;
  agents: { id: string; enabled: boolean; overrides: AgentRecord['overrides']; custom: AgentManifest | null }[];
}

// ---------- Task ----------
export interface ExecutionRow {
  id: string;
  task_id: string;
  attempt: number;
  pid: number | null;
  status: string;
  exit_code: number | null;
  started_at: string;
  heartbeat_at: string | null;
  finished_at: string | null;
  log_path: string | null;
}

export interface ApprovalRecord {
  id: string;
  taskId: string | null;
  action: ApprovalAction;
  summary: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
}

export interface TaskDetail {
  task: TaskContract;
  executions: ExecutionRow[];
  approvals: ApprovalRecord[];
  outputs: string[];
  events: TaskEvent[];
}

// ---------- AI Manager ----------
export type DispatchMode = 'manual' | 'auto_model' | 'auto_agent' | 'full_auto' | 'multi_agent';
export const DISPATCH_MODES: DispatchMode[] = ['manual', 'auto_model', 'auto_agent', 'full_auto', 'multi_agent'];

export interface PlannedSubtask {
  key: string;
  agentId: string;
  title: string;
  objective: string;
  dependsOn: string[];
  provider: ProviderId | null;
  model: string | null;
  effort: string | null;
  complexity: 'simple' | 'standard' | 'complex';
  reasons: string[];
  input: Record<string, unknown>;
}

export interface Plan {
  mode: DispatchMode;
  projectId: string;
  planner: 'deterministic' | 'provider';
  subtasks: PlannedSubtask[];
  warnings: string[];
}

export interface ManagerRequest {
  request: string;
  projectId: string;
  mode: DispatchMode;
  agentId?: string | null;
  provider?: ProviderId | null;
  model?: string | null;
  effort?: string | null;
  planner?: 'deterministic' | 'provider';
  plannerProvider?: ProviderId | null;
  repoPath?: string | null;
}

export interface SubmitResult {
  plan: Plan;
  managerTask: TaskContract | null;
  tasks: TaskContract[];
}

// ---------- Provider & usage ----------
export interface ModelInfo {
  id: string;
  label?: string;
  efforts?: string[];
  defaultEffort?: string;
}

export interface DiscoveryResult<T> {
  state: 'supported' | 'unsupported' | 'not_installed' | 'error';
  source: string;
  items: T[];
  detail?: string;
}

export interface ProviderStatus {
  id: ProviderId;
  name: string;
  installed: boolean;
  executable: string | null;
  version: string | null;
  authenticated: 'yes' | 'no' | 'unknown';
  authDetail: string;
  capabilities: CapabilityReport[];
  checkedAt: string;
}

export interface ProviderConfig {
  executable?: string;
  models?: string[];
  enabled?: boolean;
  headlessArgs?: string[];
  permissionMode?: string;
}

/** status/models/efforts chỉ có sau khi server đã dò provider ít nhất một lần. */
export interface ProviderEntry {
  id: ProviderId;
  config: ProviderConfig;
  status?: ProviderStatus;
  models?: DiscoveryResult<ModelInfo>;
  efforts?: DiscoveryResult<string>;
  refreshedAt?: number;
}

export interface ProviderUsageWindow {
  window: string;
  usedPercent: number | null;
  resetsAt: string | null;
  windowMinutes: number | null;
}

export interface TokenWindow {
  window: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  costUsd: number | null;
  byModel: Record<string, { inputTokens: number; outputTokens: number; cachedTokens: number }>;
}

export type QuotaDecision = 'ok' | 'warn' | 'restrict' | 'stop';

export interface ProviderUsage {
  provider: ProviderId;
  state: 'supported' | 'unsupported' | 'not_installed' | 'error';
  source: string;
  accuracy: 'official' | 'local_tokens' | 'not_available';
  accountHint: string | null;
  plan: string | null;
  windows: ProviderUsageWindow[];
  tokens: TokenWindow[];
  updatedAt: string;
  detail?: string;
  decision: QuotaDecision;
  rateLimitedUntil: string | null;
}

export interface UsageThresholds {
  warn: number;
  restrict: number;
  stop: number;
}

export interface LocalUsageRow {
  key: string;
  provider: string | null;
  tasks: number;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  costUsd: number;
}

export interface UsageOverview {
  thresholds: UsageThresholds;
  providers: ProviderUsage[];
  byAgent: LocalUsageRow[];
  byProject: LocalUsageRow[];
}

// ---------- Hệ thống ----------
export type PerformanceMode = 'light' | 'balanced' | 'max';

export interface PerformanceLimits {
  mode: PerformanceMode;
  globalConcurrency: number;
  memoryCeiling: number;
  providerConcurrency: number;
}

export interface RunningExecution {
  taskId: string;
  agentId: string;
  provider: ProviderId | null;
  pid: number | null;
  step: string | null;
  startedAt: string;
}

export interface LockInfo {
  resource: string;
  owner: string;
  leaseUntil: number;
  acquiredAt: string;
}

export interface RuntimeOverview {
  counts: Partial<Record<TaskStatus, number>>;
  running: RunningExecution[];
  limits: PerformanceLimits;
  locks: LockInfo[];
  pendingApprovals: number;
}

export interface GpuInfo {
  name: string;
  vramMb: number | null;
  unifiedMemory: boolean;
}

export interface SystemSnapshot {
  capturedAt: string;
  os: { platform: string; release: string; arch: string; hostname: string; appleSilicon: boolean };
  cpu: { model: string; cores: number; usagePercent: number; loadAvg: number[] };
  memory: { totalMb: number; freeMb: number; usedPercent: number };
  disk: { path: string; totalGb: number | null; freeGb: number | null; source: string };
  network: { interfaces: { name: string; address: string; family: string; internal: boolean }[]; throughput: 'not_available' };
  gpu: { devices: GpuInfo[]; source: string };
  uptimeSec: number;
}

// ---------- Bộ nhớ ----------
export interface MemoryEntry {
  namespace: string;
  key: string;
  value: string;
  version: number;
  author: string;
  updatedAt: string;
}

export interface MemoryHistoryItem {
  version: number;
  author: string;
  at: string;
  value: string;
}

// ---------- Truy cập từ xa ----------
export interface CloudflareProfile {
  id: string;
  name: string;
  hostname: string;
  localPort: number;
  running: boolean;
  lastError: string | null;
}

export interface RemoteStatus {
  bind: { host: string; port: number; lanEnabled: boolean };
  lanUrls: string[];
  tailscale: {
    installed: boolean;
    version: string | null;
    loggedIn: boolean;
    ips: string[];
    magicDns: string | null;
    serveUrl: string | null;
    detail: string;
  };
  cloudflared: { installed: boolean; version: string | null; detail: string; profiles: CloudflareProfile[] };
}

// ---------- Sao lưu ----------
export interface BackupStatus {
  destination: string | null;
  lastRun: { taskId: string; status: string; at: string; target: string; sha: string | null; ok: boolean } | null;
}

// ---------- GitHub / Build ----------
export interface GithubStatus {
  repoPath: string;
  branch: string;
  ahead: number;
  behind: number;
  changedFiles: number;
  lastCommit: { sha: string; message: string; at: string } | null;
  remote: string | null;
}

export interface GithubRun {
  id: number | string;
  name: string;
  status: string;
  conclusion: string | null;
  branch: string;
  event: string;
  createdAt: string;
  url: string;
}

export interface GithubActions {
  state: 'supported' | 'unsupported';
  detail?: string;
  runs: GithubRun[];
}

export interface GithubRelease {
  tag: string;
  name: string;
  prerelease: boolean;
  draft: boolean;
  publishedAt: string | null;
  url: string;
  assets: { name: string; size: number; url: string }[];
}

export interface GithubReleases {
  state: 'supported' | 'unsupported';
  detail?: string;
  releases: GithubRelease[];
}
