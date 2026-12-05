import type { AgentManifest, AgentRecord, AgentRuntimeStatus } from '../../shared/contracts/agents';
import { PROVIDER_IDS, type ProviderId } from '../../shared/contracts/tasks';
import { getDb, json, nowIso, transaction, type Db } from '../core/db';
import { audit } from '../core/events';
import type { ResolvedAgent } from '../core/scheduler';
import { AGENT_CATALOG } from './catalog';

/**
 * Agent Registry: đăng ký, cấu hình và trạng thái của từng agent.
 * - Catalog được seed vào SQLite; người dùng chỉnh provider/model/effort/skills/giới hạn qua overrides
 *   (không sửa manifest gốc), bật/tắt, clone thành agent tùy chỉnh, export/import JSON.
 * - Agent builtin chưa có handler được đăng ký tự động hiển thị là `planned`.
 * - Agent tùy chỉnh chỉ được dùng executor `provider` (không thể trỏ vào handler nội bộ tùy ý).
 */

let registeredHandlers = new Set<string>();

export function setRegisteredHandlers(keys: Iterable<string>): void {
  registeredHandlers = new Set(keys);
}

interface Row {
  id: string;
  manifest: string;
  enabled: number;
  overrides: string;
  custom: number;
  updated_at: string;
}

function effectiveManifest(base: AgentManifest, overrides: AgentRecord['overrides']): AgentManifest {
  const m: AgentManifest = { ...base, ...overrides, limits: { ...base.limits, ...(overrides.limits ?? {}) } };
  if (m.executor === 'builtin' && m.builtinHandler && !registeredHandlers.has(m.builtinHandler)) {
    return { ...m, maturity: 'planned', maturityNote: `Handler "${m.builtinHandler}" chưa được kết nối trong bản này.` };
  }
  return m;
}

function toRecord(row: Row): AgentRecord {
  const manifest = json<AgentManifest>(row.manifest, AGENT_CATALOG[0]);
  const overrides = json<AgentRecord['overrides']>(row.overrides, {});
  return { manifest: effectiveManifest(manifest, overrides), enabled: row.enabled === 1, overrides, custom: row.custom === 1, updatedAt: row.updated_at };
}

export function seedAgents(db: Db = getDb()): number {
  let changed = 0;
  transaction(db, () => {
    const upsert = db.prepare(
      `INSERT INTO agents (id, manifest, enabled, overrides, custom, version, updated_at) VALUES (?, ?, 1, '{}', 0, 1, ?)
       ON CONFLICT(id) DO UPDATE SET manifest = excluded.manifest, updated_at = excluded.updated_at
       WHERE agents.custom = 0 AND agents.manifest <> excluded.manifest`
    );
    for (const m of AGENT_CATALOG) changed += Number(upsert.run(m.id, JSON.stringify(m), nowIso()).changes);
  });
  return changed;
}

export function listAgents(db: Db = getDb()): AgentRecord[] {
  return (db.prepare('SELECT * FROM agents ORDER BY custom, id').all() as unknown as Row[]).map(toRecord);
}

export function getAgentRecord(id: string, db: Db = getDb()): AgentRecord | null {
  const row = db.prepare('SELECT * FROM agents WHERE id = ?').get(id) as Row | undefined;
  return row ? toRecord(row) : null;
}

export function resolveAgent(id: string, db: Db = getDb()): ResolvedAgent | null {
  const rec = getAgentRecord(id, db);
  return rec ? { manifest: rec.manifest, enabled: rec.enabled } : null;
}

const OVERRIDE_KEYS = ['defaultProvider', 'defaultModel', 'defaultEffort', 'allowedSkills', 'limits'] as const;

