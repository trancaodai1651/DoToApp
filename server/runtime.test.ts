import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, test } from 'node:test';
import { listAgents } from './agents/registry';
import { listApprovals, decideApproval } from './core/approvals';
import { createTask, getTask, listTasks, transitionTask } from './core/taskStore';
import { assertAgentAccess, WorkspaceAccessError } from './core/workspace';
import { getLock } from './core/locks';
import { isAlive } from './core/supervisor';
import { MemoryConflictError, putMemory, readableNamespaces, redact, searchMemory } from './memory/service';
import { managerTree, submitRequest } from './orchestrator/manager';
import { chooseModelEffort, pickAgent, planRequest, splitRequest, validatePlan } from './orchestrator/router';
import { ClaudeCodeAdapter, parseClaudeStreamLine } from './providers/claudeCode';
import { CodexAdapter } from './providers/codex';
import { parseChoices } from './providers/executables';
import { cachedProviderCatalog } from './providers/state';
import { backupRepository } from './system/backup';
import { createHarness, sleep, waitFor, type Harness } from './testing/harness';
import { clearRateLimit, decide, quotaGate, refreshUsage } from './usage/service';

let h: Harness | null = null;
afterEach(async () => {
  await h?.cleanup();
  h = null;
});

function gitRepo(dir: string): string {
  fs.mkdirSync(dir, { recursive: true });
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test');
  fs.writeFileSync(path.join(dir, 'README.md'), '# repo\n');
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  return fs.realpathSync(dir);
}

describe('provider adapters', () => {
  test('đọc lựa chọn effort/permission từ help thật nhiều dòng', () => {
    const help = `  --effort <level>                      Effort level for the current session
                                        (low, medium, high, xhigh, max)
  --permission-mode <mode>              Permission mode to use for the session
                                        (choices: "acceptEdits", "auto",
                                        "plan")
  --model <model>                       Model`;
    assert.deepEqual(parseChoices(help, '--effort'), ['low', 'medium', 'high', 'xhigh', 'max']);
    assert.deepEqual(parseChoices(help, '--permission-mode'), ['acceptEdits', 'auto', 'plan']);
  });

  test('parse stream-json của Claude Code', () => {
    const r = parseClaudeStreamLine(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'ok', session_id: 's1', usage: { input_tokens: 5, output_tokens: 2, cache_read_input_tokens: 1 }, total_cost_usd: 0.01 }));
    assert.equal(r?.result?.text, 'ok');
    assert.equal(r?.result?.usage?.cachedTokens, 1);
    assert.equal(parseClaudeStreamLine('not json'), null);
  });

  test('Claude adapter: phát hiện cài đặt, effort, chặn effort không hợp lệ, chạy với stdin', async () => {
    h = await createHarness();
    const claude = new ClaudeCodeAdapter();
    const status = await claude.healthCheck();
    assert.equal(status.installed, true);
    assert.equal(status.authenticated, 'yes');
    assert.deepEqual((await claude.discoverEfforts()).items, ['low', 'medium', 'high']);
    assert.equal((await claude.discoverModels()).state, 'unsupported');
    await assert.rejects(claude.buildArgs({ prompt: 'x', cwd: h.dir, effort: 'turbo', timeoutMs: 5000, signal: new AbortController().signal }));
    const { args } = await claude.buildArgs({ prompt: 'x', cwd: h.dir, effort: 'high', model: 'm1', timeoutMs: 5000, signal: new AbortController().signal });
    assert.deepEqual(args.slice(0, 4), ['--print', '--output-format', 'stream-json', '--verbose']);
    assert.ok(args.includes('--effort') && args.includes('high') && args.includes('--model'));
    const res = await claude.executeTask({ prompt: 'Task ID: abc', cwd: h.dir, timeoutMs: 10_000, signal: new AbortController().signal });
    assert.equal(res.ok, true);
    assert.match(res.text, /abc/);
    assert.ok(res.sessionId);
    assert.equal(res.usage?.inputTokens, 120);
    const limited = await claude.executeTask({ prompt: 'RATE_LIMIT', cwd: h.dir, timeoutMs: 10_000, signal: new AbortController().signal });
    assert.equal(limited.errorKind, 'rate_limit');
    const auth = await claude.executeTask({ prompt: 'AUTH_FAIL', cwd: h.dir, timeoutMs: 10_000, signal: new AbortController().signal });
    assert.equal(auth.errorKind, 'auth');
  });

  test('Codex adapter: app-server model/list, rate limit chính thức, exec --json', async () => {
    h = await createHarness();
    const codex = new CodexAdapter();
    const models = await codex.discoverModels();
    assert.equal(models.state, 'supported');
    assert.deepEqual(models.items.map((m) => m.id), ['fake-codex-large', 'fake-codex-mini']);
    assert.deepEqual((await codex.discoverEfforts('fake-codex-mini')).items, ['low', 'medium']);
    const usage = await codex.getUsage();
    assert.equal(usage.accuracy, 'official');
    assert.equal(usage.windows.find((w) => w.window === '5h')?.usedPercent, 42);
    assert.equal(usage.plan, 'plus');
    const res = await codex.executeTask({ prompt: 'Task ID: t9', cwd: h.dir, model: 'fake-codex-mini', effort: 'low', timeoutMs: 10_000, signal: new AbortController().signal });
    assert.equal(res.ok, true);
    assert.match(res.text, /t9/);
    assert.equal(res.usage?.cachedTokens, 50);
    await assert.rejects(codex.buildArgs({ prompt: 'x', cwd: h.dir, model: 'fake-codex-mini', effort: 'high', timeoutMs: 1000, signal: new AbortController().signal }));
  });

  test('Antigravity chưa cài → not_installed, không giả lập', async () => {
    h = await createHarness();
    const entry = cachedProviderCatalog().antigravity!;
    assert.equal(entry.status.installed, false);
    assert.equal(entry.models.state, 'not_installed');
  });
});

