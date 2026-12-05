import type { CapabilityReport, ProviderId } from '../../shared/contracts/tasks';

/**
 * Giao diện chung cho Claude Code, OpenAI Codex và Google Antigravity.
 * Hàm nào runtime không hỗ trợ phải trả trạng thái `unsupported`/`not_installed`,
 * tuyệt đối không trả dữ liệu dựng sẵn.
 */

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

export interface ProviderUsageWindow {
  window: string;
  usedPercent: number | null;
  resetsAt: string | null;
  windowMinutes: number | null;
}

export interface ProviderUsage {
  provider: ProviderId;
  state: 'supported' | 'unsupported' | 'not_installed' | 'error';
  source: string;
  accuracy: 'official' | 'local_tokens' | 'not_available';
  accountHint: string | null;
  plan: string | null;
  windows: ProviderUsageWindow[];
  tokens: {
    window: string;
    inputTokens: number;
    outputTokens: number;
    cachedTokens: number;
    costUsd: number | null;
    byModel: Record<string, { inputTokens: number; outputTokens: number; cachedTokens: number }>;
  }[];
  updatedAt: string;
  detail?: string;
}

export interface ProviderStreamEvent {
  kind: 'init' | 'text' | 'tool' | 'usage' | 'result' | 'error' | 'raw' | 'rate_limit';
  text?: string;
  data?: Record<string, unknown>;
}

export interface ExecuteRequest {
  prompt: string;
  systemPrompt?: string;
  cwd: string;
  model?: string | null;
  effort?: string | null;
  /** Session provider để tiếp tục hội thoại của đúng agent instance này. */
  resumeSessionId?: string | null;
  permissionMode?: string | null;
  allowedTools?: string[];
  extraDirs?: string[];
  timeoutMs: number;
  signal: AbortSignal;
  onEvent?: (event: ProviderStreamEvent) => void;
  onPid?: (pid: number) => void;
}

export interface ExecuteResult {
  ok: boolean;
  text: string;
  sessionId: string | null;
  usage: { inputTokens?: number; outputTokens?: number; cachedTokens?: number; costUsd?: number } | null;
  exitCode: number | null;
  cancelled: boolean;
  timedOut: boolean;
  error: string | null;
  /** Lỗi xác thực/quota phát hiện từ output, để router chuyển provider khác. */
  errorKind: 'auth' | 'rate_limit' | 'invalid_option' | 'other' | null;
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

export interface ProviderAdapter {
  id: ProviderId;
  name: string;
  detectInstallation(): Promise<{ installed: boolean; executable: string | null }>;
  detectVersion(): Promise<string | null>;
  checkAuthentication(): Promise<{ state: 'yes' | 'no' | 'unknown'; detail: string }>;
  discoverModels(): Promise<DiscoveryResult<ModelInfo>>;
  discoverEfforts(model?: string | null): Promise<DiscoveryResult<string>>;
  getUsage(): Promise<ProviderUsage>;
  getCapabilities(): Promise<CapabilityReport[]>;
  executeTask(request: ExecuteRequest): Promise<ExecuteResult>;
  healthCheck(): Promise<ProviderStatus>;
}
