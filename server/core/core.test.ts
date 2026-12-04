import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import type { AgentManifest } from '../../shared/contracts/agents';
import { canTransition } from '../../shared/contracts/tasks';
import { decideApproval, listApprovals } from './approvals';
import { openDatabase, type Db } from './db';
import { acquireLock, getLock, releaseLock } from './locks';
import { NonRetryableError, Scheduler, type ResolvedAgent, type TaskHandler } from './scheduler';
import { isAlive, runProcess } from './supervisor';
import { ConcurrencyConflictError, createTask, getTask, InvalidTransitionError, transitionTask } from './taskStore';
import { assertAgentAccess, resolveInside, WorkspaceAccessError } from './workspace';

let dir: string;
let db: Db;

function agent(id: string, patch: Partial<AgentManifest> = {}): AgentManifest {
  return {
    id,
    name: id,
    nameEn: id,
    group: 'system',
    description: '',
    systemPrompt: '',
    capabilities: [],
    keywords: [],
    executor: 'builtin',
    builtinHandler: id,
    supportedProviders: [],
    defaultProvider: null,
    defaultModel: null,
    defaultEffort: null,
    allowedSkills: [],
    allowedTools: [],
    approvalRequiredFor: [],
    usesWorktree: false,
    memoryNamespace: id,
    limits: { timeoutMs: 60_000, maxConcurrent: 2 },
    retry: { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 50 },
    maturity: 'active',
    version: '1',
    ...patch,
  };
}

