/**
 * Lệnh gọi API runtime đa agent (agent, task, AI Manager, phê duyệt, provider, usage, hệ thống,
 * bộ nhớ) và các API mở rộng (remote, backup, GitHub). Tất cả đi qua `requestJson` để có
 * header xác thực/CSRF và mã lỗi thống nhất.
 */
import { requestJson, sendJson } from './client';
import type {
  AgentExport,
  AgentRecord,
  AgentView,
  ApprovalRecord,
  BackupStatus,
  GithubActions,
  GithubReleases,
  GithubStatus,
  ManagerRequest,
  MemoryEntry,
  MemoryHistoryItem,
  PerformanceLimits,
  PerformanceMode,
  Plan,
  ProviderConfig,
  ProviderEntry,
  ProviderId,
  RemoteStatus,
  RuntimeOverview,
  SubmitResult,
  SystemSnapshot,
  TaskContract,
  TaskDetail,
  TaskStatus,
  UsageOverview,
  UsageThresholds,
} from './types';

const enc = encodeURIComponent;

// ---------- Tổng quan & hệ thống ----------
export const fetchRuntimeOverview = () => requestJson<RuntimeOverview>('/api/runtime/overview');
export const fetchSystem = () => requestJson<SystemSnapshot>('/api/system');
export const fetchPerformance = () => requestJson<{ current: PerformanceLimits; modes: PerformanceLimits[] }>('/api/settings/performance');
export const savePerformance = (mode: PerformanceMode) => sendJson<PerformanceLimits>('/api/settings/performance', 'PUT', { mode });

// ---------- Agent ----------
export const fetchAgents = () => requestJson<{ agents: AgentView[] }>('/api/agents').then((r) => r.agents);
export const fetchAgent = (id: string) => requestJson<{ agent: AgentRecord; recentTasks: TaskContract[] }>(`/api/agents/${enc(id)}`);
export const patchAgent = (id: string, patch: Record<string, unknown>) => sendJson<{ agent: AgentRecord }>(`/api/agents/${enc(id)}`, 'PATCH', patch);
export const setAgentEnabled = (id: string, enabled: boolean) =>
  sendJson<{ agent: AgentRecord }>(`/api/agents/${enc(id)}/${enabled ? 'enable' : 'disable'}`, 'POST');
export const cloneAgent = (id: string, newId: string, name: string) => sendJson<{ agent: AgentRecord }>(`/api/agents/${enc(id)}/clone`, 'POST', { newId, name });
export const exportAgents = () => requestJson<AgentExport>('/api/agents/export');
export const importAgents = (payload: unknown) => sendJson<{ applied: number; skipped: string[] }>('/api/agents/import', 'POST', payload);

// ---------- Task ----------
export function fetchTasks(filter: { status?: TaskStatus[]; agentId?: string; projectId?: string; limit?: number } = {}): Promise<TaskContract[]> {
  const q = new URLSearchParams();
  if (filter.status?.length) q.set('status', filter.status.join(','));
  if (filter.agentId) q.set('agentId', filter.agentId);
  if (filter.projectId) q.set('projectId', filter.projectId);
  q.set('limit', String(filter.limit ?? 300));
  return requestJson<{ tasks: TaskContract[] }>(`/api/tasks?${q.toString()}`).then((r) => r.tasks);
}
export const fetchTaskDetail = (id: string) => requestJson<TaskDetail>(`/api/tasks/${enc(id)}`);
export interface NewTaskInput {
  agentId: string;
  title: string;
  objective: string;
  projectId?: string;
  provider?: ProviderId | null;
  model?: string | null;
  effort?: string | null;
  priority?: number;
}
export const createTask = (input: NewTaskInput) => sendJson<{ task: TaskContract }>('/api/tasks', 'POST', input).then((r) => r.task);
export type TaskAction = 'cancel' | 'pause' | 'resume' | 'retry';
export const taskAction = (id: string, action: TaskAction) => sendJson<{ task: TaskContract }>(`/api/tasks/${enc(id)}/${action}`, 'POST');
export const reassignTask = (id: string, agentId: string, provider: ProviderId | null | undefined) =>
  sendJson<{ task: TaskContract }>(`/api/tasks/${enc(id)}/reassign`, 'POST', provider === undefined ? { agentId } : { agentId, provider });
export const artifactPath = (taskId: string, name: string) => `/api/tasks/${enc(taskId)}/artifacts/${enc(name)}`;