describe('usage', () => {
  test('ngưỡng 70/85/95 chỉ áp dụng cho dữ liệu chính thức', () => {
    const base = { provider: 'codex' as const, state: 'supported' as const, source: 'x', accountHint: null, plan: null, tokens: [], updatedAt: '' };
    const w = (p: number) => [{ window: '5h', usedPercent: p, resetsAt: null, windowMinutes: 300 }];
    const limits = { warn: 70, restrict: 85, stop: 95 };
    assert.equal(decide({ ...base, accuracy: 'official', windows: w(50) }, limits), 'ok');
    assert.equal(decide({ ...base, accuracy: 'official', windows: w(72) }, limits), 'warn');
    assert.equal(decide({ ...base, accuracy: 'official', windows: w(90) }, limits), 'restrict');
    assert.equal(decide({ ...base, accuracy: 'official', windows: w(96) }, limits), 'stop');
    assert.equal(decide({ ...base, accuracy: 'local_tokens', windows: w(99) }, limits), 'ok');
    assert.equal(decide(undefined, limits, Date.now() + 1000), 'stop');
  });

  test('Codex 96% → stop; refresh lưu snapshot', async () => {
    h = await createHarness();
    process.env.FAKE_CODEX_PRIMARY = '96';
    try {
      await refreshUsage('codex', true);
      assert.equal(quotaGate('codex'), 'stop');
      const rows = h.db.prepare("SELECT COUNT(*) AS n FROM usage_snapshots WHERE provider = 'codex'").get() as { n: number };
      assert.ok(rows.n >= 2);
    } finally {
      delete process.env.FAKE_CODEX_PRIMARY;
      await refreshUsage('codex', true);
    }
  });
});

