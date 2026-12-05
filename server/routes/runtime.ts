import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { PROVIDER_IDS, TASK_STATUSES, type ProviderId, type TaskStatus } from '../../shared/contracts/tasks';
import {
  agentStatuses,
  cloneAgent,
  createCustomAgent,
  deleteCustomAgent,
  exportAgents,
  getAgentRecord,
  importAgents,
  listAgents,
  setAgentEnabled,
  updateAgentOverrides,
} from '../agents/registry';
import { decideApproval, listApprovals, approvalsForTask, type ApprovalStatus } from '../core/approvals';
import { getDb } from '../core/db';
import { audit, latestEventId, listEventsSince, subscribeEvents } from '../core/events';
import { listLocks } from '../core/locks';
import { currentLimits, limitsForMode, systemSnapshot, type PerformanceMode } from '../core/resources';
import { setSetting } from '../core/settings';
import { countByStatus, createTask, getTask, listTasks } from '../core/taskStore';
import { resolveInside, assertSafeId } from '../core/workspace';
import { getMemory, listMemory, memoryHistory, putMemory, readableNamespaces, searchMemory } from '../memory/service';
import { managerTree, previewPlan, submitRequest } from '../orchestrator/manager';
import { DISPATCH_MODES, type DispatchMode, type RouteRequest } from '../orchestrator/router';
import { providerConfig, clearProbeCache, type ProviderConfig } from '../providers/executables';
import { cachedProviderCatalog, refreshAllProviders, refreshProvider } from '../providers/state';
import { getScheduler, tickScheduler } from '../runtime';
import { clearRateLimit, refreshUsage, usageOverview, type UsageThresholds } from '../usage/service';

/**
 * API của runtime đa agent: agent, task, AI Manager, phê duyệt, provider, usage, hệ thống, bộ nhớ,
 * khóa tài nguyên và luồng sự kiện realtime (SSE có replay theo Last-Event-ID).
 */

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function actorOf(res: Response): string {
  return (res.locals.auth?.username as string | undefined) ?? 'local';
}

type Handler = (req: Request, res: Response) => unknown | Promise<unknown>;

function wrap(fn: Handler) {
  return async (req: Request, res: Response) => {
    try {
      const out = await fn(req, res);
      if (!res.headersSent) res.json(out ?? { ok: true });
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 400;
      res.status(status).json({ error: error instanceof Error ? error.message : String(error) });
    }
  };
}

const param = (req: Request, name: string) => String(req.params[name] ?? '');

function body(req: Request): Record<string, unknown> {
  return req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
}

function providerOrNull(value: unknown): ProviderId | null {
  if (value === undefined || value === null || value === '') return null;
  if (!PROVIDER_IDS.includes(value as ProviderId)) throw new HttpError(400, 'Provider không hợp lệ');
  return value as ProviderId;
}

function routeFromBody(b: Record<string, unknown>): RouteRequest {
  const mode = (b.mode ?? 'full_auto') as DispatchMode;
  if (!DISPATCH_MODES.includes(mode)) throw new HttpError(400, 'Chế độ điều phối không hợp lệ');
  const request = typeof b.request === 'string' ? b.request.trim().slice(0, 8000) : '';
  if (!request) throw new HttpError(400, 'Nhập nội dung công việc');
  const projectId = typeof b.projectId === 'string' && b.projectId ? b.projectId : 'default';
  assertSafeId('projectId', projectId);
  const allowed = Array.isArray(b.allowedProviders) ? b.allowedProviders.map((p) => providerOrNull(p)).filter((p): p is ProviderId => Boolean(p)) : undefined;
  return {
    request,
    projectId,
    mode,
    agentId: typeof b.agentId === 'string' && b.agentId ? b.agentId : null,
    provider: providerOrNull(b.provider),
    model: typeof b.model === 'string' && b.model ? b.model : null,
    effort: typeof b.effort === 'string' && b.effort ? b.effort : null,
    allowedProviders: allowed,
    input: b.input && typeof b.input === 'object' ? (b.input as Record<string, unknown>) : {},
  };
}

function taskDetail(id: string) {
  const task = getTask(id);
  if (!task) throw new HttpError(404, 'Không tìm thấy task');
  const executions = getDb().prepare('SELECT * FROM executions WHERE task_id = ? ORDER BY started_at DESC LIMIT 20').all(id);
  const outputs = task.workspace && fs.existsSync(path.join(task.workspace, 'output')) ? fs.readdirSync(path.join(task.workspace, 'output')) : [];
  return { task, executions, approvals: approvalsForTask(id), outputs, events: listEventsSince(0, { taskId: id, limit: 300 }) };
}

