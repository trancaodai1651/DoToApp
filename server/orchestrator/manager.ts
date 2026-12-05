import fs from 'node:fs';
import path from 'node:path';
import type { ProviderId, TaskContract } from '../../shared/contracts/tasks';
import { NonRetryableError, type ExecutionContext, type TaskHandler } from '../core/scheduler';
import { createTask, getTask, listTasks } from '../core/taskStore';
import { assertSafeId } from '../core/workspace';
import { appendAgentHandoff, putMemory } from '../memory/service';
import { getProvider } from '../providers';
import { cachedProviderCatalog } from '../providers/state';
import { listAgents, resolveAgent } from '../agents/registry';
import { quotaGate } from '../usage/service';
import { planRequest, validatePlan, type Plan, type RouteRequest, type RouterContext } from './router';

/**
 * AI Manager Bot: không tự làm thay agent chuyên biệt mà
 *  1) lập kế hoạch (router deterministic, hoặc nhờ AI provider đề xuất rồi kiểm tra chặt),
 *  2) tạo task con cho đúng agent kèm provider/model/effort và lý do,
 *  3) tạo task tổng hợp chạy khi mọi task con kết thúc,
 *  4) kiểm tra đầu ra, giao sửa trong giới hạn vòng lặp,
 *  5) ghi báo cáo vào bộ nhớ dự án và handoff của Manager.
 */

export const MAX_SUBTASKS = 12;
export const MAX_FIX_ROUNDS = 2;

export function routerContext(): RouterContext {
  return { agents: listAgents(), providers: cachedProviderCatalog(), quota: quotaGate };
}

export function previewPlan(req: RouteRequest): Plan {
  assertSafeId('projectId', req.projectId);
  if (!req.request.trim()) throw new Error('Yêu cầu trống');
  return planRequest(req, routerContext());
}

function permissionsFor(agentId: string, repoPath: string | null) {
  const agent = resolveAgent(agentId)?.manifest;
  return {
    requiresApprovalFor: agent?.approvalRequiredFor ?? [],
    repoPaths: repoPath && agent?.usesWorktree ? [repoPath] : [],
    network: true,
  };
}

/** Tạo task con từ kế hoạch; trả về id theo key. */
export function dispatchPlan(plan: Plan, parent: TaskContract | null, extra: { repoPath?: string | null; priority?: number } = {}): TaskContract[] {
  const created = new Map<string, TaskContract>();
  const ordered = [...plan.subtasks];
  // Sắp topo để task phụ thuộc được tạo sau task gốc.
  ordered.sort((a, b) => a.dependsOn.length - b.dependsOn.length);
  let guard = 0;
  while (created.size < ordered.length && guard++ < 100) {
    for (const s of ordered) {
      if (created.has(s.key) || s.dependsOn.some((d) => !created.has(d))) continue;
      const task = createTask({
        projectId: plan.projectId,
        agentId: s.agentId,
        parentId: parent?.id ?? null,
        title: s.title,
        objective: s.objective,
        provider: s.provider,
        model: s.model,
        effort: s.effort,
        input: { ...s.input, ...(extra.repoPath ? { repoPath: extra.repoPath } : {}) },
        dependencies: s.dependsOn.map((d) => created.get(d)!.id),
        permissions: permissionsFor(s.agentId, extra.repoPath ?? null),
        priority: extra.priority ?? 0,
        routingReason: s.reasons.join(' · '),
        acceptanceCriteria: ['Có file kết quả trong output/', 'Đúng mục tiêu đã giao'],
      });
      created.set(s.key, task);
    }
  }
  return [...created.values()];
}

function parsePlanJson(text: string, projectId: string): Plan | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const raw = JSON.parse(text.slice(start, end + 1)) as { subtasks?: { key?: string; agentId?: string; title?: string; objective?: string; dependsOn?: string[] }[] };
    if (!Array.isArray(raw.subtasks)) return null;
    return {
      mode: 'multi_agent',
      projectId,
      planner: 'provider',
      warnings: [],
      subtasks: raw.subtasks.map((s, i) => ({
        key: String(s.key ?? `s${i + 1}`),
        agentId: String(s.agentId ?? ''),
        title: String(s.title ?? s.objective ?? '').slice(0, 120),
        objective: String(s.objective ?? s.title ?? '').slice(0, 4000),
        dependsOn: Array.isArray(s.dependsOn) ? s.dependsOn.map(String) : [],
        provider: null,
        model: null,
        effort: null,
        complexity: 'standard',
        reasons: ['Kế hoạch do AI provider đề xuất, đã kiểm tra hợp lệ'],
        input: {},
      })),
    };
  } catch {
    return null;
  }
}

