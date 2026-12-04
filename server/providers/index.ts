import fs from 'node:fs';
import path from 'node:path';
import { PROVIDER_IDS, type ProviderId, type TaskResult } from '../../shared/contracts/tasks';
import { getDb, nowIso } from '../core/db';
import { NonRetryableError, type ExecutionContext, type TaskHandler } from '../core/scheduler';
import { newId } from '../core/taskStore';
import { createWorktree } from '../core/worktrees';
import { AntigravityAdapter } from './antigravity';
import { ClaudeCodeAdapter } from './claudeCode';
import { CodexAdapter } from './codex';
import type { ProviderAdapter } from './types';

/** Provider Gateway: điểm truy cập duy nhất tới các adapter AI. */

const adapters: Record<ProviderId, ProviderAdapter> = {
  claude_code: new ClaudeCodeAdapter(),
  codex: new CodexAdapter(),
  antigravity: new AntigravityAdapter(),
};

export function getProvider(id: ProviderId): ProviderAdapter {
  const adapter = adapters[id];
  if (!adapter) throw new Error(`Provider không hỗ trợ: ${id}`);
  return adapter;
}

export function listProviders(): ProviderAdapter[] {
  return PROVIDER_IDS.map((id) => adapters[id]);
}

/** Thay adapter (dùng cho test). */
export function setProviderForTesting(id: ProviderId, adapter: ProviderAdapter): void {
  adapters[id] = adapter;
}

type RateLimitListener = (provider: ProviderId, detail: string) => void;
const rateLimitListeners = new Set<RateLimitListener>();
export function onProviderRateLimited(listener: RateLimitListener): () => void {
  rateLimitListeners.add(listener);
  return () => rateLimitListeners.delete(listener);
}

export function buildPrompt(ctx: ExecutionContext): string {
  const t = ctx.task;
  const section = (title: string, items: string[]) => (items.length ? `\n## ${title}\n${items.map((i) => `- ${i}`).join('\n')}\n` : '');
  const contextFiles = fs.existsSync(ctx.workspace.dirs.context)
    ? fs.readdirSync(ctx.workspace.dirs.context).filter((f) => f !== 'prompt.md')
    : [];
  return [
    `# Nhiệm vụ: ${t.title}`,
    `Task ID: ${t.id} · Project: ${t.projectId} · Agent: ${ctx.agent.name}`,
    `\n## Mục tiêu\n${t.objective}`,
    section('Yêu cầu', t.requirements),
    section('Ràng buộc', [
      ...t.constraints,
      `Chỉ ghi file trong thư mục làm việc hiện tại và ${ctx.workspace.dirs.output}.`,
      'Không đọc hoặc in ra secret, token, mật khẩu.',
    ]),
    section('Input', [...t.inputArtifacts, ...contextFiles.map((f) => `context/${f}`)]),
    section('Đầu ra mong đợi', t.expectedOutputs),
    section('Tiêu chí nghiệm thu', t.acceptanceCriteria),
    Object.keys(t.input).length ? `\n## Tham số\n\`\`\`json\n${JSON.stringify(t.input, null, 2)}\n\`\`\`\n` : '',
  ].join('\n');
}

/** Handler chung cho mọi agent dùng AI provider. */
export const providerTaskHandler: TaskHandler = async (ctx) => {
  const provider = ctx.provider;
  if (!provider) throw new NonRetryableError('Task chưa có provider');
  const adapter = getProvider(provider);
  const { installed } = await adapter.detectInstallation();
  if (!installed) throw new NonRetryableError(`${adapter.name} chưa được cài trên máy host`);

  let cwd = ctx.workspace.root;
  const extraDirs: string[] = [ctx.workspace.dirs.output];
  const repoPath = typeof ctx.task.input.repoPath === 'string' ? ctx.task.input.repoPath : null;
  let worktree: Awaited<ReturnType<typeof createWorktree>> | null = null;
  if (ctx.agent.usesWorktree && repoPath) {
    if (!ctx.task.permissions.repoPaths.includes(repoPath)) {
      throw new NonRetryableError(`Task chưa được cấp quyền repo ${repoPath}`);
    }
    ctx.step('Tạo git worktree riêng');
    worktree = await createWorktree(repoPath, ctx.agent.id.replace(/[^A-Za-z0-9_-]/g, '-'), ctx.task.id);
    cwd = worktree.path;
    ctx.log(`Worktree ${worktree.path} trên branch ${worktree.branch}`);
  }

  const prompt = buildPrompt(ctx);
  fs.writeFileSync(path.join(ctx.workspace.dirs.context, 'prompt.md'), prompt);

  const db = getDb();
  const sessionRowId = newId('sess');
  db.prepare(
    'INSERT INTO agent_sessions (id, agent_id, project_id, provider, provider_session_id, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(sessionRowId, ctx.agent.id, ctx.task.projectId, provider, null, nowIso(), nowIso());

  // Mặc định mỗi task một phiên mới; chỉ tiếp tục phiên khi task yêu cầu rõ (cùng agent + project).
  let resume: string | null = null;
  if (ctx.task.input.resumeSession === true) {
    const prev = db
      .prepare(
        'SELECT provider_session_id FROM agent_sessions WHERE agent_id = ? AND project_id = ? AND provider = ? AND provider_session_id IS NOT NULL ORDER BY last_used_at DESC LIMIT 1'
      )
      .get(ctx.agent.id, ctx.task.projectId, provider) as { provider_session_id: string } | undefined;
    resume = prev?.provider_session_id ?? null;
  }

  ctx.step(`Chạy ${adapter.name}`);
  const result = await adapter.executeTask({
    prompt,
    systemPrompt: ctx.agent.systemPrompt,
    cwd,
    model: ctx.task.model ?? ctx.agent.defaultModel,
    effort: ctx.task.effort ?? ctx.agent.defaultEffort,
    resumeSessionId: resume,
    extraDirs,
    allowedTools: ctx.agent.allowedTools.length ? ctx.agent.allowedTools : undefined,
    timeoutMs: ctx.task.timeoutMs,
    signal: ctx.signal,
    onPid: ctx.onPid,
    onEvent: (e) => {
      if (e.kind === 'text' && e.text) ctx.log(e.text, 'stdout');
      else if (e.kind === 'error' && e.text) ctx.log(e.text, 'stderr');
    },
  });

  db.prepare('UPDATE agent_sessions SET provider_session_id = ?, last_used_at = ? WHERE id = ?').run(
    result.sessionId,
    nowIso(),
    sessionRowId
  );

  if (!result.ok) {
    if (result.cancelled) throw new Error('Task bị hủy');
    if (result.errorKind === 'rate_limit') {
      for (const l of rateLimitListeners) l(provider, result.error ?? 'rate limit');
      throw new Error(`${adapter.name} báo hết quota: ${result.error}`);
    }
    if (result.errorKind === 'auth' || result.errorKind === 'invalid_option') {
      throw new NonRetryableError(`${adapter.name}: ${result.error}`);
    }
    throw new Error(result.error ?? `${adapter.name} thất bại`);
  }

  fs.writeFileSync(path.join(ctx.workspace.dirs.output, 'response.md'), result.text);
  const out: TaskResult = {
    summary: result.text.slice(0, 600),
    outputs: ['output/response.md'],
    providerSessionId: result.sessionId ?? undefined,
    usage: result.usage ?? undefined,
    data: worktree ? { worktree: worktree.path, branch: worktree.branch, baseSha: worktree.baseSha } : undefined,
  };
  return out;
};