describe('router & manager', () => {
  test('chọn agent theo từ khóa và chia việc nhiều bước thành DAG', async () => {
    h = await createHarness();
    const agents = listAgents();
    assert.equal(pickAgent('Tối ưu giá bán cho sản phẩm cà phê', agents).agent?.id, 'pricing');
    assert.equal(pickAgent('Nghiên cứu từ khóa SEO cho website shop', agents).agent?.id, 'seo');
    assert.equal(pickAgent('Viết mô tả sản phẩm cho cà phê', agents).agent?.id, 'content_marketing');
    const parts = splitRequest('Nghiên cứu thị trường đèn ngủ rồi viết mô tả sản phẩm. Kiểm tra tồn kho');
    assert.deepEqual(parts.map((p) => p.afterPrevious), [false, true, false]);
    const plan = planRequest({ request: 'Nghiên cứu thị trường đèn ngủ rồi viết nội dung bài đăng. Tính giá bán tối ưu', projectId: 'p1', mode: 'multi_agent' }, { agents, providers: cachedProviderCatalog(), quota: () => 'ok' });
    assert.equal(plan.subtasks.length, 3);
    assert.deepEqual(plan.subtasks[1].dependsOn, ['s1']);
    assert.deepEqual(plan.subtasks[2].dependsOn, []);
    assert.equal(plan.subtasks[2].provider, null);
    assert.ok(plan.subtasks[0].provider);
    assert.ok(plan.subtasks[0].reasons.length >= 2);
  });

  test('model/effort chỉ lấy từ danh sách provider công bố', async () => {
    h = await createHarness();
    const ctx = { agents: listAgents(), providers: cachedProviderCatalog(), quota: () => 'ok' as const };
    const complex = chooseModelEffort('claude_code', 'complex', { mode: 'full_auto' }, ctx);
    assert.equal(complex.effort, 'high');
    assert.equal(complex.model, null);
    const bad = chooseModelEffort('claude_code', 'simple', { mode: 'manual', effort: 'ultra' }, ctx);
    assert.equal(bad.warnings.length, 1);
    assert.equal(bad.effort, 'low');
    const codex = chooseModelEffort('codex', 'standard', { mode: 'manual', model: 'fake-codex-mini' }, ctx);
    assert.equal(codex.effort, 'medium');
  });

  test('validatePlan chặn agent không tồn tại, planned và phụ thuộc vòng', async () => {
    h = await createHarness();
    const s = (key: string, agentId: string, dependsOn: string[] = []) => ({ key, agentId, title: key, objective: key, dependsOn, provider: null, model: null, effort: null, complexity: 'simple' as const, reasons: [], input: {} });
    const errors = validatePlan({ mode: 'multi_agent', projectId: 'p', planner: 'provider', warnings: [], subtasks: [s('a', 'nope'), s('b', 'video_production'), s('c', 'seo', ['d']), s('d', 'seo', ['c'])] }, listAgents());
    assert.ok(errors.some((e) => e.includes('nope')));
    assert.ok(errors.some((e) => e.includes('video_production')));
    assert.ok(errors.some((e) => e.includes('vòng')));
  });

  test('AI Manager giao việc thật, tổng hợp báo cáo và ghi bộ nhớ dự án', async () => {
    h = await createHarness();
    const { managerTask } = submitRequest({ request: 'Nghiên cứu thị trường đèn in 3D rồi viết nội dung mô tả sản phẩm. Tính giá bán tối ưu', projectId: 'shop', mode: 'multi_agent', provider: 'claude_code', input: { productId: 'prod-coffee-01' } });
    assert.ok(managerTask);
    h.scheduler.start();
    await waitFor(() => listTasks({ parentId: managerTask!.id }).some((t) => t.agentId === 'ai_manager' && t.status === 'COMPLETED'), 20_000, 'tổng hợp');
    const tree = managerTree(managerTask!.id);
    const workers = tree.filter((t) => t.agentId !== 'ai_manager');
    assert.deepEqual(new Set(workers.map((t) => t.agentId)), new Set(['market_research', 'content_marketing', 'pricing']));
    // Pricing thiếu thông số phí → thất bại rõ ràng, không bịa số.
    const pricing = workers.find((t) => t.agentId === 'pricing')!;
    assert.equal(pricing.status, 'FAILED');
    assert.match(pricing.error ?? '', /Thiếu thông số định giá/);
    const research = workers.find((t) => t.agentId === 'market_research')!;
    const content = workers.find((t) => t.agentId === 'content_marketing')!;
    assert.equal(research.status, 'COMPLETED');
    assert.ok(Date.parse(content.createdAt) >= Date.parse(research.createdAt));
    assert.deepEqual(content.dependencies, [research.id]);
    const summary = tree.find((t) => t.agentId === 'ai_manager' && t.status === 'COMPLETED')!;
    const report = fs.readFileSync(path.join(summary.workspace!, 'output', 'report.md'), 'utf8');
    assert.match(report, /Hoàn thành 2\/3/);
    assert.equal(searchMemory('Báo cáo AI Manager', ['project:shop']).length, 1);
    assert.ok(fs.existsSync(path.join(h.dir, 'handoff', 'ai_manager.md')));
  });

  test('Manager dùng AI provider lập kế hoạch JSON, kiểm tra rồi giao việc', async () => {
    h = await createHarness();
    const { managerTask } = submitRequest({ request: 'PLAN_JSON chuẩn bị ra mắt sản phẩm', projectId: 'p2', mode: 'full_auto' }, { planner: 'provider', plannerProvider: 'claude_code' });
    h.scheduler.start();
    await waitFor(() => getTask(managerTask!.id)?.status === 'COMPLETED', 15_000, 'lập kế hoạch');
    const children = listTasks({ parentId: managerTask!.id }).filter((t) => t.agentId !== 'ai_manager');
    assert.deepEqual(children.map((c) => c.agentId).sort(), ['content_marketing', 'market_research']);
    const plan = getTask(managerTask!.id)!.result!.data!.plan as { planner: string };
    assert.equal(plan.planner, 'provider');
  });
});