async function planWithProvider(ctx: ExecutionContext, request: string, provider: ProviderId): Promise<Plan | null> {
  const agents = listAgents().filter((a) => a.enabled && a.manifest.maturity !== 'planned' && a.manifest.id !== 'ai_manager');
  const catalog = agents.map((a) => `- ${a.manifest.id}: ${a.manifest.name} — ${a.manifest.description}`).join('\n');
  const prompt = `Chia yêu cầu sau thành tối đa ${MAX_SUBTASKS} việc con cho các agent có sẵn. Chỉ trả về JSON đúng dạng
{"subtasks":[{"key":"s1","agentId":"<id trong danh sách>","title":"...","objective":"...","dependsOn":[]}]}
Việc không phụ thuộc nhau thì để dependsOn rỗng để chạy song song.

Agent có sẵn:
${catalog}

Yêu cầu:
${request}`;
  const result = await getProvider(provider).executeTask({
    prompt,
    cwd: ctx.workspace.root,
    timeoutMs: Math.min(ctx.task.timeoutMs, 10 * 60_000),
    signal: ctx.signal,
    onPid: ctx.onPid,
    permissionMode: 'plan',
  });
  if (!result.ok) {
    ctx.log(`Lập kế hoạch bằng ${provider} thất bại: ${result.error}`, 'error');
    return null;
  }
  fs.writeFileSync(path.join(ctx.workspace.dirs.output, 'provider-plan.txt'), result.text);
  return parsePlanJson(result.text, ctx.task.projectId);
}

async function planPhase(ctx: ExecutionContext) {
  const input = ctx.task.input as { request?: string; route?: RouteRequest; planner?: string; plannerProvider?: ProviderId; repoPath?: string | null };
  const route = input.route;
  if (!route?.request) throw new NonRetryableError('Thiếu yêu cầu cần điều phối');
  ctx.step('Lập kế hoạch');
  let plan = planRequest(route, routerContext());
  if (input.planner === 'provider' && input.plannerProvider) {
    const proposed = await planWithProvider(ctx, route.request, input.plannerProvider);
    if (proposed) {
      const errors = validatePlan(proposed, listAgents(), MAX_SUBTASKS);
      if (errors.length) {
        plan.warnings.push(`Bỏ kế hoạch AI vì không hợp lệ: ${errors.join('; ')}`);
      } else {
        // Provider/model/effort vẫn do router quyết định theo năng lực thật.
        proposed.subtasks = proposed.subtasks.map((s) => {
          const single = planRequest({ ...route, request: s.objective, agentId: s.agentId, mode: 'manual', provider: route.provider ?? null }, routerContext()).subtasks[0];
          return { ...s, provider: single.provider, model: single.model, effort: single.effort, complexity: single.complexity, reasons: [...s.reasons, ...single.reasons.slice(1)] };
        });
        plan = proposed;
      }
    } else {
      plan.warnings.push('AI provider không trả kế hoạch hợp lệ → dùng router deterministic');
    }
  }
  if (!plan.subtasks.length) throw new NonRetryableError(`Không lập được kế hoạch: ${plan.warnings.join('; ')}`);
  fs.writeFileSync(path.join(ctx.workspace.dirs.output, 'plan.json'), JSON.stringify(plan, null, 2));
  ctx.step('Giao việc cho agent');
  const children = dispatchPlan(plan, ctx.task, { repoPath: input.repoPath ?? null, priority: ctx.task.priority });
  createTask({
    projectId: ctx.task.projectId,
    agentId: 'ai_manager',
    parentId: ctx.task.id,
    title: `Tổng hợp: ${ctx.task.title}`,
    objective: 'Kiểm tra kết quả các việc con và tổng hợp báo cáo',
    dependencies: children.map((c) => c.id),
    input: { phase: 'summarize', round: 1, rootId: ctx.task.id, children: children.map((c) => c.id), allowFailedDependencies: true },
    priority: ctx.task.priority,
  });
  return {
    summary: `Đã giao ${children.length} việc: ${children.map((c) => `${resolveAgent(c.agentId)?.manifest.name ?? c.agentId}`).join(', ')}`,
    outputs: ['output/plan.json'],
    data: { plan, childTaskIds: children.map((c) => c.id) },
  };
}

function reviewChild(task: TaskContract): string | null {
  if (task.status !== 'COMPLETED') return `${task.status}${task.error ? `: ${task.error}` : ''}`;
  if (!task.workspace) return 'Không có workspace';
  const outputs = path.join(task.workspace, 'output');
  const files = fs.existsSync(outputs) ? fs.readdirSync(outputs) : [];
  if (!files.length) return 'Không có file kết quả';
  const nonEmpty = files.some((f) => fs.statSync(path.join(outputs, f)).size > 0);
  return nonEmpty ? null : 'File kết quả rỗng';
}

