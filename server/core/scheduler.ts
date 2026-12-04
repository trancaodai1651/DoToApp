import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { AgentManifest } from '../../shared/contracts/agents';
import {
  ACTIVE_STATUSES,
  type ApprovalAction,
  type ProviderId,
  type TaskContract,
  type TaskResult,
} from '../../shared/contracts/tasks';
import { approvalState, requestApproval } from './approvals';
import { getDb, nowIso, type Db } from './db';
import { publishEvent } from './events';
import { acquireAll, getLock, releaseAllForOwner, renewLocks } from './locks';
import { currentLimits, memoryUsedRatio, type PerformanceLimits } from './resources';
import { isAlive, killProcessTree } from './supervisor';
import {
  dependenciesSatisfied,
  getTask,
  listTasks,
  newId,
  saveCheckpoint,
  transitionTask,
  createTask,
} from './taskStore';
import { createTaskWorkspace, type TaskWorkspace } from './workspace';

/**
 * Task Scheduler: điều phối mọi queue của các agent.
 * - Mỗi agent có queue riêng (lọc theo agent_id) và giới hạn chạy song song riêng; còn có giới hạn
 *   toàn cục (theo chế độ hiệu năng) và theo provider (nhiều agent dùng chung một tài khoản AI).
 * - Trước khi chạy: kiểm tra agent, dependency, phê duyệt, quota, RAM và khóa tài nguyên.
 * - Lỗi của một task không ảnh hưởng task khác: handler chạy trong try/catch, tiến trình con bị
 *   cô lập theo process group, retry có backoff, circuit breaker theo agent+provider.
 * - Khởi động lại host: task đang chạy chuyển INTERRUPTED; chỉ task idempotent tự xếp hàng lại.
 */

export interface ResolvedAgent {
  manifest: AgentManifest;
  enabled: boolean;
}

export type AgentResolver = (agentId: string) => ResolvedAgent | null;
export type QuotaDecision = 'ok' | 'warn' | 'restrict' | 'stop';
export type QuotaGate = (provider: ProviderId) => QuotaDecision;

export interface ExecutionContext {
  task: TaskContract;
  agent: AgentManifest;
  provider: ProviderId | null;
  workspace: TaskWorkspace;
  executionId: string;
  signal: AbortSignal;
  log: (line: string, stream?: 'info' | 'stdout' | 'stderr' | 'error') => void;
  step: (name: string) => void;
  checkpoint: (data: Record<string, unknown>) => void;
  onPid: (pid: number) => void;
}

export type TaskHandler = (ctx: ExecutionContext) => Promise<TaskResult>;

/** Handler ném lỗi này khi cần người duyệt giữa chừng (vd. trước khi push). */
export class TaskNeedsApprovalError extends Error {
  action: ApprovalAction;
  payload: Record<string, unknown>;
  constructor(action: ApprovalAction, summary: string, payload: Record<string, unknown> = {}) {
    super(summary);
    this.action = action;
    this.payload = payload;
  }
}

/** Lỗi không nên thử lại (input sai, agent không hỗ trợ...). */
export class NonRetryableError extends Error {}

class TaskTimeoutError extends Error {}

interface RunningExecution {
  taskId: string;
  agentId: string;
  provider: ProviderId | null;
  executionId: string;
  controller: AbortController;
  startedAt: number;
  pid: number | null;
  step: string | null;
  stopReason: 'cancel' | 'pause' | null;
}

export interface SchedulerOptions {
  db?: Db;
  resolveAgent: AgentResolver;
  handlers: Record<string, TaskHandler>;
  quotaGate?: QuotaGate;
  limits?: () => PerformanceLimits;
  tickMs?: number;
  heartbeatMs?: number;
  lockTtlMs?: number;
  circuitThreshold?: number;
  circuitCooldownMs?: number;
  workspaceBase?: string;
  /** Kiểm tra áp lực RAM; test có thể tắt. */
  memoryRatio?: () => number;
}

