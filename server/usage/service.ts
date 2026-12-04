import { PROVIDER_IDS, type ProviderId } from '../../shared/contracts/tasks';
import { getDb, nowIso, type Db } from '../core/db';
import { publishEvent } from '../core/events';
import type { QuotaDecision } from '../core/scheduler';
import { getSetting } from '../core/settings';
import { newId } from '../core/taskStore';
import { getProvider, onProviderRateLimited } from '../providers';
import type { ProviderUsage } from '../providers/types';

/**
 * AI Usage Monitor.
 * - Quota tài khoản (5h/tuần/…) chỉ lấy từ nguồn chính thức của provider (app-server, statusline,
 *   log rate-limit do server gửi về). Token đếm cục bộ KHÔNG được đổi thành % quota.
 * - Polling có giới hạn tần suất (tối thiểu 60 giây) và cache.
 * - Quyết định cho scheduler: ok / warn / restrict / stop theo ngưỡng người dùng cấu hình.
 */

export interface UsageThresholds {
  warn: number;
  restrict: number;
  stop: number;
}

export const DEFAULT_THRESHOLDS: UsageThresholds = { warn: 70, restrict: 85, stop: 95 };

const cache = new Map<ProviderId, ProviderUsage>();
const rateLimitedUntil = new Map<ProviderId, number>();
const lastFetch = new Map<ProviderId, number>();
let timer: NodeJS.Timeout | null = null;

export function thresholds(): UsageThresholds {
  return { ...DEFAULT_THRESHOLDS, ...getSetting<Partial<UsageThresholds>>('usage.thresholds', {}) };
}

export function decide(usage: ProviderUsage | undefined, limits: UsageThresholds, blockedUntil?: number, now = Date.now()): QuotaDecision {
  if (blockedUntil && blockedUntil > now) return 'stop';
  if (!usage || usage.accuracy !== 'official') return 'ok';
  const active = usage.windows.filter((w) => w.usedPercent !== null && (!w.resetsAt || Date.parse(w.resetsAt) > now));
  if (!active.length) return 'ok';
  const peak = Math.max(...active.map((w) => w.usedPercent ?? 0));
  if (peak >= limits.stop) return 'stop';
  if (peak >= limits.restrict) return 'restrict';
  if (peak >= limits.warn) return 'warn';
  return 'ok';
}

export function quotaGate(provider: ProviderId): QuotaDecision {
  return decide(cache.get(provider), thresholds(), rateLimitedUntil.get(provider));
}

function storeSnapshot(usage: ProviderUsage, db: Db): void {
  const insert = db.prepare(
    'INSERT INTO usage_snapshots (id, provider, account_hint, source, window, used_percent, reset_at, tokens, accuracy, captured_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const w of usage.windows) {
    insert.run(newId('use'), usage.provider, usage.accountHint, usage.source, w.window, w.usedPercent, w.resetsAt, null, usage.accuracy, usage.updatedAt);
  }
  for (const t of usage.tokens) {
    insert.run(newId('use'), usage.provider, usage.accountHint, usage.source, `tokens:${t.window}`, null, null, JSON.stringify(t), 'local_tokens', usage.updatedAt);
  }
  db.prepare('DELETE FROM usage_snapshots WHERE captured_at < ?').run(new Date(Date.now() - 30 * 24 * 3600_000).toISOString());
}

export async function refreshUsage(provider: ProviderId, force = false, db: Db = getDb()): Promise<ProviderUsage> {
  const minIntervalMs = Math.max(60, getSetting<number>('usage.pollSeconds', 300)) * 1000;
  const last = lastFetch.get(provider) ?? 0;
  const cached = cache.get(provider);
  if (!force && cached && Date.now() - last < minIntervalMs) return cached;
  lastFetch.set(provider, Date.now());
  let usage: ProviderUsage;
  try {
    usage = await getProvider(provider).getUsage();
  } catch (error) {
    usage = {
      provider,
      state: 'error',
      source: 'adapter',
      accuracy: 'not_available',
      accountHint: null,
      plan: null,
      windows: [],
      tokens: [],
      updatedAt: nowIso(),
      detail: error instanceof Error ? error.message : String(error),
    };
  }
  cache.set(provider, usage);
  if (usage.state === 'supported') storeSnapshot(usage, db);
  const decision = quotaGate(provider);
  if (decision !== 'ok') publishEvent('usage.threshold', { provider, decision }, {}, db);
  return usage;
}

