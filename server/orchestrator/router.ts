import type { AgentManifest, AgentRecord } from '../../shared/contracts/agents';
import { PROVIDER_IDS, type ProviderId } from '../../shared/contracts/tasks';
import { getDb, type Db } from '../core/db';
import type { QuotaDecision } from '../core/scheduler';
import { getSetting } from '../core/settings';
import type { ProviderCatalogEntry } from '../providers/state';

/**
 * Router deterministic của AI Manager:
 * - Chọn agent theo từ khóa trong manifest (giải thích được, không đoán ngẫu nhiên).
 * - Chia yêu cầu nhiều bước thành DAG: câu nối "rồi/sau đó/then" tạo phụ thuộc tuần tự,
 *   các câu còn lại chạy song song.
 * - Chọn provider theo: được phép, đã cài, quota, tỉ lệ thành công lịch sử, ưu tiên người dùng.
 * - Chọn model/effort CHỈ từ danh sách provider công bố; không có dữ liệu thì để CLI tự chọn.
 * Mọi lựa chọn kèm lý do để lưu vào task.
 */

export type DispatchMode = 'manual' | 'auto_model' | 'auto_agent' | 'full_auto' | 'multi_agent';
export const DISPATCH_MODES: DispatchMode[] = ['manual', 'auto_model', 'auto_agent', 'full_auto', 'multi_agent'];
export type Complexity = 'simple' | 'standard' | 'complex';

export interface RouteRequest {
  request: string;
  projectId: string;
  mode: DispatchMode;
  agentId?: string | null;
  provider?: ProviderId | null;
  model?: string | null;
  effort?: string | null;
  allowedProviders?: ProviderId[];
  input?: Record<string, unknown>;
}