// ---------- AI Manager ----------
export const previewPlan = (req: ManagerRequest) => sendJson<{ plan: Plan }>('/api/manager/plan', 'POST', req).then((r) => r.plan);
export const submitManager = (req: ManagerRequest) => sendJson<SubmitResult>('/api/manager/submit', 'POST', req);
export const fetchManagerTree = (id: string) => requestJson<{ root: TaskContract | null; tasks: TaskContract[] }>(`/api/manager/${enc(id)}/tree`);

// ---------- Phê duyệt ----------
export const fetchApprovals = (status?: 'pending' | 'approved' | 'rejected') =>
  requestJson<{ approvals: ApprovalRecord[] }>(`/api/approvals${status ? `?status=${status}` : ''}`).then((r) => r.approvals);
export const decideApproval = (id: string, approve: boolean) => sendJson<{ approval: ApprovalRecord }>(`/api/approvals/${enc(id)}/decide`, 'POST', { approve });

// ---------- Provider & usage ----------
export const fetchProviders = (refresh = false) =>
  requestJson<{ providers: ProviderEntry[] }>(`/api/providers${refresh ? '?refresh=1' : ''}`).then((r) => r.providers);
export const saveProviderConfig = (id: ProviderId, config: ProviderConfig) => sendJson<{ provider: unknown }>(`/api/providers/${enc(id)}/config`, 'PUT', config);
export const fetchUsage = () => requestJson<UsageOverview>('/api/usage');
export const refreshUsage = () => sendJson<UsageOverview>('/api/usage/refresh', 'POST');
export const saveThresholds = (t: UsageThresholds) => sendJson<UsageOverview>('/api/usage/thresholds', 'PUT', t);

// ---------- Bộ nhớ ----------
export const fetchMemory = (namespace: string) => requestJson<{ entries: MemoryEntry[] }>(`/api/memory?namespace=${enc(namespace)}`).then((r) => r.entries);
export const searchMemory = (q: string, projectId: string) =>
  requestJson<{ entries: MemoryEntry[] }>(`/api/memory/search?q=${enc(q)}&projectId=${enc(projectId)}`).then((r) => r.entries);
export const fetchMemoryHistory = (namespace: string, key: string) =>
  requestJson<{ history: MemoryHistoryItem[] }>(`/api/memory/${enc(namespace)}/${enc(key)}/history`).then((r) => r.history);
export const putMemory = (namespace: string, key: string, value: string, expectedVersion?: number) =>
  sendJson<{ entry: MemoryEntry }>('/api/memory', 'PUT', { namespace, key, value, expectedVersion }).then((r) => r.entry);

// ---------- Truy cập từ xa ----------
export const fetchRemoteStatus = () => requestJson<RemoteStatus>('/api/remote/status');
export const setLanEnabled = (enabled: boolean) => sendJson<unknown>('/api/remote/lan', 'PUT', { enabled });
export const setTailscaleServe = (enabled: boolean) => sendJson<unknown>('/api/remote/tailscale/serve', 'POST', { enabled });
export const createCloudflareProfile = (p: { name: string; hostname: string; localPort: number; tunnelToken?: string }) =>
  sendJson<unknown>('/api/remote/cloudflare/profiles', 'POST', p);
export const cloudflareAction = (id: string, action: 'start' | 'stop') => sendJson<unknown>(`/api/remote/cloudflare/profiles/${enc(id)}/${action}`, 'POST');
export const deleteCloudflareProfile = (id: string) => sendJson<unknown>(`/api/remote/cloudflare/profiles/${enc(id)}`, 'DELETE');
export const fetchCloudflareLogs = (id: string) => requestJson<{ lines: string[] }>(`/api/remote/cloudflare/profiles/${enc(id)}/logs`).then((r) => r.lines);
export const qrPath = (text: string) => `/api/remote/qr?text=${enc(text)}`;

// ---------- Sao lưu ----------
export const fetchBackupStatus = () => requestJson<BackupStatus>('/api/backup/status');
export const saveBackupConfig = (destination: string) => sendJson<unknown>('/api/backup/config', 'PUT', { destination });
export const runBackup = () => sendJson<{ task: TaskContract }>('/api/backup/run', 'POST');

// ---------- GitHub / Build ----------
export const fetchGithubStatus = () => requestJson<GithubStatus>('/api/github/status');
export const fetchGithubActions = () => requestJson<GithubActions>('/api/github/actions');
export const fetchGithubReleases = () => requestJson<GithubReleases>('/api/github/releases');