export function markRateLimited(provider: ProviderId, detail: string, now = Date.now()): number {
  const usage = cache.get(provider);
  const resets = (usage?.windows ?? [])
    .map((w) => (w.resetsAt ? Date.parse(w.resetsAt) : NaN))
    .filter((t) => Number.isFinite(t) && t > now);
  const until = resets.length ? Math.min(...resets) : now + 15 * 60_000;
  rateLimitedUntil.set(provider, until);
  publishEvent('usage.rate_limited', { provider, until: new Date(until).toISOString(), detail });
  return until;
}

export function clearRateLimit(provider: ProviderId): void {
  rateLimitedUntil.delete(provider);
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

/** Token mà chính DoToApp ghi nhận theo agent hoặc project (từ kết quả task). */
export function localUsage(groupBy: 'agent_id' | 'project_id', sinceIso: string, db: Db = getDb()): LocalUsageRow[] {
  const rows = db
    .prepare(
      `SELECT ${groupBy} AS key, provider, COUNT(*) AS tasks,
         COALESCE(SUM(json_extract(result, '$.usage.inputTokens')), 0) AS inputTokens,
         COALESCE(SUM(json_extract(result, '$.usage.outputTokens')), 0) AS outputTokens,
         COALESCE(SUM(json_extract(result, '$.usage.cachedTokens')), 0) AS cachedTokens,
         COALESCE(SUM(json_extract(result, '$.usage.costUsd')), 0) AS costUsd
       FROM tasks WHERE result IS NOT NULL AND updated_at >= ? GROUP BY ${groupBy}, provider ORDER BY inputTokens DESC`
    )
    .all(sinceIso) as unknown as LocalUsageRow[];
  return rows;
}

export function usageOverview(): {
  thresholds: UsageThresholds;
  providers: (ProviderUsage & { decision: QuotaDecision; rateLimitedUntil: string | null })[];
  byAgent: LocalUsageRow[];
  byProject: LocalUsageRow[];
} {
  const since = new Date(Date.now() - 7 * 24 * 3600_000).toISOString();
  return {
    thresholds: thresholds(),
    providers: PROVIDER_IDS.map((id) => {
      const u = cache.get(id) ?? {
        provider: id,
        state: 'error' as const,
        source: 'chưa đọc',
        accuracy: 'not_available' as const,
        accountHint: null,
        plan: null,
        windows: [],
        tokens: [],
        updatedAt: nowIso(),
        detail: 'Chưa làm mới',
      };
      const until = rateLimitedUntil.get(id);
      return { ...u, decision: quotaGate(id), rateLimitedUntil: until && until > Date.now() ? new Date(until).toISOString() : null };
    }),
    byAgent: localUsage('agent_id', since),
    byProject: localUsage('project_id', since),
  };
}

// Provider báo hết quota khi chạy task → dừng giao việc mới cho provider đó tới lúc reset.
// Gắn ngay khi nạp module để hoạt động cả khi tắt polling.
onProviderRateLimited((provider, detail) => markRateLimited(provider, detail));

export function startUsagePolling(): void {
  if (timer) return;
  const poll = () => {
    for (const id of PROVIDER_IDS) void refreshUsage(id);
  };
  poll();
  timer = setInterval(poll, Math.max(60, getSetting<number>('usage.pollSeconds', 300)) * 1000);
  timer.unref();
}

/** Xóa cache usage và đánh dấu hết quota (dùng trong test để không rò trạng thái giữa các ca). */
export function resetUsageStateForTesting(): void {
  cache.clear();
  rateLimitedUntil.clear();
  lastFetch.clear();
}
