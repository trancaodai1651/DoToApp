import crypto from 'node:crypto';
import {
  canTransition,
  type ProviderId,
  type RetryPolicy,
  type TaskContract,
  type TaskPermissions,
  type TaskResult,
  type TaskStatus,
} from '../../shared/contracts/tasks';
import { getDb, json, nowIso, transaction, type Db } from './db';
import { publishEvent } from './events';

/**
 * Repository cho task: mọi thay đổi trạng thái đi qua `transitionTask`, kiểm tra
 * (1) bảng chuyển trạng thái hợp lệ, (2) version (optimistic concurrency) để hai luồng
 * không ghi đè nhau. Không giữ trạng thái task trong biến global.
 */

export class InvalidTransitionError extends Error {}
export class ConcurrencyConflictError extends Error {}

export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${crypto.randomBytes(5).toString('hex')}`;
}

export const DEFAULT_PERMISSIONS: TaskPermissions = {
  workspaceWrite: true,
  repoPaths: [],
  network: false,
  requiresApprovalFor: [],
};

export const DEFAULT_RETRY: RetryPolicy = { maxAttempts: 3, baseDelayMs: 2000, maxDelayMs: 120_000 };

export interface CreateTaskInput {
  projectId: string;
  agentId: string;
  title: string;
  objective: string;
  parentId?: string | null;
  provider?: ProviderId | null;
  model?: string | null;
  effort?: string | null;
  requirements?: string[];
  constraints?: string[];
  inputArtifacts?: string[];
  expectedOutputs?: string[];
  acceptanceCriteria?: string[];
  input?: Record<string, unknown>;
  permissions?: Partial<TaskPermissions>;
  dependencies?: string[];
  resources?: string[];
  priority?: number;
  retryPolicy?: Partial<RetryPolicy>;
  timeoutMs?: number;
  budgetLimitUsd?: number | null;
  notBefore?: string | null;
  recurringMs?: number | null;
  idempotencyKey?: string | null;
  idempotent?: boolean;
  status?: Extract<TaskStatus, 'DRAFT' | 'QUEUED' | 'PLANNING' | 'WAITING_APPROVAL'>;
  routingReason?: string | null;
}

interface TaskRow {
  id: string;
  parent_id: string | null;
  project_id: string;
  agent_id: string;
  provider: string | null;
  model: string | null;
  effort: string | null;
  title: string;
  objective: string;
  body: string;
  status: TaskStatus;
  priority: number;
  attempts: number;
  not_before: string | null;
  recurring_ms: number | null;
  idempotency_key: string | null;
  idempotent: number;
  execution_id: string | null;
  workspace: string | null;
  result: string | null;
  error: string | null;
  checkpoint: string | null;
  dead_letter: number;
  routing_reason: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

interface TaskBody {
  requirements: string[];
  constraints: string[];
  inputArtifacts: string[];
  expectedOutputs: string[];
  acceptanceCriteria: string[];
  input: Record<string, unknown>;
  permissions: TaskPermissions;
  dependencies: string[];
  resources: string[];
  retryPolicy: RetryPolicy;
  timeoutMs: number;
  budgetLimitUsd: number | null;
}

function rowToTask(row: TaskRow): TaskContract {
  const body = json<TaskBody>(row.body, {
    requirements: [],
    constraints: [],
    inputArtifacts: [],
    expectedOutputs: [],
    acceptanceCriteria: [],
    input: {},
    permissions: DEFAULT_PERMISSIONS,
    dependencies: [],
    resources: [],
    retryPolicy: DEFAULT_RETRY,
    timeoutMs: 600_000,
    budgetLimitUsd: null,
  });
  return {
    id: row.id,
    parentId: row.parent_id,
    projectId: row.project_id,
    agentId: row.agent_id,
    provider: row.provider as ProviderId | null,
    model: row.model,
    effort: row.effort,
    title: row.title,
    objective: row.objective,
    ...body,
    workspace: row.workspace,
    status: row.status,
    priority: row.priority,
    attempts: row.attempts,
    notBefore: row.not_before,
    recurringMs: row.recurring_ms,
    idempotencyKey: row.idempotency_key,
    idempotent: row.idempotent === 1,
    executionId: row.execution_id,
    checkpoint: json(row.checkpoint, null),
    result: json<TaskResult | null>(row.result, null),
    error: row.error,
    deadLetter: row.dead_letter === 1,
    routingReason: row.routing_reason,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createTask(input: CreateTaskInput, db: Db = getDb()): TaskContract {
  return transaction(db, () => {
    if (input.idempotencyKey) {
      const existing = db.prepare('SELECT * FROM tasks WHERE idempotency_key = ?').get(input.idempotencyKey) as
        | TaskRow
        | undefined;
      if (existing) return rowToTask(existing);
    }
    const id = newId('task');
    const now = nowIso();
    const body: TaskBody = {
      requirements: input.requirements ?? [],
      constraints: input.constraints ?? [],
      inputArtifacts: input.inputArtifacts ?? [],
      expectedOutputs: input.expectedOutputs ?? [],
      acceptanceCriteria: input.acceptanceCriteria ?? [],
      input: input.input ?? {},
      permissions: { ...DEFAULT_PERMISSIONS, ...input.permissions },
      dependencies: input.dependencies ?? [],
      resources: input.resources ?? [],
      retryPolicy: { ...DEFAULT_RETRY, ...input.retryPolicy },
      timeoutMs: input.timeoutMs ?? 600_000,
      budgetLimitUsd: input.budgetLimitUsd ?? null,
    };
    for (const dep of body.dependencies) {
      if (!db.prepare('SELECT 1 FROM tasks WHERE id = ?').get(dep)) {
        throw new Error(`Task phụ thuộc không tồn tại: ${dep}`);
      }
    }
    db.prepare(
      `INSERT INTO tasks (id, parent_id, project_id, agent_id, provider, model, effort, title, objective, body,
        status, priority, attempts, not_before, recurring_ms, idempotency_key, idempotent, routing_reason,
        version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(
      id,
      input.parentId ?? null,
      input.projectId,
      input.agentId,
      input.provider ?? null,
      input.model ?? null,
      input.effort ?? null,
      input.title,
      input.objective,
      JSON.stringify(body),
      input.status ?? 'QUEUED',
      input.priority ?? 0,
      input.notBefore ?? null,
      input.recurringMs ?? null,
      input.idempotencyKey ?? null,
      input.idempotent ? 1 : 0,
      input.routingReason ?? null,
      now,
      now
    );
    const insertDep = db.prepare('INSERT OR IGNORE INTO task_deps (task_id, depends_on) VALUES (?, ?)');
    for (const dep of body.dependencies) insertDep.run(id, dep);
    const task = getTask(id, db)!;
    publishEvent('task.created', { status: task.status, title: task.title }, { taskId: id, agentId: task.agentId }, db);
    return task;
  });
}