describe('memory', () => {
  test('che secret, phát hiện xung đột version, phân quyền namespace', async () => {
    h = await createHarness();
    const e = putMemory('agent:seo', 'notes', 'token = ghp_abcdefghijklmnopqrstuvwxyz123456 và password: hunter2hunter2', 'seo');
    assert.ok(!e.value.includes('ghp_abc'));
    assert.ok(!e.value.includes('hunter2hunter2'));
    assert.throws(() => putMemory('agent:seo', 'notes', 'x', 'seo', 0), MemoryConflictError);
    putMemory('agent:pricing', 'secret-plan', 'kế hoạch riêng của pricing', 'pricing');
    assert.equal(searchMemory('kế hoạch riêng', readableNamespaces('seo', 'p1')).length, 0);
    assert.equal(searchMemory('kế hoạch riêng', readableNamespaces('pricing', 'p1')).length, 1);
    assert.equal(redact('AKIAABCDEFGHIJKLMNOP'), '[REDACTED]');
  });
});

describe('backup', () => {
  test('clone → update → snapshot khi đích có thay đổi; xác minh SHA', async () => {
    h = await createHarness();
    const src = gitRepo(path.join(h.dir, 'src'));
    const dest = path.join(h.dir, 'backup', 'DotoApp');
    const first = await backupRepository(src, dest);
    assert.equal(first.mode, 'clone');
    assert.equal(first.verify.ok, true);
    const second = await backupRepository(src, dest);
    assert.equal(second.mode, 'update');
    fs.appendFileSync(path.join(dest, 'README.md'), 'local change');
    const third = await backupRepository(src, dest);
    assert.equal(third.mode, 'snapshot');
    assert.match(fs.readFileSync(path.join(dest, 'README.md'), 'utf8'), /local change/);
    await assert.rejects(backupRepository(src, 'E:\\_TRAN CAO DAI\\CODE\\DotoApp'), /BLOCKED/);
  });
});