export function createRuntimeRouter(): express.Router {
  const router = express.Router();

  // ── Tổng quan ──────────────────────────────────────────────
  router.get(
    '/runtime/overview',
    wrap(() => {
      const scheduler = getScheduler();
      return {
        counts: countByStatus(),
        running: scheduler.runningExecutions(),
        limits: currentLimits(),
        locks: listLocks(),
        pendingApprovals: listApprovals('pending').length,
      };
    })
  );

  router.get('/system', wrap(() => systemSnapshot()));

  router.get('/settings/performance', wrap(() => ({ current: currentLimits(), modes: (['light', 'balanced', 'max'] as const).map((m) => limitsForMode(m)) })));
  router.put(
    '/settings/performance',
    wrap((req, res) => {
      const mode = body(req).mode as PerformanceMode;
      if (!['light', 'balanced', 'max'].includes(mode)) throw new HttpError(400, 'Chế độ không hợp lệ');
      setSetting('performance.mode', mode);
      audit(actorOf(res), 'settings.performance', mode);
      tickScheduler();
      return currentLimits();
    })
  );

  // ── Agent ──────────────────────────────────────────────────
  router.get(
    '/agents',
    wrap(() => {
      const scheduler = getScheduler();
      const statuses = agentStatuses(scheduler.runningExecutions(), (id) => {
        const t = scheduler.circuitState(id, null);
        return t ? new Date(t).toISOString() : null;
      });
      return { agents: listAgents().map((a) => ({ ...a, status: statuses.find((s) => s.agentId === a.manifest.id) })) };
    })
  );
  router.get('/agents/export', wrap(() => exportAgents()));
  router.post('/agents/import', wrap((req, res) => importAgents(body(req), actorOf(res))));
  router.get(
    '/agents/:id',
    wrap((req) => {
      const rec = getAgentRecord(param(req, 'id'));
      if (!rec) throw new HttpError(404, 'Không tìm thấy agent');
      return { agent: rec, recentTasks: listTasks({ agentId: rec.manifest.id, limit: 30 }) };
    })
  );
  router.patch('/agents/:id', wrap((req, res) => ({ agent: updateAgentOverrides(param(req, 'id'), body(req), actorOf(res)) })));
  router.post('/agents/:id/enable', wrap((req, res) => ({ agent: setAgentEnabled(param(req, 'id'), true, actorOf(res)) })));
  router.post('/agents/:id/disable', wrap((req, res) => ({ agent: setAgentEnabled(param(req, 'id'), false, actorOf(res)) })));
  router.post(
    '/agents',
    wrap((req, res) => {
      const b = body(req);
      return { agent: createCustomAgent({ id: String(b.id ?? ''), name: String(b.name ?? ''), description: String(b.description ?? ''), keywords: Array.isArray(b.keywords) ? (b.keywords as string[]) : [], systemPrompt: typeof b.systemPrompt === 'string' ? b.systemPrompt : undefined }, actorOf(res)) };
    })
  );
  router.post('/agents/:id/clone', wrap((req, res) => ({ agent: cloneAgent(param(req, 'id'), String(body(req).newId ?? ''), String(body(req).name ?? ''), actorOf(res)) })));
  router.delete(
    '/agents/:id',
    wrap((req, res) => {
      deleteCustomAgent(param(req, 'id'), actorOf(res));
      return { ok: true };
    })
  );

  // ── Task ───────────────────────────────────────────────────
  router.get(
    '/tasks',
    wrap((req) => {
      const status = typeof req.query.status === 'string' ? (req.query.status.split(',').filter((s) => TASK_STATUSES.includes(s as TaskStatus)) as TaskStatus[]) : undefined;
      return {
        tasks: listTasks({
          status,
          agentId: typeof req.query.agentId === 'string' ? req.query.agentId : undefined,
          projectId: typeof req.query.projectId === 'string' ? req.query.projectId : undefined,
          limit: Math.min(Number(req.query.limit) || 200, 1000),
        }),
      };
    })
  );
  router.get('/tasks/:id', wrap((req) => taskDetail(param(req, 'id'))));
  router.post(
    '/tasks',
    wrap((req, res) => {
      const b = body(req);
      const agentId = String(b.agentId ?? '');
      const agent = getAgentRecord(agentId);
      if (!agent) throw new HttpError(400, 'Agent không tồn tại');
      const projectId = typeof b.projectId === 'string' && b.projectId ? b.projectId : 'default';
      assertSafeId('projectId', projectId);
      const task = createTask({
        projectId,
        agentId,
        title: String(b.title ?? '').slice(0, 200) || 'Công việc',
        objective: String(b.objective ?? b.title ?? '').slice(0, 8000),
        provider: providerOrNull(b.provider),
        model: typeof b.model === 'string' ? b.model : null,
        effort: typeof b.effort === 'string' ? b.effort : null,
        input: b.input && typeof b.input === 'object' ? (b.input as Record<string, unknown>) : {},
        priority: Number.isInteger(b.priority) ? (b.priority as number) : 0,
        resources: Array.isArray(b.resources) ? (b.resources as string[]).map(String).slice(0, 10) : [],
        permissions: { requiresApprovalFor: agent.manifest.approvalRequiredFor },
        idempotencyKey: typeof b.idempotencyKey === 'string' ? b.idempotencyKey : null,
      });
      audit(actorOf(res), 'task.create', task.id, { agentId });
      tickScheduler();
      return { task };
    })
  );
  const taskAction = (name: 'cancel' | 'pause' | 'resume' | 'retry') =>
    wrap((req, res) => {
      const id = param(req, 'id');
      const task = getScheduler()[name](id);
      audit(actorOf(res), `task.${name}`, id);
      return { task };
    });
  router.post('/tasks/:id/cancel', taskAction('cancel'));
  router.post('/tasks/:id/pause', taskAction('pause'));
  router.post('/tasks/:id/resume', taskAction('resume'));
  router.post('/tasks/:id/retry', taskAction('retry'));
  router.post(
    '/tasks/:id/reassign',
    wrap((req, res) => {
      const b = body(req);
      const task = getScheduler().reassign(param(req, 'id'), String(b.agentId ?? ''), b.provider === undefined ? undefined : providerOrNull(b.provider));
      audit(actorOf(res), 'task.reassign', task.id, { agentId: b.agentId });
      return { task };
    })
  );
  router.get('/tasks/:id/artifacts/:name', (req, res) => {
    try {
      const task = getTask(param(req, 'id'));
      if (!task?.workspace) throw new HttpError(404, 'Không có workspace');
      const file = resolveInside(path.join(task.workspace, 'output'), param(req, 'name'));
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new HttpError(404, 'Không có file');
      res.download(file);
    } catch (error) {
      res.status(error instanceof HttpError ? error.status : 400).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // ── AI Manager ─────────────────────────────────────────────
  router.post('/manager/plan', wrap((req) => ({ plan: previewPlan(routeFromBody(body(req))) })));
  router.post(
    '/manager/submit',
    wrap((req, res) => {
      const b = body(req);
      const route = routeFromBody(b);
      const result = submitRequest(route, {
        planner: b.planner === 'provider' ? 'provider' : 'deterministic',
        plannerProvider: providerOrNull(b.plannerProvider) ?? undefined,
        repoPath: typeof b.repoPath === 'string' && b.repoPath ? b.repoPath : null,
        priority: Number.isInteger(b.priority) ? (b.priority as number) : 0,
      });
      audit(actorOf(res), 'manager.submit', result.managerTask?.id ?? result.tasks[0]?.id ?? null, { mode: route.mode });
      tickScheduler();
      return result;
    })
  );
  router.get('/manager/:id/tree', wrap((req) => ({ root: getTask(param(req, 'id')), tasks: managerTree(param(req, 'id')) })));

  // ── Phê duyệt ──────────────────────────────────────────────
  router.get(
    '/approvals',
    wrap((req) => {
      const status = req.query.status as ApprovalStatus | undefined;
      return { approvals: listApprovals(status && ['pending', 'approved', 'rejected'].includes(status) ? status : undefined) };
    })
  );
  router.post(
    '/approvals/:id/decide',
    wrap((req, res) => {
      if (res.locals.auth?.role === 'viewer') throw new HttpError(403, 'Viewer không được duyệt');
      const approval = decideApproval(param(req, 'id'), body(req).approve === true, actorOf(res));
      tickScheduler();
      return { approval };
    })
  );

  // ── Provider & usage ───────────────────────────────────────
  router.get(
    '/providers',
    wrap(async (req) => {
      if (req.query.refresh === '1') {
        clearProbeCache();
        await refreshAllProviders(true);
      }
      const catalog = cachedProviderCatalog();
      return { providers: PROVIDER_IDS.map((id) => ({ id, config: providerConfig(id), ...catalog[id] })) };
    })
  );
  router.put(
    '/providers/:id/config',
    wrap(async (req, res) => {
      const id = providerOrNull(param(req, 'id'));
      if (!id) throw new HttpError(404, 'Provider không tồn tại');
      const b = body(req);
      const config: ProviderConfig = { ...providerConfig(id) };
      if ('executable' in b) {
        const exe = typeof b.executable === 'string' ? b.executable.trim() : '';
        if (exe && (!path.isAbsolute(exe) || !fs.existsSync(exe) || !fs.statSync(exe).isFile())) throw new HttpError(400, 'Đường dẫn executable phải là file tuyệt đối tồn tại');
        config.executable = exe || undefined;
      }
      if ('models' in b) {
        if (!Array.isArray(b.models) || b.models.some((m) => typeof m !== 'string' || !/^[\w.:/-]{1,80}$/.test(m))) throw new HttpError(400, 'Danh sách model không hợp lệ');
        config.models = b.models as string[];
      }
      if ('headlessArgs' in b) {
        if (!Array.isArray(b.headlessArgs) || b.headlessArgs.some((a) => typeof a !== 'string' || a.length > 200)) throw new HttpError(400, 'headlessArgs phải là mảng chuỗi');
        config.headlessArgs = b.headlessArgs as string[];
      }
      if ('permissionMode' in b) config.permissionMode = typeof b.permissionMode === 'string' && b.permissionMode ? b.permissionMode : undefined;
      setSetting(`providers.${id}`, config);
      audit(actorOf(res), 'provider.configure', id, { keys: Object.keys(b) });
      clearProbeCache();
      return { provider: await refreshProvider(id, true) };
    })
  );
  router.get('/usage', wrap(() => usageOverview()));
  router.post(
    '/usage/refresh',
    wrap(async () => {
      for (const id of PROVIDER_IDS) clearRateLimit(id);
      await Promise.all(PROVIDER_IDS.map((id) => refreshUsage(id, true)));
      tickScheduler();
      return usageOverview();
    })
  );
  router.put(
    '/usage/thresholds',
    wrap((req, res) => {
      const b = body(req) as Partial<UsageThresholds>;
      const t = { warn: Number(b.warn), restrict: Number(b.restrict), stop: Number(b.stop) };
      if (![t.warn, t.restrict, t.stop].every((v) => Number.isFinite(v) && v > 0 && v <= 100) || !(t.warn <= t.restrict && t.restrict <= t.stop)) {
        throw new HttpError(400, 'Ngưỡng phải tăng dần trong khoảng 1–100');
      }
      setSetting('usage.thresholds', t);
      audit(actorOf(res), 'usage.thresholds', null, t);
      return usageOverview();
    })
  );

  // ── Bộ nhớ ─────────────────────────────────────────────────
  router.get('/memory', wrap((req) => ({ entries: listMemory(String(req.query.namespace ?? 'shared')) })));
  router.get(
    '/memory/search',
    wrap((req) => {
      const project = String(req.query.projectId ?? 'default');
      return { entries: searchMemory(String(req.query.q ?? ''), [...readableNamespaces('ai_manager', project)]) };
    })
  );
  router.get('/memory/:namespace/:key/history', wrap((req) => ({ history: memoryHistory(param(req, 'namespace'), param(req, 'key')) })));
  router.get('/memory/:namespace/:key', wrap((req) => ({ entry: getMemory(param(req, 'namespace'), param(req, 'key')) })));
  router.put(
    '/memory',
    wrap((req, res) => {
      const b = body(req);
      return {
        entry: putMemory(String(b.namespace ?? ''), String(b.key ?? ''), String(b.value ?? ''), actorOf(res), Number.isInteger(b.expectedVersion) ? (b.expectedVersion as number) : undefined),
      };
    })
  );

  router.get('/locks', wrap(() => ({ locks: listLocks() })));
  router.get('/audit', wrap(() => ({ logs: getDb().prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 300').all() })));

  // ── Sự kiện realtime (SSE) ─────────────────────────────────
  router.get('/events', (req, res) => {
    // Không có điểm tiếp nối → chỉ nhận sự kiện mới (không phát lại lịch sử cũ nhất).
    const resume = req.header('Last-Event-ID') ?? (typeof req.query.since === 'string' ? req.query.since : undefined);
    const lastId = resume !== undefined ? Number(resume) || 0 : latestEventId();
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    const send = (e: { id: number; type: string }) => res.write(`id: ${e.id}\nevent: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    for (const e of listEventsSince(lastId, { limit: 500 })) send(e);
    const unsubscribe = subscribeEvents(send);
    const ping = setInterval(() => res.write(`: ping ${Date.now()}\n\n`), 20_000);
    req.on('close', () => {
      clearInterval(ping);
      unsubscribe();
    });
  });

  return router;
}