export function updateAgentOverrides(id: string, patch: Record<string, unknown>, actor: string, db: Db = getDb()): AgentRecord {
  const rec = getAgentRecord(id, db);
  if (!rec) throw new Error(`Không tìm thấy agent ${id}`);
  const next: AgentRecord['overrides'] = { ...rec.overrides };
  for (const key of OVERRIDE_KEYS) {
    if (!(key in patch)) continue;
    const value = patch[key];
    if (key === 'defaultProvider') {
      if (value !== null && !PROVIDER_IDS.includes(value as ProviderId)) throw new Error('Provider không hợp lệ');
      if (value !== null && !rec.manifest.supportedProviders.includes(value as ProviderId)) throw new Error('Agent không hỗ trợ provider này');
      next.defaultProvider = value as ProviderId | null;
    } else if (key === 'defaultModel' || key === 'defaultEffort') {
      if (value !== null && (typeof value !== 'string' || !/^[\w.:/-]{1,80}$/.test(value))) throw new Error(`${key} không hợp lệ`);
      next[key] = value as string | null;
    } else if (key === 'allowedSkills') {
      if (!Array.isArray(value) || value.some((s) => typeof s !== 'string')) throw new Error('allowedSkills phải là mảng chuỗi');
      next.allowedSkills = value as string[];
    } else if (key === 'limits') {
      const l = value as { maxConcurrent?: unknown; timeoutMs?: unknown };
      const limits = { ...rec.manifest.limits };
      if (l.maxConcurrent !== undefined) {
        if (!Number.isInteger(l.maxConcurrent) || (l.maxConcurrent as number) < 1 || (l.maxConcurrent as number) > 16) throw new Error('maxConcurrent 1–16');
        limits.maxConcurrent = l.maxConcurrent as number;
      }
      if (l.timeoutMs !== undefined) {
        if (!Number.isInteger(l.timeoutMs) || (l.timeoutMs as number) < 10_000 || (l.timeoutMs as number) > 24 * 3600_000) throw new Error('timeoutMs không hợp lệ');
        limits.timeoutMs = l.timeoutMs as number;
      }
      next.limits = limits;
    }
  }
  db.prepare('UPDATE agents SET overrides = ?, version = version + 1, updated_at = ? WHERE id = ?').run(JSON.stringify(next), nowIso(), id);
  audit(actor, 'agent.configure', id, { patch });
  return getAgentRecord(id, db)!;
}

export function setAgentEnabled(id: string, enabled: boolean, actor: string, db: Db = getDb()): AgentRecord {
  const info = db.prepare('UPDATE agents SET enabled = ?, updated_at = ? WHERE id = ?').run(enabled ? 1 : 0, nowIso(), id);
  if (!Number(info.changes)) throw new Error(`Không tìm thấy agent ${id}`);
  audit(actor, enabled ? 'agent.enable' : 'agent.disable', id);
  return getAgentRecord(id, db)!;
}

const CUSTOM_ID = /^custom_[a-z0-9_]{2,40}$/;

export function createCustomAgent(input: Partial<AgentManifest> & { id: string; name: string; description: string }, actor: string, db: Db = getDb()): AgentRecord {
  if (!CUSTOM_ID.test(input.id)) throw new Error('ID agent tùy chỉnh phải có dạng custom_<chữ thường>');
  if (getAgentRecord(input.id, db)) throw new Error('ID agent đã tồn tại');
  const base = AGENT_CATALOG.find((a) => a.id === 'personal_assistant')!;
  const manifest: AgentManifest = {
    ...base,
    id: input.id,
    name: input.name.slice(0, 80),
    nameEn: (input.nameEn ?? input.name).slice(0, 80),
    group: input.group ?? 'management',
    description: input.description.slice(0, 500),
    systemPrompt: (input.systemPrompt ?? `Bạn là ${input.name}. ${input.description}`).slice(0, 4000),
    keywords: (input.keywords ?? []).slice(0, 30).map(String),
    capabilities: (input.capabilities ?? []).slice(0, 30).map(String),
    executor: 'provider',
    builtinHandler: undefined,
    usesWorktree: Boolean(input.usesWorktree),
    memoryNamespace: `agent:${input.id}`,
    maturity: 'experimental',
    maturityNote: 'Agent tùy chỉnh do người dùng tạo.',
  };
  db.prepare('INSERT INTO agents (id, manifest, enabled, overrides, custom, version, updated_at) VALUES (?, ?, 1, ?, 1, 1, ?)').run(
    manifest.id,
    JSON.stringify(manifest),
    '{}',
    nowIso()
  );
  audit(actor, 'agent.create', manifest.id);
  return getAgentRecord(manifest.id, db)!;
}