describe('concurrency (bộ kiểm thử bắt buộc)', () => {
  test('1. Nhiều agent khác nhau chạy đồng thời với task, session, workspace, output riêng', async () => {
    h = await createHarness();
    const repo = gitRepo(path.join(h.dir, 'repo'));
    const specs = [
      { agentId: 'marketing_strategy', provider: 'claude_code' as const, objective: 'Chiến lược SLEEP:300' },
      { agentId: 'script_writing', provider: 'codex' as const, objective: 'Kịch bản video SLEEP:300' },
      { agentId: 'backend_developer', provider: 'claude_code' as const, objective: 'Viết API SLEEP:300', input: { repoPath: repo }, permissions: { repoPaths: [repo] } },
      { agentId: 'pricing', provider: null, objective: 'Tính giá', input: { productId: 'prod-coffee-01', pricing: { platformFeePercent: 8, paymentFeePercent: 2, dailyAdBudgetVnd: 500000, estimatedCpcVnd: 2000, baseConversionRatePercent: 3, competitorAvgPriceVnd: 250000, targetMinMarginPercent: 15 } } },
      { agentId: 'system_admin', provider: null, objective: 'Báo cáo hệ thống' },
    ];
    const tasks = specs.map((s) => createTask({ projectId: 'p1', title: s.agentId, ...s }));
    h.scheduler.start();
    await waitFor(() => tasks.every((t) => getTask(t.id)!.status === 'COMPLETED'), 20_000, 'hoàn thành');
    const done = tasks.map((t) => getTask(t.id)!);
    assert.equal(new Set(done.map((t) => t.workspace)).size, 5);
    assert.equal(new Set(done.map((t) => t.executionId)).size, 5);
    const sessions = done.filter((t) => t.provider).map((t) => t.result?.providerSessionId);
    assert.equal(new Set(sessions).size, 3);
    for (const t of done) assert.ok(fs.readdirSync(path.join(t.workspace!, 'output')).length > 0);
    const dev = done.find((t) => t.agentId === 'backend_developer')!;
    assert.match(String(dev.result?.data?.branch), /^agent\/backend_developer\//);
  });

  test('2. Hai agent cùng dùng Claude Code không trộn session/context/output', async () => {
    h = await createHarness();
    const a = createTask({ projectId: 'p', agentId: 'content_marketing', provider: 'claude_code', title: 'A', objective: 'Nội dung A SLEEP:200' });
    const b = createTask({ projectId: 'p', agentId: 'seo', provider: 'claude_code', title: 'B', objective: 'SEO B SLEEP:200' });
    h.scheduler.start();
    await waitFor(() => [a, b].every((t) => getTask(t.id)!.status === 'COMPLETED'), 15_000);
    const ra = getTask(a.id)!;
    const rb = getTask(b.id)!;
    assert.notEqual(ra.result?.providerSessionId, rb.result?.providerSessionId);
    assert.match(ra.result!.summary, new RegExp(a.id));
    assert.match(rb.result!.summary, new RegExp(b.id));
    assert.doesNotMatch(ra.result!.summary, new RegExp(b.id));
    const calls = fs.readFileSync(h.claudeLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { taskId: string; cwd: string });
    assert.notEqual(calls.find((c) => c.taskId === a.id)!.cwd, calls.find((c) => c.taskId === b.id)!.cwd);
  });

  test('3. Hai agent sửa cùng repo dùng worktree và branch riêng', async () => {
    h = await createHarness();
    const repo = gitRepo(path.join(h.dir, 'repo'));
    const mk = (agentId: string) => createTask({ projectId: 'p', agentId, provider: 'claude_code', title: agentId, objective: 'Sửa code SLEEP:200', input: { repoPath: repo }, permissions: { repoPaths: [repo] } });
    const fe = mk('frontend_developer');
    const be = mk('backend_developer');
    h.scheduler.start();
    await waitFor(() => [fe, be].every((t) => getTask(t.id)!.status === 'COMPLETED'), 15_000);
    const branches = execFileSync('git', ['branch', '--list', 'agent/*'], { cwd: repo, encoding: 'utf8' });
    assert.match(branches, new RegExp(`agent/frontend_developer/${fe.id}`));
    assert.match(branches, new RegExp(`agent/backend_developer/${be.id}`));
    const wtFe = String(getTask(fe.id)!.result!.data!.worktree);
    const wtBe = String(getTask(be.id)!.result!.data!.worktree);
    assert.notEqual(wtFe, wtBe);
    assert.ok(fs.existsSync(path.join(wtFe, `touched-${fe.id}.txt`)));
    assert.ok(!fs.existsSync(path.join(wtFe, `touched-${be.id}.txt`)));
    assert.ok(!fs.existsSync(path.join(repo, `touched-${fe.id}.txt`)));
    // Task không được cấp quyền repo thì bị từ chối.
    const denied = createTask({ projectId: 'p', agentId: 'qa_tester', provider: 'claude_code', title: 'x', objective: 'x', input: { repoPath: repo } });
    await waitFor(() => getTask(denied.id)!.status === 'FAILED', 10_000);
    assert.match(getTask(denied.id)!.error ?? '', /chưa được cấp quyền repo/);
  });

  test('4. Hủy một agent chỉ dừng tiến trình của agent đó', async () => {
    h = await createHarness();
    const video = createTask({ projectId: 'p', agentId: 'script_writing', provider: 'claude_code', title: 'video', objective: 'SLEEP:8000' });
    const others = ['marketing_strategy', 'seo', 'content_marketing'].map((agentId) => createTask({ projectId: 'p', agentId, provider: 'claude_code', title: agentId, objective: 'SLEEP:1500' }));
    h.scheduler.start();
    const pidOf = (id: string) => (h!.db.prepare('SELECT pid FROM executions WHERE task_id = ? AND pid IS NOT NULL').get(id) as { pid: number } | undefined)?.pid;
    await waitFor(() => [video, ...others].every((t) => pidOf(t.id)), 10_000, 'tất cả đã spawn');
    const videoPid = pidOf(video.id)!;
    h.scheduler.cancel(video.id);
    await waitFor(() => getTask(video.id)!.status === 'CANCELLED', 10_000);
    assert.equal(isAlive(videoPid), false);
    for (const o of others) assert.equal(isAlive(pidOf(o.id)!), true, `${o.agentId} vẫn phải chạy`);
    await waitFor(() => others.every((t) => getTask(t.id)!.status === 'COMPLETED'), 15_000);
  });

  test('5. Agent crash không làm sập runtime hay agent khác', async () => {
    h = await createHarness();
    const crash = createTask({ projectId: 'p', agentId: 'seo', provider: 'claude_code', title: 'crash', objective: 'CRASH', retryPolicy: { maxAttempts: 1, baseDelayMs: 10, maxDelayMs: 10 } });
    const ok = createTask({ projectId: 'p', agentId: 'content_marketing', provider: 'claude_code', title: 'ok', objective: 'SLEEP:100' });
    h.scheduler.start();
    await waitFor(() => getTask(crash.id)!.status === 'FAILED' && getTask(ok.id)!.status === 'COMPLETED', 15_000);
    const after = createTask({ projectId: 'p', agentId: 'system_admin', title: 'after', objective: 'x' });
    await waitFor(() => getTask(after.id)!.status === 'COMPLETED', 10_000, 'runtime vẫn chạy');
  });

  test('6. Provider hết quota → task chờ; provider khác vẫn nhận việc', async () => {
    h = await createHarness();
    const limited = createTask({ projectId: 'p', agentId: 'seo', provider: 'claude_code', title: 'rl', objective: 'RATE_LIMIT', retryPolicy: { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 10 } });
    h.scheduler.start();
    await waitFor(() => quotaGate('claude_code') === 'stop', 10_000, 'đánh dấu hết quota');
    const claudeTask = createTask({ projectId: 'p', agentId: 'content_marketing', provider: 'claude_code', title: 'wait', objective: 'x' });
    const codexTask = createTask({ projectId: 'p', agentId: 'content_marketing', provider: 'codex', title: 'go', objective: 'x' });
    await waitFor(() => getTask(codexTask.id)!.status === 'COMPLETED', 10_000);
    assert.equal(getTask(claudeTask.id)!.status, 'WAITING_QUOTA');
    // Hủy task gây lỗi quota trước khi gỡ chặn, nếu không nó chạy lại và chặn tiếp (đúng hành vi).
    h.scheduler.cancel(limited.id);
    clearRateLimit('claude_code');
    await waitFor(() => getTask(claudeTask.id)!.status === 'COMPLETED', 10_000);
    assert.equal(getTask(limited.id)!.status === 'COMPLETED', false);
  });

  test('7. Khóa máy in: hai task trên cùng máy không chạy chồng', async () => {
    h = await createHarness();
    const a = createTask({ projectId: 'p', agentId: 'seo', provider: 'claude_code', title: 'a', objective: 'SLEEP:400', resources: ['printer:creator5-01'] });
    const b = createTask({ projectId: 'p', agentId: 'content_marketing', provider: 'claude_code', title: 'b', objective: 'SLEEP:100', resources: ['printer:creator5-01'] });
    h.scheduler.start();
    await waitFor(() => getTask(a.id)!.status === 'RUNNING', 5000);
    await sleep(100);
    assert.equal(getTask(b.id)!.status, 'WAITING_RESOURCE');
    assert.equal(getLock('printer:creator5-01')?.owner, `task:${a.id}`);
    await waitFor(() => [a, b].every((t) => getTask(t.id)!.status === 'COMPLETED'), 10_000);
    assert.equal(getLock('printer:creator5-01'), null);
  });

  test('8. Restart host khi nhiều task đang chạy: không tạo tác dụng phụ trùng', async () => {
    h = await createHarness();
    const idem = createTask({ projectId: 'p', agentId: 'system_admin', title: 'idem', objective: 'x', idempotent: true });
    const side = createTask({ projectId: 'p', agentId: 'inventory', title: 'side', objective: 'x', input: { productId: 'prod-coffee-01', delta: 5 } });
    transitionTask(idem.id, 'RUNNING');
    transitionTask(side.id, 'RUNNING');
    const r = h.scheduler.recover();
    assert.equal(r.interrupted.length, 2);
    h.scheduler.start();
    await waitFor(() => getTask(idem.id)!.status === 'COMPLETED', 10_000);
    await sleep(200);
    assert.equal(getTask(side.id)!.status, 'INTERRUPTED');
    const execs = h.db.prepare('SELECT COUNT(*) AS n FROM executions WHERE task_id = ?').get(side.id) as { n: number };
    assert.equal(execs.n, 0, 'task có tác dụng phụ không tự chạy lại');
  });

  test('9. Agent không truy cập được workspace/bộ nhớ của agent khác', async () => {
    h = await createHarness();
    const a = createTask({ projectId: 'p', agentId: 'system_admin', title: 'a', objective: 'x' });
    const b = createTask({ projectId: 'p', agentId: 'knowledge_management', title: 'b', objective: 'x', input: { query: 'bí mật' } });
    putMemory('agent:pricing', 'k', 'bí mật của pricing', 'pricing');
    h.scheduler.start();
    await waitFor(() => [a, b].every((t) => getTask(t.id)!.status === 'COMPLETED'), 10_000);
    const wa = getTask(a.id)!.workspace!;
    const wb = getTask(b.id)!.workspace!;
    assert.throws(() => assertAgentAccess([wb], path.join(wa, 'output', 'system.json')), WorkspaceAccessError);
    assert.equal(getTask(b.id)!.result!.data!.count, 0);
  });

  test('10. Stress 5/10/20 task đồng thời (CLI giả lập) và ghi số liệu', async () => {
    h = await createHarness();
    h.scheduler.start();
    const results: Record<string, unknown>[] = [];
    for (const n of [5, 10, 20]) {
      const started = Date.now();
      let peakRss = 0;
      const sampler = setInterval(() => {
        peakRss = Math.max(peakRss, process.memoryUsage().rss);
      }, 20);
      const tasks = Array.from({ length: n }, (_, i) =>
        createTask({ projectId: 'stress', agentId: ['seo', 'content_marketing', 'marketing_strategy', 'market_research'][i % 4], provider: i % 3 === 0 ? 'codex' : 'claude_code', title: `s${i}`, objective: 'SLEEP:150' })
      );
      await waitFor(() => tasks.every((t) => ['COMPLETED', 'FAILED'].includes(getTask(t.id)!.status)), 60_000, `stress ${n}`);
      clearInterval(sampler);
      const latencies = tasks.map((t) => {
        const row = h!.db.prepare('SELECT started_at FROM executions WHERE task_id = ? ORDER BY started_at LIMIT 1').get(t.id) as { started_at: string };
        return Date.parse(row.started_at) - Date.parse(getTask(t.id)!.createdAt);
      });
      const failed = tasks.filter((t) => getTask(t.id)!.status === 'FAILED').length;
      results.push({ tasks: n, wallMs: Date.now() - started, maxQueueLatencyMs: Math.max(...latencies), avgQueueLatencyMs: Math.round(latencies.reduce((a, b) => a + b, 0) / n), errorRate: failed / n, peakRssMb: Math.round(peakRss / 1024 ** 2), cpus: os.cpus().length });
      assert.equal(failed, 0);
    }
    const out = process.env.DOTO_STRESS_REPORT;
    if (out) fs.writeFileSync(out, JSON.stringify(results, null, 2));
  });
});

describe('approvals in runtime', () => {
  test('agent quảng cáo chờ duyệt ads_change trước khi xếp job trình duyệt', async () => {
    h = await createHarness();
    const { tasks } = submitRequest({ request: 'chạy quảng cáo facebook', projectId: 'p', mode: 'manual', agentId: 'facebook_ads', input: { productId: 'prod-coffee-01', dailyBudgetVnd: 200000, targeting: { ageMin: 18, ageMax: 35, ageSegments: [], genders: 'all', femaleWeightPercent: 50, regions: ['HCM'], devices: ['ios'], connectionType: 'all', geoPin: { lat: 10.7, lng: 106.6, radiusKm: 10, label: 'HCM' } } } });
    h.scheduler.start();
    await waitFor(() => getTask(tasks[0].id)!.status === 'WAITING_APPROVAL', 5000);
    const pending = listApprovals('pending').find((a) => a.taskId === tasks[0].id)!;
    assert.equal(pending.action, 'ads_change');
    decideApproval(pending.id, false, 'owner');
    await waitFor(() => getTask(tasks[0].id)!.status === 'CANCELLED', 5000);
  });
});