export function getTask(id: string, db: Db = getDb()): TaskContract | null {
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined;
  return row ? rowToTask(row) : null;
}

export interface TaskFilter {
  status?: TaskStatus[];
  agentId?: string;
  projectId?: string;
  parentId?: string;
  limit?: number;
}

export function listTasks(filter: TaskFilter = {}, db: Db = getDb()): TaskContract[] {
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  if (filter.status?.length) {
    clauses.push(`status IN (${filter.status.map(() => '?').join(',')})`);
    params.push(...filter.status);
  }
  if (filter.agentId) {
    clauses.push('agent_id = ?');
    params.push(filter.agentId);
  }
  if (filter.projectId) {
    clauses.push('project_id = ?');
    params.push(filter.projectId);
  }
  if (filter.parentId) {
    clauses.push('parent_id = ?');
    params.push(filter.parentId);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  params.push(Math.min(filter.limit ?? 500, 5000));
  const rows = db
    .prepare(`SELECT * FROM tasks ${where} ORDER BY priority DESC, created_at ASC LIMIT ?`)
    .all(...params) as unknown as TaskRow[];
  return rows.map(rowToTask);
}

export interface TransitionPatch {
  attempts?: number;
  notBefore?: string | null;
  executionId?: string | null;
  workspace?: string | null;
  result?: TaskResult | null;
  error?: string | null;
  checkpoint?: Record<string, unknown> | null;
  deadLetter?: boolean;
  provider?: ProviderId | null;
  model?: string | null;
  effort?: string | null;
  agentId?: string;
}

/**
 * Chuyển trạng thái có kiểm tra. `expectedVersion` (nếu truyền) phải khớp phiên bản hiện tại.
 */
export function transitionTask(
  id: string,
  to: TaskStatus,
  patch: TransitionPatch = {},
  expectedVersion?: number,
  db: Db = getDb()
): TaskContract {
  return transaction(db, () => {
    const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined;
    if (!row) throw new Error(`Không tìm thấy task ${id}`);
    if (expectedVersion !== undefined && row.version !== expectedVersion) {
      throw new ConcurrencyConflictError(`Task ${id} đã bị thay đổi (version ${row.version} ≠ ${expectedVersion})`);
    }
    if (row.status !== to && !canTransition(row.status, to)) {
      throw new InvalidTransitionError(`Không thể chuyển task ${id} từ ${row.status} sang ${to}`);
    }
    const sets: string[] = ['status = ?', 'version = version + 1', 'updated_at = ?'];
    const params: (string | number | null)[] = [to, nowIso()];
    const map: [keyof TransitionPatch, string, (v: unknown) => string | number | null][] = [
      ['attempts', 'attempts', (v) => v as number],
      ['notBefore', 'not_before', (v) => (v as string | null) ?? null],
      ['executionId', 'execution_id', (v) => (v as string | null) ?? null],
      ['workspace', 'workspace', (v) => (v as string | null) ?? null],
      ['result', 'result', (v) => (v == null ? null : JSON.stringify(v))],
      ['error', 'error', (v) => (v as string | null) ?? null],
      ['checkpoint', 'checkpoint', (v) => (v == null ? null : JSON.stringify(v))],
      ['deadLetter', 'dead_letter', (v) => (v ? 1 : 0)],
      ['provider', 'provider', (v) => (v as string | null) ?? null],
      ['model', 'model', (v) => (v as string | null) ?? null],
      ['effort', 'effort', (v) => (v as string | null) ?? null],
      ['agentId', 'agent_id', (v) => v as string],
    ];
    for (const [key, column, convert] of map) {
      if (key in patch) {
        sets.push(`${column} = ?`);
        params.push(convert(patch[key]));
      }
    }
    params.push(id);
    db.prepare(`UPDATE tasks SET ${sets.join(', ')} WHERE id = ?`).run(...params);
    const task = getTask(id, db)!;
    if (row.status !== to) {
      publishEvent(
        'task.status',
        { from: row.status, to, error: task.error, attempts: task.attempts },
        { taskId: id, agentId: task.agentId },
        db
      );
    }
    return task;
  });
}

export function saveCheckpoint(id: string, checkpoint: Record<string, unknown>, db: Db = getDb()): void {
  db.prepare('UPDATE tasks SET checkpoint = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(checkpoint), nowIso(), id);
}

export function dependenciesSatisfied(task: TaskContract, db: Db = getDb()): 'ok' | 'waiting' | 'failed' {
  if (task.dependencies.length === 0) return 'ok';
  const rows = db
    .prepare(`SELECT status FROM tasks WHERE id IN (${task.dependencies.map(() => '?').join(',')})`)
    .all(...task.dependencies) as { status: TaskStatus }[];
  if (rows.length < task.dependencies.length) return 'failed';
  if (task.input.allowFailedDependencies === true) {
    // Task tổng hợp: chạy khi mọi task phụ thuộc đã kết thúc, kể cả thất bại.
    const finished = ['COMPLETED', 'FAILED', 'CANCELLED', 'BLOCKED'];
    return rows.every((r) => finished.includes(r.status)) ? 'ok' : 'waiting';
  }
  if (rows.some((r) => r.status === 'FAILED' || r.status === 'CANCELLED')) return 'failed';
  return rows.every((r) => r.status === 'COMPLETED') ? 'ok' : 'waiting';
}

export function countByStatus(db: Db = getDb()): Record<string, number> {
  const rows = db.prepare('SELECT status, COUNT(*) AS n FROM tasks GROUP BY status').all() as {
    status: string;
    n: number;
  }[];
  return Object.fromEntries(rows.map((r) => [r.status, r.n]));
}