export interface PlannedSubtask {
  key: string;
  agentId: string;
  title: string;
  objective: string;
  dependsOn: string[];
  provider: ProviderId | null;
  model: string | null;
  effort: string | null;
  complexity: Complexity;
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

export interface RouterContext {
  agents: AgentRecord[];
  providers: Partial<Record<ProviderId, ProviderCatalogEntry>>;
  quota: (p: ProviderId) => QuotaDecision;
  successRate?: (p: ProviderId) => number | null;
}

export function normalize(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function complexityOf(text: string): Complexity {
  const t = normalize(text);
  const words = t.split(' ').length;
  if (/(kiến trúc|architecture|refactor|bảo mật|security|migration|tích hợp|integrat|toàn bộ|hệ thống|đa nền tảng|concurren|song song)/.test(t) || words > 80) {
    return 'complex';
  }
  return words < 14 ? 'simple' : 'standard';
}

export function scoreAgent(text: string, agent: AgentManifest): { score: number; matched: string[] } {
  const t = normalize(text);
  const matched = agent.keywords.filter((k) => t.includes(normalize(k)));
  // Từ khóa dài/cụ thể có trọng số cao hơn từ khóa chung.
  const score = matched.reduce((s, k) => s + Math.min(4, k.split(' ').length + (k.length > 8 ? 1 : 0)), 0);
  return { score, matched };
}

export function pickAgent(text: string, agents: AgentRecord[]): { agent: AgentManifest | null; reasons: string[] } {
  const usable = agents.filter((a) => a.enabled && a.manifest.maturity !== 'planned' && a.manifest.id !== 'ai_manager');
  const ranked = usable
    .map((a) => ({ a: a.manifest, ...scoreAgent(text, a.manifest) }))
    .filter((r) => r.score > 0)
    .sort((x, y) => y.score - x.score || x.a.id.localeCompare(y.a.id));
  if (!ranked.length) {
    const fallback = usable.find((a) => a.manifest.id === 'personal_assistant')?.manifest ?? null;
    return { agent: fallback, reasons: ['Không khớp từ khóa agent chuyên biệt nào → giao Trợ lý cá nhân'] };
  }
  const best = ranked[0];
  const plannedMatch = agents
    .filter((a) => a.manifest.maturity === 'planned' && scoreAgent(text, a.manifest).score > best.score)
    .map((a) => a.manifest.name);
  const reasons = [`Khớp từ khóa của ${best.a.name}: ${best.matched.join(', ')}`];
  if (plannedMatch.length) reasons.push(`Agent phù hợp hơn nhưng chưa có công cụ: ${plannedMatch.join(', ')}`);
  return { agent: best.a, reasons };
}

export function splitRequest(text: string): { text: string; afterPrevious: boolean }[] {
  const parts: { text: string; afterPrevious: boolean }[] = [];
  const sentences = text
    .split(/\n+|;\s*|(?<=[.!?])\s+(?=[A-ZÀ-Ỹa-zà-ỹ0-9])/u)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const sentence of sentences) {
    const chunks = sentence.split(/\s*(?:,\s*)?\b(?:rồi|sau đó|tiếp theo|and then|then)\b\s*/iu).map((c) => c.trim()).filter((c) => c.length > 2);
    chunks.forEach((c, i) => parts.push({ text: c.replace(/[.,]+$/, ''), afterPrevious: i > 0 || /^(rồi|sau đó|then)\b/i.test(sentence) }));
  }
  return parts.length ? parts : [{ text: text.trim(), afterPrevious: false }];
}

export function providerSuccessRate(provider: ProviderId, db: Db = getDb()): number | null {
  const since = new Date(Date.now() - 30 * 24 * 3600_000).toISOString();
  const r = db
    .prepare("SELECT SUM(status = 'COMPLETED') AS ok, SUM(status = 'FAILED') AS bad FROM tasks WHERE provider = ? AND updated_at >= ?")
    .get(provider, since) as { ok: number | null; bad: number | null };
  const total = (r.ok ?? 0) + (r.bad ?? 0);
  return total >= 3 ? (r.ok ?? 0) / total : null;
}

export function chooseProvider(
  agent: AgentManifest,
  req: Pick<RouteRequest, 'provider' | 'allowedProviders' | 'mode'>,
  ctx: RouterContext
): { provider: ProviderId | null; reasons: string[]; warnings: string[] } {
  if (agent.executor === 'builtin') return { provider: null, reasons: ['Agent chạy code nội bộ, không dùng AI provider'], warnings: [] };
  const allowed = (req.allowedProviders?.length ? req.allowedProviders : getSetting<ProviderId[]>('routing.allowedProviders', [...PROVIDER_IDS])).filter((p) =>
    agent.supportedProviders.includes(p)
  );
  const userChoice = req.provider ?? (req.mode === 'auto_agent' || req.mode === 'full_auto' || req.mode === 'multi_agent' ? null : agent.defaultProvider);
  if (userChoice) {
    const installed = ctx.providers[userChoice]?.status.installed;
    return {
      provider: userChoice,
      reasons: [`Người dùng chọn ${userChoice}`],
      warnings: installed === false ? [`${userChoice} chưa được cài trên máy host`] : [],
    };
  }
  const preferred = getSetting<ProviderId | null>('routing.preferredProvider', agent.defaultProvider);
  const scored = allowed
    .map((p) => {
      const entry = ctx.providers[p];
      const reasons: string[] = [];
      if (!entry?.status.installed) return { p, score: -1, reasons: [`${p}: chưa cài`] };
      const exec = entry.status.capabilities.find((c) => c.name === 'execute');
      if (exec && exec.state !== 'supported' && exec.state !== 'not_verified') return { p, score: -1, reasons: [`${p}: không hỗ trợ chạy headless`] };
      let score = 10;
      if (entry.status.authenticated === 'no') return { p, score: -1, reasons: [`${p}: chưa đăng nhập`] };
      const q = ctx.quota(p);
      if (q === 'stop') return { p, score: -1, reasons: [`${p}: quota đã chạm ngưỡng dừng`] };
      if (q === 'restrict') {
        score -= 6;
        reasons.push(`${p}: quota gần hết (restrict)`);
      } else if (q === 'warn') {
        score -= 2;
        reasons.push(`${p}: quota ở mức cảnh báo`);
      }
      const rate = (ctx.successRate ?? providerSuccessRate)(p);
      if (rate !== null) {
        score += Math.round(rate * 5);
        reasons.push(`${p}: tỉ lệ thành công 30 ngày ${Math.round(rate * 100)}%`);
      }
      if (p === preferred) {
        score += 3;
        reasons.push(`${p}: provider ưu tiên`);
      }
      return { p, score, reasons };
    })
    .sort((a, b) => b.score - a.score);
  const best = scored.find((s) => s.score >= 0);
  if (!best) return { provider: null, reasons: scored.flatMap((s) => s.reasons), warnings: ['Không có AI provider khả dụng cho agent này'] };
  return { provider: best.p, reasons: [`Chọn ${best.p}`, ...best.reasons], warnings: [] };
}

export function chooseModelEffort(
  provider: ProviderId | null,
  complexity: Complexity,
  req: Pick<RouteRequest, 'model' | 'effort' | 'mode'>,
  ctx: RouterContext
): { model: string | null; effort: string | null; reasons: string[]; warnings: string[] } {
  if (!provider) return { model: null, effort: null, reasons: [], warnings: [] };
  const entry = ctx.providers[provider];
  const reasons: string[] = [];
  const warnings: string[] = [];
  const manualModel = req.mode === 'manual' ? req.model ?? null : null;
  const manualEffort = req.mode === 'manual' ? req.effort ?? null : null;
  const models = entry?.models.state === 'supported' ? entry.models.items : [];
  const efforts = entry?.efforts.state === 'supported' ? entry.efforts.items : [];

  let model = manualModel ?? req.model ?? null;
  if (!model) {
    const tiers = getSetting<Partial<Record<ProviderId, Partial<Record<Complexity, string>>>>>('routing.modelTiers', {});
    const tierModel = tiers[provider]?.[complexity];
    if (tierModel && (!models.length || models.some((m) => m.id === tierModel))) {
      model = tierModel;
      reasons.push(`Model ${tierModel} theo bảng phân tầng người dùng cho việc ${complexity}`);
    } else {
      reasons.push('Không có bảng phân tầng model đã xác minh → dùng model mặc định của CLI');
    }
  } else if (models.length && !models.some((m) => m.id === model)) {
    warnings.push(`Model ${model} không có trong danh sách ${entry?.models.source}`);
  }

  const modelEfforts = models.find((m) => m.id === model)?.efforts ?? efforts;
  let effort = manualEffort ?? req.effort ?? null;
  if (effort && modelEfforts.length && !modelEfforts.includes(effort)) {
    warnings.push(`Effort ${effort} không được hỗ trợ (hợp lệ: ${modelEfforts.join(', ')}) → bỏ qua`);
    effort = null;
  }
  if (!effort && modelEfforts.length) {
    const want: Record<Complexity, string[]> = { simple: ['low', 'minimal'], standard: ['medium'], complex: ['high', 'xhigh'] };
    effort =
      want[complexity].find((e) => modelEfforts.includes(e)) ??
      modelEfforts[Math.min(modelEfforts.length - 1, complexity === 'simple' ? 0 : complexity === 'standard' ? Math.floor(modelEfforts.length / 2) : modelEfforts.length - 2)];
    reasons.push(`Effort ${effort} cho việc ${complexity} (hỗ trợ: ${modelEfforts.join(', ')})`);
  } else if (!effort) {
    reasons.push('Provider không công bố mức effort → không gửi tùy chọn effort');
  }
  return { model, effort, reasons, warnings };
}

export function planRequest(req: RouteRequest, ctx: RouterContext): Plan {
  const warnings: string[] = [];
  const clauses = req.mode === 'multi_agent' ? splitRequest(req.request) : [{ text: req.request.trim(), afterPrevious: false }];
  const subtasks: PlannedSubtask[] = [];
  clauses.forEach((clause, index) => {
    let agent: AgentManifest | null = null;
    let reasons: string[] = [];
    if (req.agentId && req.mode !== 'auto_agent' && req.mode !== 'full_auto' && req.mode !== 'multi_agent') {
      const rec = ctx.agents.find((a) => a.manifest.id === req.agentId);
      if (!rec) throw new Error(`Không tìm thấy agent ${req.agentId}`);
      if (!rec.enabled) throw new Error(`Agent ${rec.manifest.name} đang tắt`);
      if (rec.manifest.maturity === 'planned') throw new Error(`Agent ${rec.manifest.name} chưa có công cụ thực thi: ${rec.manifest.maturityNote ?? ''}`);
      agent = rec.manifest;
      reasons = ['Người dùng chọn agent'];
    } else {
      const picked = pickAgent(clause.text, ctx.agents);
      agent = picked.agent;
      reasons = picked.reasons;
    }
    if (!agent) {
      warnings.push(`Không tìm được agent cho: "${clause.text}"`);
      return;
    }
    const complexity = complexityOf(clause.text);
    const prov = chooseProvider(agent, req, ctx);
    const me = chooseModelEffort(prov.provider, complexity, req, ctx);
    warnings.push(...prov.warnings, ...me.warnings);
    const key = `s${index + 1}`;
    subtasks.push({
      key,
      agentId: agent.id,
      title: clause.text.length > 90 ? `${clause.text.slice(0, 87)}…` : clause.text,
      objective: clause.text,
      dependsOn: clause.afterPrevious && subtasks.length ? [subtasks[subtasks.length - 1].key] : [],
      provider: prov.provider,
      model: me.model,
      effort: me.effort,
      complexity,
      reasons: [...reasons, ...prov.reasons, ...me.reasons],
      input: { ...(req.input ?? {}) },
    });
  });
  return { mode: req.mode, projectId: req.projectId, planner: 'deterministic', subtasks, warnings };
}

/** Kiểm tra kế hoạch do AI provider đề xuất: agent tồn tại/được bật, phụ thuộc hợp lệ, không có vòng. */
export function validatePlan(plan: Plan, agents: AgentRecord[], maxSubtasks = 12): string[] {
  const errors: string[] = [];
  if (!plan.subtasks.length) errors.push('Kế hoạch rỗng');
  if (plan.subtasks.length > maxSubtasks) errors.push(`Quá ${maxSubtasks} việc con`);
  const keys = new Set(plan.subtasks.map((s) => s.key));
  if (keys.size !== plan.subtasks.length) errors.push('Trùng key việc con');
  for (const s of plan.subtasks) {
    const rec = agents.find((a) => a.manifest.id === s.agentId);
    if (!rec) errors.push(`Agent không tồn tại: ${s.agentId}`);
    else if (!rec.enabled || rec.manifest.maturity === 'planned') errors.push(`Agent không dùng được: ${s.agentId}`);
    for (const d of s.dependsOn) if (!keys.has(d)) errors.push(`${s.key} phụ thuộc key không tồn tại: ${d}`);
  }
  const visiting = new Set<string>();
  const done = new Set<string>();
  const byKey = new Map(plan.subtasks.map((s) => [s.key, s]));
  const visit = (k: string): boolean => {
    if (done.has(k)) return true;
    if (visiting.has(k)) return false;
    visiting.add(k);
    for (const d of byKey.get(k)?.dependsOn ?? []) if (byKey.has(d) && !visit(d)) return false;
    visiting.delete(k);
    done.add(k);
    return true;
  };
  for (const k of keys) if (!visit(k)) {
    errors.push('Kế hoạch có phụ thuộc vòng');
    break;
  }
  return errors;
}