const ownerOf = (taskId: string) => `task:${taskId}`;

export class Scheduler {
  private readonly db: Db;
  private readonly opts: SchedulerOptions;
  private readonly running = new Map<string, RunningExecution>();
  private readonly circuits = new Map<string, { failures: number; openUntil: number }>();
  private timer: NodeJS.Timeout | null = null;
  private ticking = false;
  private tickAgain = false;
  private stopped = true;

  constructor(opts: SchedulerOptions) {
    this.opts = opts;
    this.db = opts.db ?? getDb();
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.recover();
    this.timer = setInterval(() => void this.tick(), this.opts.tickMs ?? 1000);
    this.timer.unref();
    void this.tick();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const exec of this.running.values()) exec.controller.abort();
  }

  private limits(): PerformanceLimits {
    return (this.opts.limits ?? currentLimits)();
  }

  /** Khôi phục sau khi host khởi động lại. */
  recover(): { interrupted: string[]; requeued: string[] } {
    const interrupted: string[] = [];
    const requeued: string[] = [];
    for (const task of listTasks({ status: [...ACTIVE_STATUSES] }, this.db)) {
      if (this.running.has(task.id)) continue;
      this.killOrphan(task.id);
      releaseAllForOwner(ownerOf(task.id), this.db);
      this.db
        .prepare("UPDATE executions SET status = 'interrupted', finished_at = ? WHERE task_id = ? AND finished_at IS NULL")
        .run(nowIso(), task.id);
      transitionTask(task.id, 'INTERRUPTED', { error: 'Host dừng khi task đang chạy' }, undefined, this.db);
      interrupted.push(task.id);
      if (task.idempotent) {
        transitionTask(task.id, 'QUEUED', { error: null }, undefined, this.db);
        requeued.push(task.id);
      }
    }
    return { interrupted, requeued };
  }

  /** Tiến trình con của lần chạy trước có thể còn sống (process group tách rời). Dọn đúng nhóm đó. */
  private killOrphan(taskId: string): void {
    const rows = this.db
      .prepare('SELECT pid, started_at FROM executions WHERE task_id = ? AND finished_at IS NULL AND pid IS NOT NULL')
      .all(taskId) as { pid: number; started_at: string }[];
    for (const row of rows) {
      const ageMs = Date.now() - Date.parse(row.started_at);
      if (!isAlive(row.pid) || ageMs > 24 * 3600_000) continue;
      if (process.platform === 'win32') continue; // PID có thể đã bị tái sử dụng; không kill mù trên Windows.
      execFile('ps', ['-o', 'pgid=', '-p', String(row.pid)], (error, out) => {
        if (!error && Number(out.trim()) === row.pid) void killProcessTree(row.pid);
      });
    }
  }

  runningCount(filter: { agentId?: string; provider?: ProviderId | null } = {}): number {
    let n = 0;
    for (const e of this.running.values()) {
      if (filter.agentId && e.agentId !== filter.agentId) continue;
      if (filter.provider !== undefined && e.provider !== filter.provider) continue;
      n += 1;
    }
    return n;
  }

  runningExecutions(): { taskId: string; agentId: string; provider: ProviderId | null; pid: number | null; step: string | null; startedAt: string }[] {
    return [...this.running.values()].map((e) => ({
      taskId: e.taskId,
      agentId: e.agentId,
      provider: e.provider,
      pid: e.pid,
      step: e.step,
      startedAt: new Date(e.startedAt).toISOString(),
    }));
  }

  circuitState(agentId: string, provider: ProviderId | null): number | null {
    const c = this.circuits.get(`${agentId}|${provider ?? 'builtin'}`);
    return c && c.openUntil > Date.now() ? c.openUntil : null;
  }

  private providerFor(task: TaskContract, agent: AgentManifest): ProviderId | null {
    if (agent.executor !== 'provider') return null;
    return task.provider ?? agent.defaultProvider;
  }

  async tick(): Promise<void> {
    if (this.stopped) return;
    if (this.ticking) {
      this.tickAgain = true;
      return;
    }
    this.ticking = true;
    try {
      do {
        this.tickAgain = false;
        this.promoteWaiting();
        this.dispatch();
      } while (this.tickAgain && !this.stopped);
    } finally {
      this.ticking = false;
    }
  }

  private promoteWaiting(): void {
    const limits = this.limits();
    const memOk = (this.opts.memoryRatio ?? memoryUsedRatio)() <= limits.memoryCeiling || this.running.size === 0;
    for (const task of listTasks({ status: ['WAITING_RESOURCE', 'WAITING_QUOTA', 'WAITING_APPROVAL'] }, this.db)) {
      if (task.status === 'WAITING_RESOURCE') {
        const lockFree = task.resources.every((r) => {
          const lock = getLock(r, this.db);
          return !lock || lock.owner === ownerOf(task.id);
        });
        if (lockFree && memOk) transitionTask(task.id, 'QUEUED', {}, undefined, this.db);
      } else if (task.status === 'WAITING_QUOTA') {
        const resolved = this.opts.resolveAgent(task.agentId);
        const provider = resolved ? this.providerFor(task, resolved.manifest) : null;
        if (!provider || (this.opts.quotaGate?.(provider) ?? 'ok') !== 'stop') {
          transitionTask(task.id, 'QUEUED', {}, undefined, this.db);
        }
      } else {
        const { missing, rejected } = approvalState(task.id, task.permissions.requiresApprovalFor, this.db);
        if (rejected.length) {
          transitionTask(task.id, 'CANCELLED', { error: `Bị từ chối phê duyệt: ${rejected.join(', ')}` }, undefined, this.db);
        } else if (missing.length === 0) {
          transitionTask(task.id, 'QUEUED', {}, undefined, this.db);
        }
      }
    }
  }

  private dispatch(): void {
    const limits = this.limits();
    const now = Date.now();
    const candidates = listTasks({ status: ['QUEUED'], limit: 500 }, this.db);
    for (const task of candidates) {
      if (this.running.size >= limits.globalConcurrency) break;
      if (this.running.has(task.id)) continue;
      if (task.notBefore && Date.parse(task.notBefore) > now) continue;

      const resolved = this.opts.resolveAgent(task.agentId);
      if (!resolved) {
        this.block(task, `Agent ${task.agentId} không tồn tại`);
        continue;
      }
      const agent = resolved.manifest;
      if (!resolved.enabled) continue; // giữ trong queue cho tới khi agent được bật lại
      if (agent.maturity === 'planned') {
        this.block(task, `Agent ${agent.name} chưa có công cụ thực thi (planned)`);
        continue;
      }

      const deps = dependenciesSatisfied(task, this.db);
      if (deps === 'waiting') continue;
      if (deps === 'failed') {
        this.block(task, 'Task phụ thuộc đã thất bại hoặc bị hủy');
        continue;
      }

      const required = [...new Set(task.permissions.requiresApprovalFor)];
      if (required.length) {
        const { missing, rejected } = approvalState(task.id, required, this.db);
        if (rejected.length) {
          transitionTask(task.id, 'CANCELLED', { error: `Bị từ chối phê duyệt: ${rejected.join(', ')}` }, undefined, this.db);
          continue;
        }
        if (missing.length) {
          for (const action of missing) requestApproval(task.id, action, `${agent.name}: ${task.title}`, { objective: task.objective }, this.db);
          transitionTask(task.id, 'WAITING_APPROVAL', {}, undefined, this.db);
          continue;
        }
      }

      if (this.runningCount({ agentId: agent.id }) >= Math.max(1, agent.limits.maxConcurrent)) continue;

      const provider = this.providerFor(task, agent);
      if (agent.executor === 'provider' && !provider) {
        this.block(task, 'Chưa chọn AI provider cho agent');
        continue;
      }
      if (provider && this.runningCount({ provider }) >= limits.providerConcurrency) continue;
      if (this.circuitState(agent.id, provider)) continue;

      if (provider && this.opts.quotaGate) {
        const decision = this.opts.quotaGate(provider);
        if (decision === 'stop' || (decision === 'restrict' && task.priority < 5)) {
          transitionTask(task.id, 'WAITING_QUOTA', { error: `Quota ${provider} đạt ngưỡng (${decision})` }, undefined, this.db);
          continue;
        }
      }

      if (this.running.size > 0 && (this.opts.memoryRatio ?? memoryUsedRatio)() > limits.memoryCeiling) {
        transitionTask(task.id, 'WAITING_RESOURCE', { error: 'Máy đang thiếu RAM' }, undefined, this.db);
        continue;
      }

      if (task.resources.length && !acquireAll(task.resources, ownerOf(task.id), this.opts.lockTtlMs ?? 60_000, this.db)) {
        transitionTask(task.id, 'WAITING_RESOURCE', { error: `Đang chờ tài nguyên: ${task.resources.join(', ')}` }, undefined, this.db);
        continue;
      }

      this.startExecution(task, agent, provider);
    }
  }

  private block(task: TaskContract, reason: string): void {
    transitionTask(task.id, 'BLOCKED', { error: reason }, undefined, this.db);
  }

  private startExecution(task: TaskContract, agent: AgentManifest, provider: ProviderId | null): void {
    const handlerKey = agent.executor === 'provider' ? 'provider' : agent.builtinHandler ?? '';
    const handler = this.opts.handlers[handlerKey];
    const workspace = createTaskWorkspace(task.projectId, agent.id, task.id, this.opts.workspaceBase);
    const executionId = newId('exec');
    const attempt = task.attempts + 1;
    const started = transitionTask(
      task.id,
      'RUNNING',
      { attempts: attempt, executionId, workspace: workspace.root, error: null },
      undefined,
      this.db
    );
    this.db
      .prepare('INSERT INTO executions (id, task_id, attempt, status, started_at, heartbeat_at, log_path) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(executionId, task.id, attempt, 'running', nowIso(), nowIso(), path.join(workspace.dirs.logs, 'task.log'));

    const controller = new AbortController();
    const exec: RunningExecution = {
      taskId: task.id,
      agentId: agent.id,
      provider,
      executionId,
      controller,
      startedAt: Date.now(),
      pid: null,
      step: null,
      stopReason: null,
    };
    this.running.set(task.id, exec);

    const logFile = path.join(workspace.dirs.logs, 'task.log');
    const ctx: ExecutionContext = {
      task: started,
      agent,
      provider,
      workspace,
      executionId,
      signal: controller.signal,
      log: (line, stream = 'info') => {
        const clipped = line.length > 4000 ? `${line.slice(0, 4000)}…` : line;
        fs.appendFile(logFile, `${new Date().toISOString()} [${stream}] ${clipped}\n`, () => undefined);
        publishEvent('task.log', { line: clipped, stream }, { taskId: task.id, agentId: agent.id }, this.db);
      },
      step: (name) => {
        exec.step = name;
        publishEvent('task.step', { step: name }, { taskId: task.id, agentId: agent.id }, this.db);
      },
      checkpoint: (data) => saveCheckpoint(task.id, data, this.db),
      onPid: (pid) => {
        exec.pid = pid;
        this.db.prepare('UPDATE executions SET pid = ? WHERE id = ?').run(pid, executionId);
      },
    };

    const heartbeat = setInterval(() => {
      this.db.prepare('UPDATE executions SET heartbeat_at = ? WHERE id = ?').run(nowIso(), executionId);
      renewLocks(ownerOf(task.id), this.opts.lockTtlMs ?? 60_000, this.db);
    }, this.opts.heartbeatMs ?? 5000);
    heartbeat.unref();

    const timeoutMs = Math.max(1000, Math.min(task.timeoutMs, agent.limits.timeoutMs || task.timeoutMs));
    let timer: NodeJS.Timeout | null = null;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new TaskTimeoutError(`Quá thời gian ${Math.round(timeoutMs / 1000)}s`));
      }, timeoutMs);
    });

    const work = handler
      ? Promise.resolve().then(() => handler(ctx))
      : Promise.reject(new NonRetryableError(`Không có handler "${handlerKey}" cho agent ${agent.id}`));

    void Promise.race([work, timeout])
      .then(
        (result) => this.onSuccess(started, agent, exec, workspace, result),
        (error: unknown) => this.onFailure(started, agent, exec, error)
      )
      .catch((error: unknown) => {
        // Lỗi khi ghi kết quả: không để làm sập tiến trình chính.
        publishEvent('scheduler.error', { message: String(error) }, { taskId: task.id, agentId: agent.id }, this.db);
      })
      .finally(() => {
        if (timer) clearTimeout(timer);
        clearInterval(heartbeat);
        releaseAllForOwner(ownerOf(task.id), this.db);
        this.running.delete(task.id);
        void this.tick();
      });
  }

  private finishExecution(executionId: string, status: string): void {
    this.db.prepare('UPDATE executions SET status = ?, finished_at = ? WHERE id = ?').run(status, nowIso(), executionId);
  }

  private onSuccess(task: TaskContract, agent: AgentManifest, exec: RunningExecution, ws: TaskWorkspace, result: TaskResult): void {
    if (exec.stopReason) {
      this.finishExecution(exec.executionId, exec.stopReason === 'cancel' ? 'cancelled' : 'paused');
      transitionTask(task.id, exec.stopReason === 'cancel' ? 'CANCELLED' : 'PAUSED', {}, undefined, this.db);
      return;
    }
    fs.writeFileSync(ws.resultFile, JSON.stringify({ taskId: task.id, executionId: exec.executionId, result }, null, 2));
    this.finishExecution(exec.executionId, 'succeeded');
    this.circuits.delete(`${agent.id}|${exec.provider ?? 'builtin'}`);
    transitionTask(task.id, 'COMPLETED', { result, error: null }, undefined, this.db);
    if (task.recurringMs && task.recurringMs >= 60_000) {
      createTask(
        {
          projectId: task.projectId,
          agentId: task.agentId,
          title: task.title,
          objective: task.objective,
          parentId: task.parentId,
          provider: task.provider,
          model: task.model,
          effort: task.effort,
          input: task.input,
          permissions: task.permissions,
          resources: task.resources,
          priority: task.priority,
          retryPolicy: task.retryPolicy,
          timeoutMs: task.timeoutMs,
          recurringMs: task.recurringMs,
          idempotent: task.idempotent,
          notBefore: new Date(Date.now() + task.recurringMs).toISOString(),
        },
        this.db
      );
    }
  }

  private onFailure(task: TaskContract, agent: AgentManifest, exec: RunningExecution, error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    if (exec.stopReason) {
      this.finishExecution(exec.executionId, exec.stopReason === 'cancel' ? 'cancelled' : 'paused');
      transitionTask(task.id, exec.stopReason === 'cancel' ? 'CANCELLED' : 'PAUSED', { error: null }, undefined, this.db);
      return;
    }
    if (error instanceof TaskNeedsApprovalError) {
      requestApproval(task.id, error.action, error.message, error.payload, this.db);
      const required = [...new Set([...task.permissions.requiresApprovalFor, error.action])];
      this.db.prepare('UPDATE tasks SET body = json_set(body, \'$.permissions.requiresApprovalFor\', json(?)) WHERE id = ?').run(
        JSON.stringify(required),
        task.id
      );
      this.finishExecution(exec.executionId, 'waiting_approval');
      transitionTask(task.id, 'WAITING_APPROVAL', { error: null }, undefined, this.db);
      return;
    }
    this.finishExecution(exec.executionId, error instanceof TaskTimeoutError ? 'timeout' : 'failed');

    const key = `${agent.id}|${exec.provider ?? 'builtin'}`;
    const circuit = this.circuits.get(key) ?? { failures: 0, openUntil: 0 };
    circuit.failures += 1;
    if (circuit.failures >= (this.opts.circuitThreshold ?? 5)) {
      circuit.openUntil = Date.now() + (this.opts.circuitCooldownMs ?? 60_000);
      circuit.failures = 0;
      publishEvent('circuit.open', { agentId: agent.id, provider: exec.provider, until: new Date(circuit.openUntil).toISOString() }, { agentId: agent.id }, this.db);
    }
    this.circuits.set(key, circuit);

    const current = getTask(task.id, this.db)!;
    const retryable = !(error instanceof NonRetryableError);
    if (retryable && current.attempts < current.retryPolicy.maxAttempts) {
      const delay = Math.min(current.retryPolicy.maxDelayMs, current.retryPolicy.baseDelayMs * 2 ** (current.attempts - 1));
      transitionTask(task.id, 'RETRYING', { error: message }, undefined, this.db);
      transitionTask(task.id, 'QUEUED', { notBefore: new Date(Date.now() + delay).toISOString() }, undefined, this.db);
    } else {
      transitionTask(task.id, 'FAILED', { error: message, deadLetter: retryable }, undefined, this.db);
    }
  }

  /** Hủy một task. Chỉ cây tiến trình của task đó bị dừng. */
  cancel(taskId: string): TaskContract {
    const exec = this.running.get(taskId);
    if (exec) {
      exec.stopReason = 'cancel';
      exec.controller.abort();
      if (exec.pid) void killProcessTree(exec.pid);
      return getTask(taskId, this.db)!;
    }
    const task = getTask(taskId, this.db);
    if (!task) throw new Error(`Không tìm thấy task ${taskId}`);
    return transitionTask(taskId, 'CANCELLED', {}, undefined, this.db);
  }

  pause(taskId: string): TaskContract {
    const exec = this.running.get(taskId);
    if (exec) {
      exec.stopReason = 'pause';
      exec.controller.abort();
      if (exec.pid) void killProcessTree(exec.pid);
      return getTask(taskId, this.db)!;
    }
    return transitionTask(taskId, 'PAUSED', {}, undefined, this.db);
  }

  resume(taskId: string): TaskContract {
    const task = transitionTask(taskId, 'QUEUED', { notBefore: null }, undefined, this.db);
    void this.tick();
    return task;
  }

  retry(taskId: string): TaskContract {
    const task = getTask(taskId, this.db);
    if (!task) throw new Error(`Không tìm thấy task ${taskId}`);
    const next = transitionTask(taskId, 'QUEUED', { attempts: 0, deadLetter: false, error: null, notBefore: null }, undefined, this.db);
    void this.tick();
    return next;
  }

  reassign(taskId: string, agentId: string, provider?: ProviderId | null): TaskContract {
    if (this.running.has(taskId)) throw new Error('Không thể đổi agent khi task đang chạy');
    const task = getTask(taskId, this.db);
    if (!task) throw new Error(`Không tìm thấy task ${taskId}`);
    if (!this.opts.resolveAgent(agentId)) throw new Error(`Agent ${agentId} không tồn tại`);
    return transitionTask(
      taskId,
      task.status === 'BLOCKED' || task.status === 'FAILED' ? 'QUEUED' : task.status,
      { agentId, ...(provider !== undefined ? { provider } : {}) },
      task.version,
      this.db
    );
  }

  /** Chờ tới khi không còn task chạy và không còn task sẵn sàng (dùng trong test). */
  async drain(timeoutMs = 30_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await this.tick();
      const ready = listTasks({ status: ['QUEUED', 'WAITING_RESOURCE', 'RETRYING'] }, this.db).filter(
        (t) => !t.notBefore || Date.parse(t.notBefore) <= Date.now() + 50
      );
      if (this.running.size === 0 && ready.length === 0) return;
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error('Scheduler chưa rảnh sau thời gian chờ');
  }
}