async function summarizePhase(ctx: ExecutionContext) {
  const input = ctx.task.input as { round?: number; rootId?: string; children?: string[]; maxFixRounds?: number };
  const round = input.round ?? 1;
  const maxRounds = Math.min(MAX_FIX_ROUNDS, input.maxFixRounds ?? 1);
  const children = (input.children ?? []).map((id) => getTask(id)).filter((t): t is TaskContract => Boolean(t));
  const reviews = children.map((c) => ({ task: c, problem: reviewChild(c) }));
  const toFix = reviews.filter((r) => r.problem && r.task.status !== 'CANCELLED' && resolveAgent(r.task.agentId)?.manifest.executor === 'provider');

  if (toFix.length && round <= maxRounds) {
    ctx.step(`Giao sửa vòng ${round}`);
    const fixes = toFix.map(({ task, problem }) =>
      createTask({
        projectId: task.projectId,
        agentId: task.agentId,
        parentId: input.rootId ?? ctx.task.parentId,
        title: `Sửa: ${task.title}`.slice(0, 120),
        objective: `${task.objective}\n\nLần trước chưa đạt: ${problem}. Hãy làm lại và ghi kết quả vào output/.`,
        provider: task.provider,
        model: task.model,
        effort: task.effort,
        input: task.input,
        permissions: task.permissions,
        routingReason: `Manager giao sửa vòng ${round}`,
      })
    );
    const passed = reviews.filter((r) => !toFix.includes(r)).map((r) => r.task.id);
    createTask({
      projectId: ctx.task.projectId,
      agentId: 'ai_manager',
      parentId: ctx.task.parentId,
      title: `Tổng hợp vòng ${round + 1}`,
      objective: 'Kiểm tra lại sau khi sửa',
      dependencies: fixes.map((f) => f.id),
      input: { phase: 'summarize', round: round + 1, rootId: input.rootId, children: [...passed, ...fixes.map((f) => f.id)], maxFixRounds: maxRounds, allowFailedDependencies: true },
    });
    return { summary: `${toFix.length} việc chưa đạt → đã giao sửa vòng ${round}`, outputs: [], data: { fixes: fixes.map((f) => f.id) } };
  }

  ctx.step('Tổng hợp báo cáo');
  const lines = reviews.map(({ task, problem }) => {
    const agent = resolveAgent(task.agentId)?.manifest.name ?? task.agentId;
    return `| ${agent} | ${task.title.replace(/\|/g, '/')} | ${problem ? `❌ ${problem.replace(/\|/g, '/')}` : '✅'} | ${(task.result?.summary ?? '').replace(/\n/g, ' ').replace(/\|/g, '/').slice(0, 160)} | ${task.provider ?? 'builtin'} |`;
  });
  const ok = reviews.filter((r) => !r.problem).length;
  const report = [
    `# Báo cáo AI Manager`,
    `Dự án: ${ctx.task.projectId} · Task gốc: ${input.rootId ?? ''} · ${new Date().toISOString()}`,
    `Hoàn thành ${ok}/${reviews.length} việc.`,
    '',
    '| Agent | Việc | Trạng thái | Kết quả | Provider |',
    '|---|---|---|---|---|',
    ...lines,
  ].join('\n');
  fs.writeFileSync(path.join(ctx.workspace.dirs.output, 'report.md'), report);
  putMemory(`project:${ctx.task.projectId}`, `manager/${input.rootId ?? ctx.task.id}`, report, 'ai_manager');
  await appendAgentHandoff('ai_manager', `Task ${input.rootId}: hoàn thành ${ok}/${reviews.length} việc.\n${lines.join('\n')}`);
  return { summary: `Hoàn thành ${ok}/${reviews.length} việc`, outputs: ['output/report.md'], data: { completed: ok, total: reviews.length } };
}

export const managerHandler: TaskHandler = async (ctx) => {
  const phase = ctx.task.input.phase ?? 'plan';
  if (phase === 'plan') return planPhase(ctx);
  if (phase === 'summarize') return summarizePhase(ctx);
  throw new NonRetryableError(`Phase không hợp lệ: ${String(phase)}`);
};

/** Tạo task cho Manager (hoặc giao thẳng ở chế độ manual). */
export function submitRequest(route: RouteRequest, opts: { planner?: 'deterministic' | 'provider'; plannerProvider?: ProviderId; repoPath?: string | null; priority?: number; title?: string } = {}) {
  const plan = previewPlan(route);
  if (route.mode === 'manual') {
    const tasks = dispatchPlan(plan, null, { repoPath: opts.repoPath ?? null, priority: opts.priority });
    return { plan, managerTask: null, tasks };
  }
  const managerTask = createTask({
    projectId: route.projectId,
    agentId: 'ai_manager',
    title: opts.title ?? route.request.slice(0, 90),
    objective: route.request,
    input: { phase: 'plan', route, planner: opts.planner ?? 'deterministic', plannerProvider: opts.plannerProvider, repoPath: opts.repoPath ?? null },
    priority: opts.priority ?? 0,
  });
  return { plan, managerTask, tasks: [] as TaskContract[] };
}

export function managerTree(rootId: string): TaskContract[] {
  const all: TaskContract[] = [];
  const queue = [rootId];
  while (queue.length && all.length < 200) {
    const id = queue.shift()!;
    for (const child of listTasks({ parentId: id })) {
      all.push(child);
      queue.push(child.id);
    }
  }
  return all;
}