export function cloneAgent(sourceId: string, newId: string, name: string, actor: string, db: Db = getDb()): AgentRecord {
  const src = getAgentRecord(sourceId, db);
  if (!src) throw new Error(`Không tìm thấy agent ${sourceId}`);
  if (src.manifest.executor !== 'provider') throw new Error('Chỉ clone được agent dùng AI provider');
  return createCustomAgent({ ...src.manifest, id: newId, name, description: src.manifest.description }, actor, db);
}

export function deleteCustomAgent(id: string, actor: string, db: Db = getDb()): void {
  const info = db.prepare('DELETE FROM agents WHERE id = ? AND custom = 1').run(id);
  if (!Number(info.changes)) throw new Error('Chỉ xóa được agent tùy chỉnh');
  audit(actor, 'agent.delete', id);
}

export function exportAgents(db: Db = getDb()): { version: 1; exportedAt: string; agents: { id: string; enabled: boolean; overrides: AgentRecord['overrides']; custom: AgentManifest | null }[] } {
  return {
    version: 1,
    exportedAt: nowIso(),
    agents: listAgents(db).map((a) => ({ id: a.manifest.id, enabled: a.enabled, overrides: a.overrides, custom: a.custom ? a.manifest : null })),
  };
}

export function importAgents(payload: unknown, actor: string, db: Db = getDb()): { applied: number; skipped: string[] } {
  const data = payload as ReturnType<typeof exportAgents>;
  if (!data || data.version !== 1 || !Array.isArray(data.agents)) throw new Error('File cấu hình agent không hợp lệ');
  let applied = 0;
  const skipped: string[] = [];
  transaction(db, () => {
    for (const item of data.agents) {
      try {
        if (item.custom && !getAgentRecord(item.id, db)) createCustomAgent(item.custom, actor, db);
        if (!getAgentRecord(item.id, db)) {
          skipped.push(item.id);
          continue;
        }
        updateAgentOverrides(item.id, item.overrides ?? {}, actor, db);
        setAgentEnabled(item.id, item.enabled !== false, actor, db);
        applied += 1;
      } catch {
        skipped.push(String(item.id));
      }
    }
  });
  return { applied, skipped };
}

export function agentStatuses(
  running: { taskId: string; agentId: string; step: string | null }[],
  circuitOf: (agentId: string) => string | null,
  db: Db = getDb()
): AgentRuntimeStatus[] {
  const counts = db.prepare('SELECT agent_id, status, COUNT(*) AS n FROM tasks GROUP BY agent_id, status').all() as {
    agent_id: string;
    status: string;
    n: number;
  }[];
  const lastErrors = db
    .prepare("SELECT agent_id, error FROM tasks WHERE status = 'FAILED' AND error IS NOT NULL ORDER BY updated_at DESC")
    .all() as { agent_id: string; error: string }[];
  return listAgents(db).map((a) => {
    const id = a.manifest.id;
    const c = (s: string[]) => counts.filter((r) => r.agent_id === id && s.includes(r.status)).reduce((sum, r) => sum + r.n, 0);
    const current = running.find((r) => r.agentId === id);
    const circuit = circuitOf(id);
    return {
      agentId: id,
      health: !a.enabled ? 'disabled' : a.manifest.maturity === 'planned' ? 'planned' : circuit ? 'degraded' : current ? 'busy' : 'idle',
      running: running.filter((r) => r.agentId === id).length,
      queued: c(['QUEUED', 'RETRYING']),
      waiting: c(['WAITING_APPROVAL', 'WAITING_QUOTA', 'WAITING_RESOURCE', 'PAUSED', 'BLOCKED']),
      completed: c(['COMPLETED']),
      failed: c(['FAILED']),
      currentTaskId: current?.taskId ?? null,
      currentStep: current?.step ?? null,
      lastError: lastErrors.find((e) => e.agent_id === id)?.error ?? null,
      circuitOpenUntil: circuit,
    };
  });
}