function makeScheduler(agents: AgentManifest[], handlers: Record<string, TaskHandler>, extra: Partial<ConstructorParameters<typeof Scheduler>[0]> = {}) {
  const map = new Map<string, ResolvedAgent>(agents.map((a) => [a.id, { manifest: a, enabled: true }]));
  return new Scheduler({
    db,
    resolveAgent: (id) => map.get(id) ?? null,
    handlers,
    limits: () => ({ mode: 'balanced', globalConcurrency: 8, memoryCeiling: 1, providerConcurrency: 2 }),
    memoryRatio: () => 0,
    tickMs: 20,
    heartbeatMs: 20,
    workspaceBase: path.join(dir, 'ws'),
    ...extra,
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const base = { projectId: 'p1', title: 't', objective: 'o' };

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doto-core-'));
  db = openDatabase(path.join(dir, 'test.db'));
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('state machine & task store', () => {
  test('chặn chuyển trạng thái không hợp lệ', () => {
    assert.equal(canTransition('COMPLETED', 'RUNNING'), false);
    const t = createTask({ ...base, agentId: 'a' }, db);
    assert.throws(() => transitionTask(t.id, 'COMPLETED', {}, undefined, db), InvalidTransitionError);
  });

  test('optimistic concurrency: version cũ bị từ chối', () => {
    const t = createTask({ ...base, agentId: 'a' }, db);
    transitionTask(t.id, 'PAUSED', {}, t.version, db);
    assert.throws(() => transitionTask(t.id, 'QUEUED', {}, t.version, db), ConcurrencyConflictError);
  });

  test('idempotency key trả về task đã có', () => {
    const a = createTask({ ...base, agentId: 'a', idempotencyKey: 'k1' }, db);
    const b = createTask({ ...base, agentId: 'a', idempotencyKey: 'k1' }, db);
    assert.equal(a.id, b.id);
  });
});

describe('scheduler', () => {
  test('mỗi task có execution, workspace và kết quả riêng; chạy song song giữa các agent', async () => {
    const seen = new Map<string, string>();
    let concurrent = 0;
    let peak = 0;
    const handler: TaskHandler = async (ctx) => {
      concurrent += 1;
      peak = Math.max(peak, concurrent);
      fs.writeFileSync(path.join(ctx.workspace.dirs.output, 'out.txt'), ctx.task.id);
      seen.set(ctx.task.id, ctx.workspace.root);
      await sleep(80);
      concurrent -= 1;
      return { summary: `done ${ctx.task.id}`, outputs: ['out.txt'] };
    };
    const ids = ['marketing', 'video', 'developer', 'pricing', 'slicing'];
    const s = makeScheduler(ids.map((id) => agent(id)), Object.fromEntries(ids.map((id) => [id, handler])));
    const tasks = ids.map((id) => createTask({ ...base, agentId: id }, db));
    s.start();
    await s.drain();
    await s.stop();
    assert.equal(peak, 5);
    const roots = new Set(seen.values());
    assert.equal(roots.size, 5);
    for (const t of tasks) {
      const done = getTask(t.id, db)!;
      assert.equal(done.status, 'COMPLETED');
      const out = fs.readFileSync(path.join(done.workspace!, 'output', 'out.txt'), 'utf8');
      assert.equal(out, t.id);
      assert.ok(fs.existsSync(path.join(done.workspace!, 'result.json')));
    }
  });

  test('giới hạn chạy song song theo agent', async () => {
    let concurrent = 0;
    let peak = 0;
    const s = makeScheduler([agent('a', { limits: { timeoutMs: 60_000, maxConcurrent: 1 } })], {
      a: async () => {
        concurrent += 1;
        peak = Math.max(peak, concurrent);
        await sleep(30);
        concurrent -= 1;
        return { summary: 'ok', outputs: [] };
      },
    });
    for (let i = 0; i < 4; i++) createTask({ ...base, agentId: 'a' }, db);
    s.start();
    await s.drain();
    await s.stop();
    assert.equal(peak, 1);
  });

  test('retry có backoff rồi thành công; lỗi vĩnh viễn vào dead-letter', async () => {
    let calls = 0;
    const s = makeScheduler([agent('flaky'), agent('broken')], {
      flaky: async () => {
        calls += 1;
        if (calls < 3) throw new Error('tạm thời');
        return { summary: 'ok', outputs: [] };
      },
      broken: async () => {
        throw new Error('hỏng');
      },
    });
    const ok = createTask({ ...base, agentId: 'flaky', retryPolicy: { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 40 } }, db);
    const bad = createTask({ ...base, agentId: 'broken', retryPolicy: { maxAttempts: 2, baseDelayMs: 10, maxDelayMs: 40 } }, db);
    s.start();
    await s.drain();
    await s.stop();
    assert.equal(getTask(ok.id, db)!.status, 'COMPLETED');
    assert.equal(getTask(ok.id, db)!.attempts, 3);
    const failed = getTask(bad.id, db)!;
    assert.equal(failed.status, 'FAILED');
    assert.equal(failed.deadLetter, true);
    assert.equal(failed.attempts, 2);
  });

  test('NonRetryableError không thử lại', async () => {
    const s = makeScheduler([agent('x')], {
      x: async () => {
        throw new NonRetryableError('input sai');
      },
    });
    const t = createTask({ ...base, agentId: 'x' }, db);
    s.start();
    await s.drain();
    await s.stop();
    assert.equal(getTask(t.id, db)!.attempts, 1);
    assert.equal(getTask(t.id, db)!.status, 'FAILED');
  });

  test('hủy một task chỉ dừng cây tiến trình của nó', async () => {
    const pids = new Map<string, number>();
    const handler: TaskHandler = async (ctx) => {
      const r = await runProcess({
        command: process.execPath,
        args: ['-e', 'setTimeout(()=>{}, 20000)'],
        cwd: ctx.workspace.root,
        timeoutMs: 20_000,
        signal: ctx.signal,
        onSpawn: (pid) => {
          pids.set(ctx.task.agentId, pid);
          ctx.onPid(pid);
        },
      });
      if (r.cancelled) throw new Error('cancelled');
      return { summary: 'ok', outputs: [] };
    };
    const s = makeScheduler([agent('video'), agent('marketing')], { video: handler, marketing: handler });
    const video = createTask({ ...base, agentId: 'video' }, db);
    const marketing = createTask({ ...base, agentId: 'marketing' }, db);
    s.start();
    while (pids.size < 2) await sleep(20);
    s.cancel(video.id);
    await sleep(300);
    assert.equal(isAlive(pids.get('video')!), false);
    assert.equal(isAlive(pids.get('marketing')!), true);
    assert.equal(getTask(video.id, db)!.status, 'CANCELLED');
    assert.equal(getTask(marketing.id, db)!.status, 'RUNNING');
    s.cancel(marketing.id);
    await sleep(300);
    await s.stop();
    assert.equal(isAlive(pids.get('marketing')!), false);
  });

  test('agent crash không ảnh hưởng agent khác', async () => {
    const s = makeScheduler([agent('crashy', { retry: { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1 } }), agent('steady')], {
      crashy: async () => {
        throw new TypeError('undefined is not a function');
      },
      steady: async () => ({ summary: 'ok', outputs: [] }),
    });
    const a = createTask({ ...base, agentId: 'crashy', retryPolicy: { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1 } }, db);
    const b = createTask({ ...base, agentId: 'steady' }, db);
    s.start();
    await s.drain();
    await s.stop();
    assert.equal(getTask(a.id, db)!.status, 'FAILED');
    assert.equal(getTask(b.id, db)!.status, 'COMPLETED');
  });

  test('khóa máy in: hai task cùng máy chạy tuần tự', async () => {
    const timeline: string[] = [];
    const handler: TaskHandler = async (ctx) => {
      timeline.push(`start:${ctx.task.id}`);
      await sleep(60);
      timeline.push(`end:${ctx.task.id}`);
      return { summary: 'ok', outputs: [] };
    };
    const s = makeScheduler([agent('slicing'), agent('printer')], { slicing: handler, printer: handler });
    const a = createTask({ ...base, agentId: 'slicing', resources: ['printer:creator5-01'] }, db);
    const b = createTask({ ...base, agentId: 'printer', resources: ['printer:creator5-01'] }, db);
    s.start();
    await s.drain();
    await s.stop();
    assert.deepEqual(timeline, [`start:${a.id}`, `end:${a.id}`, `start:${b.id}`, `end:${b.id}`]);
    assert.equal(getLock('printer:creator5-01', db), null);
  });

  test('dependency DAG: task con chờ task cha; cha thất bại thì con BLOCKED', async () => {
    const order: string[] = [];
    const s = makeScheduler([agent('a', { retry: { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1 } })], {
      a: async (ctx) => {
        order.push(ctx.task.title);
        if (ctx.task.title === 'boom') throw new NonRetryableError('x');
        return { summary: 'ok', outputs: [] };
      },
    });
    const first = createTask({ ...base, agentId: 'a', title: 'first' }, db);
    const second = createTask({ ...base, agentId: 'a', title: 'second', dependencies: [first.id], priority: 10 }, db);
    const boom = createTask({ ...base, agentId: 'a', title: 'boom' }, db);
    const orphan = createTask({ ...base, agentId: 'a', title: 'orphan', dependencies: [boom.id] }, db);
    s.start();
    await s.drain();
    await s.stop();
    assert.ok(order.indexOf('first') < order.indexOf('second'));
    assert.equal(getTask(second.id, db)!.status, 'COMPLETED');
    assert.equal(getTask(orphan.id, db)!.status, 'BLOCKED');
  });

  test('phê duyệt: chờ duyệt trước khi bắt đầu in', async () => {
    let ran = false;
    const s = makeScheduler([agent('printer')], {
      printer: async () => {
        ran = true;
        return { summary: 'ok', outputs: [] };
      },
    });
    const t = createTask({ ...base, agentId: 'printer', permissions: { requiresApprovalFor: ['print_start'] } }, db);
    s.start();
    await sleep(100);
    assert.equal(getTask(t.id, db)!.status, 'WAITING_APPROVAL');
    assert.equal(ran, false);
    const pending = listApprovals('pending', db);
    assert.equal(pending.length, 1);
    decideApproval(pending[0].id, true, 'owner', db);
    await s.drain();
    await s.stop();
    assert.equal(ran, true);
    assert.equal(getTask(t.id, db)!.status, 'COMPLETED');
  });

  test('quota hết thì task chờ, provider khác vẫn chạy', async () => {
    const gate = (p: string) => (p === 'claude_code' ? 'stop' : 'ok') as 'stop' | 'ok';
    const s = makeScheduler(
      [
        agent('dev', { executor: 'provider', defaultProvider: 'claude_code', supportedProviders: ['claude_code', 'codex'] }),
      ],
      { provider: async () => ({ summary: 'ok', outputs: [] }) },
      { quotaGate: gate }
    );
    const blocked = createTask({ ...base, agentId: 'dev', provider: 'claude_code' }, db);
    const other = createTask({ ...base, agentId: 'dev', provider: 'codex' }, db);
    s.start();
    await sleep(150);
    await s.stop();
    assert.equal(getTask(blocked.id, db)!.status, 'WAITING_QUOTA');
    assert.equal(getTask(other.id, db)!.status, 'COMPLETED');
  });

  test('khôi phục sau restart: chỉ task idempotent tự chạy lại', () => {
    const idem = createTask({ ...base, agentId: 'a', idempotent: true }, db);
    const side = createTask({ ...base, agentId: 'a', idempotent: false }, db);
    transitionTask(idem.id, 'RUNNING', {}, undefined, db);
    transitionTask(side.id, 'RUNNING', {}, undefined, db);
    acquireLock('browser:facebook', `task:${side.id}`, 60_000, {}, db);
    const s = makeScheduler([agent('a')], {});
    const r = s.recover();
    assert.deepEqual(new Set(r.interrupted), new Set([idem.id, side.id]));
    assert.deepEqual(r.requeued, [idem.id]);
    assert.equal(getTask(idem.id, db)!.status, 'QUEUED');
    assert.equal(getTask(side.id, db)!.status, 'INTERRUPTED');
    assert.equal(getLock('browser:facebook', db), null);
  });
});

describe('locks & workspace', () => {
  test('lease hết hạn thì người khác lấy được', () => {
    assert.equal(acquireLock('repo:x', 'a', 1000, {}, db, 0), true);
    assert.equal(acquireLock('repo:x', 'b', 1000, {}, db, 500), false);
    assert.equal(acquireLock('repo:x', 'b', 1000, {}, db, 1500), true);
    assert.equal(releaseLock('repo:x', 'a', db), false);
    assert.equal(releaseLock('repo:x', 'b', db), true);
  });

  test('chặn path traversal và truy cập workspace của agent khác', () => {
    const a = path.join(dir, 'ws', 'a');
    const b = path.join(dir, 'ws', 'b');
    fs.mkdirSync(a, { recursive: true });
    fs.mkdirSync(b, { recursive: true });
    assert.throws(() => resolveInside(a, '../b/secret.txt'), WorkspaceAccessError);
    assert.throws(() => resolveInside(a, '/etc/passwd'), WorkspaceAccessError);
    fs.symlinkSync(b, path.join(a, 'link'));
    assert.throws(() => resolveInside(a, 'link/x.txt'), WorkspaceAccessError);
    assert.ok(resolveInside(a, 'output/x.txt').startsWith(fs.realpathSync(a)));
    assert.throws(() => assertAgentAccess([a], path.join(b, 'x')), WorkspaceAccessError);
  });
});
