import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import type { CapabilityReport } from '../../shared/contracts/tasks';
import { runProcess } from '../core/supervisor';
import { classifyError, parseFlags, probe, providerConfig, resolveExecutable } from './executables';
import type {
  DiscoveryResult,
  ExecuteRequest,
  ExecuteResult,
  ModelInfo,
  ProviderAdapter,
  ProviderStatus,
  ProviderUsage,
} from './types';

/**
 * Adapter OpenAI Codex CLI.
 * - Khám phá model, effort và rate limit qua `codex app-server` (JSON-RPC trên stdio):
 *   `initialize` → `model/list`, `account/read`, `account/rateLimits/read`.
 * - Thực thi qua `codex exec --json` (JSONL event), prompt đọc từ stdin (`-`).
 * - Fallback rate limit: sự kiện `token_count` trong log phiên cục bộ ~/.codex/sessions (chỉ đọc).
 * Môi trường phát triển hiện tại không có Codex nên adapter được kiểm thử bằng CLI giả lập;
 * trạng thái với tài khoản thật: NOT VERIFIED.
 */

const NAMES = ['codex'];

type RpcResult = { id: number; result?: Record<string, unknown>; error?: { message?: string } };

/** Mở app-server, gửi các request, đợi đủ phản hồi rồi đóng. */
export async function appServerRequests(
  executable: string,
  requests: { method: string; params?: Record<string, unknown> }[],
  timeoutMs = 20_000
): Promise<Map<string, RpcResult>> {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, ['app-server'], { shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const results = new Map<string, RpcResult>();
    const pending = new Map<number, string>();
    let initialized = false;
    const send = (msg: Record<string, unknown>) => child.stdin.write(`${JSON.stringify(msg)}\n`);
    const done = () => {
      clearTimeout(timer);
      child.stdin.end();
      child.kill();
      resolve(results);
    };
    const timer = setTimeout(() => {
      child.kill();
      if (results.size) resolve(results);
      else reject(new Error('codex app-server không phản hồi'));
    }, timeoutMs);
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.stdin.on('error', () => undefined);
    readline.createInterface({ input: child.stdout }).on('line', (line) => {
      let msg: RpcResult & { method?: string };
      try {
        msg = JSON.parse(line);
      } catch {
        return;
      }
      if (typeof msg.id !== 'number') return;
      if (msg.id === 0 && !initialized) {
        initialized = true;
        send({ method: 'initialized' });
        requests.forEach((r, i) => {
          pending.set(i + 1, r.method);
          send({ method: r.method, id: i + 1, params: r.params ?? {} });
        });
        if (!requests.length) done();
        return;
      }
      const method = pending.get(msg.id);
      if (!method) return;
      results.set(method, msg);
      pending.delete(msg.id);
      if (pending.size === 0) done();
    });
    send({ method: 'initialize', id: 0, params: { clientInfo: { name: 'doto_app', title: 'DoToApp', version: '2.0.0' } } });
  });
}

interface RateLimitWindow {
  usedPercent?: number;
  used_percent?: number;
  windowDurationMins?: number;
  window_minutes?: number;
  resetsAt?: number | string;
  resets_at?: number | string;
}

function toWindow(name: string, w: RateLimitWindow | null | undefined): ProviderUsage['windows'][number] | null {
  if (!w) return null;
  const pct = w.usedPercent ?? w.used_percent;
  if (typeof pct !== 'number') return null;
  const reset = w.resetsAt ?? w.resets_at;
  return {
    window: name,
    usedPercent: pct,
    windowMinutes: w.windowDurationMins ?? w.window_minutes ?? null,
    resetsAt: typeof reset === 'number' ? new Date(reset * (reset < 1e12 ? 1000 : 1)).toISOString() : typeof reset === 'string' ? reset : null,
  };
}

export function rateLimitsToWindows(limits: Record<string, RateLimitWindow | null> | null | undefined): ProviderUsage['windows'] {
  if (!limits) return [];
  return ['primary', 'secondary']
    .map((k) => toWindow(k, limits[k]))
    .filter((w): w is NonNullable<typeof w> => Boolean(w))
    .map((w) => ({ ...w, window: w.windowMinutes === 300 ? '5h' : w.windowMinutes === 10080 ? '7d' : w.window }));
}

/** Đọc sự kiện token_count mới nhất trong log phiên Codex cục bộ. */
interface CodexTokenCount {
  rateLimits: Record<string, RateLimitWindow | null> | null;
  total: Record<string, number> | null;
  at: string | null;
}

export async function latestCodexTokenCount(sessionsDir: string): Promise<CodexTokenCount> {
  const empty: CodexTokenCount = { rateLimits: null, total: null, at: null };
  if (!fs.existsSync(sessionsDir)) return empty;
  const files: { file: string; mtime: number }[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 4) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full, depth + 1);
      else if (e.name.endsWith('.jsonl')) files.push({ file: full, mtime: fs.statSync(full).mtimeMs });
    }
  };
  walk(sessionsDir, 0);
  files.sort((a, b) => b.mtime - a.mtime);
  for (const { file } of files.slice(0, 5)) {
    let found: CodexTokenCount | null = null;
    const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
    for await (const line of rl) {
      if (!line.includes('token_count')) continue;
      try {
        const j = JSON.parse(line) as { timestamp?: string; payload?: { type?: string; rate_limits?: Record<string, RateLimitWindow>; info?: { total_token_usage?: Record<string, number> } } };
        if (j.payload?.type === 'token_count') {
          found = { rateLimits: j.payload.rate_limits ?? null, total: j.payload.info?.total_token_usage ?? null, at: j.timestamp ?? null };
        }
      } catch {
        // bỏ qua dòng hỏng
      }
    }
    if (found) return found;
  }
  return empty;
}

export class CodexAdapter implements ProviderAdapter {
  id = 'codex' as const;
  name = 'OpenAI Codex';

  async detectInstallation() {
    const executable = resolveExecutable(this.id, NAMES);
    return { installed: Boolean(executable), executable };
  }

  async detectVersion() {
    const { executable } = await this.detectInstallation();
    if (!executable) return null;
    return (await probe(executable, ['--version']))?.trim().split('\n')[0] ?? null;
  }

  private async appServer(requests: { method: string; params?: Record<string, unknown> }[]) {
    const { executable } = await this.detectInstallation();
    if (!executable) return null;
    try {
      return await appServerRequests(executable, requests);
    } catch {
      return null;
    }
  }

  async checkAuthentication() {
    const res = await this.appServer([{ method: 'account/read' }]);
    const account = res?.get('account/read');
    if (!account) return { state: 'unknown' as const, detail: 'Không đọc được trạng thái qua codex app-server' };
    const acc = (account.result?.account ?? null) as Record<string, unknown> | null;
    if (!acc) return { state: 'no' as const, detail: 'Chưa đăng nhập: chạy `codex login`' };
    return { state: 'yes' as const, detail: `Tài khoản ${String(acc.type ?? '')}${acc.planType ? ` · gói ${String(acc.planType)}` : ''}` };
  }

  async discoverModels(): Promise<DiscoveryResult<ModelInfo>> {
    const { installed } = await this.detectInstallation();
    if (!installed) return { state: 'not_installed', source: 'none', items: [] };
    const res = await this.appServer([{ method: 'model/list' }]);
    const list = res?.get('model/list');
    if (!list?.result) {
      const configured = providerConfig(this.id).models ?? [];
      return configured.length
        ? { state: 'supported', source: 'user_config', items: configured.map((id) => ({ id })) }
        : { state: 'error', source: 'codex app-server', items: [], detail: list?.error?.message ?? 'model/list không phản hồi' };
    }
    const data = (list.result.data ?? list.result.models ?? []) as Record<string, unknown>[];
    return {
      state: 'supported',
      source: 'codex app-server model/list',
      items: data.map((m) => ({
        id: String(m.model ?? m.id),
        label: typeof m.displayName === 'string' ? m.displayName : undefined,
        efforts: Array.isArray(m.supportedReasoningEfforts)
          ? (m.supportedReasoningEfforts as ({ reasoningEffort?: string } | string)[]).map((e) => (typeof e === 'string' ? e : String(e.reasoningEffort)))
          : undefined,
        defaultEffort: typeof m.defaultReasoningEffort === 'string' ? m.defaultReasoningEffort : undefined,
      })),
    };
  }

  async discoverEfforts(model?: string | null): Promise<DiscoveryResult<string>> {
    const models = await this.discoverModels();
    if (models.state !== 'supported') return { state: models.state, source: models.source, items: [], detail: models.detail };
    const target = models.items.find((m) => m.id === model) ?? models.items[0];
    return target?.efforts?.length
      ? { state: 'supported', source: models.source, items: target.efforts }
      : { state: 'unsupported', source: models.source, items: [], detail: 'Model không công bố mức reasoning effort' };
  }

  async getUsage(): Promise<ProviderUsage> {
    const updatedAt = new Date().toISOString();
    const { installed } = await this.detectInstallation();
    if (!installed) {
      return { provider: this.id, state: 'not_installed', source: 'none', accuracy: 'not_available', accountHint: null, plan: null, windows: [], tokens: [], updatedAt };
    }
    const res = await this.appServer([{ method: 'account/rateLimits/read' }, { method: 'account/read' }]);
    const limits = res?.get('account/rateLimits/read')?.result?.rateLimits as Record<string, RateLimitWindow | null> | undefined;
    const account = res?.get('account/read')?.result?.account as Record<string, unknown> | undefined;
    let windows = rateLimitsToWindows(limits);
    let source = 'codex app-server account/rateLimits/read';
    const local = await latestCodexTokenCount(path.join(os.homedir(), '.codex', 'sessions'));
    if (!windows.length && local.rateLimits) {
      windows = rateLimitsToWindows(local.rateLimits);
      source = `local session log (token_count ${local.at ?? ''})`;
    }
    return {
      provider: this.id,
      state: 'supported',
      source,
      accuracy: windows.length ? 'official' : 'not_available',
      accountHint: account ? String(account.type ?? 'account') : null,
      plan: typeof account?.planType === 'string' ? account.planType : null,
      windows,
      tokens: local.total
        ? [
            {
              window: 'last_session',
              inputTokens: local.total.input_tokens ?? 0,
              outputTokens: local.total.output_tokens ?? 0,
              cachedTokens: local.total.cached_input_tokens ?? 0,
              costUsd: null,
              byModel: {},
            },
          ]
        : [],
      updatedAt,
    };
  }

  async getCapabilities(): Promise<CapabilityReport[]> {
    const { executable } = await this.detectInstallation();
    if (!executable) return [{ name: 'execute', state: 'not_installed' }];
    const execHelp = parseFlags(await probe(executable, ['exec', '--help']));
    return [
      { name: 'execute', state: execHelp.has('--json') ? 'supported' : 'unsupported', detail: 'codex exec --json' },
      { name: 'stream', state: execHelp.has('--json') ? 'supported' : 'unsupported' },
      { name: 'resume', state: 'not_verified', detail: 'codex exec resume' },
      { name: 'model', state: execHelp.has('--model') ? 'supported' : 'unsupported' },
      { name: 'effort', state: 'not_verified', detail: '-c model_reasoning_effort=<effort>' },
      { name: 'list_models', state: 'not_verified', detail: 'app-server model/list' },
      { name: 'usage_quota', state: 'not_verified', detail: 'app-server account/rateLimits/read' },
    ];
  }

  async buildArgs(request: ExecuteRequest): Promise<{ executable: string; args: string[] }> {
    const { executable } = await this.detectInstallation();
    if (!executable) throw new Error('Codex CLI chưa được cài');
    const args = ['exec', '--json', '--skip-git-repo-check', '--sandbox', 'workspace-write', '--cd', request.cwd];
    if (request.model) args.push('--model', request.model);
    if (request.effort) {
      const efforts = await this.discoverEfforts(request.model);
      if (efforts.state === 'supported' && !efforts.items.includes(request.effort)) {
        throw new Error(`Effort "${request.effort}" không được model này hỗ trợ`);
      }
      args.push('-c', `model_reasoning_effort=${request.effort}`);
    }
    if (request.resumeSessionId) args.push('resume', request.resumeSessionId);
    args.push('-');
    return { executable, args };
  }

  async executeTask(request: ExecuteRequest): Promise<ExecuteResult> {
    const { executable, args } = await this.buildArgs(request);
    let sessionId: string | null = request.resumeSessionId ?? null;
    let text = '';
    let usage: ExecuteResult['usage'] = null;
    let failure: string | null = null;
    const prompt = request.systemPrompt ? `${request.systemPrompt}\n\n${request.prompt}` : request.prompt;
    const r = await runProcess({
      command: executable,
      args,
      cwd: request.cwd,
      timeoutMs: request.timeoutMs,
      signal: request.signal,
      stdin: prompt,
      onSpawn: request.onPid,
      onStdoutLine: (line) => {
        let ev: Record<string, unknown>;
        try {
          ev = JSON.parse(line);
        } catch {
          request.onEvent?.({ kind: 'raw', text: line });
          return;
        }
        if (ev.type === 'thread.started' && typeof ev.thread_id === 'string') sessionId = ev.thread_id;
        const item = ev.item as { type?: string; text?: string } | undefined;
        if (ev.type === 'item.completed' && item?.type === 'agent_message' && item.text) {
          text += (text ? '\n' : '') + item.text;
          request.onEvent?.({ kind: 'text', text: item.text });
        }
        if (ev.type === 'turn.completed') {
          const u = (ev.usage ?? {}) as Record<string, number>;
          usage = { inputTokens: u.input_tokens, outputTokens: u.output_tokens, cachedTokens: u.cached_input_tokens };
          request.onEvent?.({ kind: 'usage', data: { usage } });
        }
        if (ev.type === 'turn.failed' || ev.type === 'error') {
          failure = String((ev.error as { message?: string } | undefined)?.message ?? ev.message ?? 'Codex báo lỗi');
          request.onEvent?.({ kind: 'error', text: failure });
        }
      },
      onStderrLine: (line) => request.onEvent?.({ kind: 'error', text: line }),
    });
    const ok = !r.cancelled && !r.timedOut && r.exitCode === 0 && !failure;
    const errorText = ok ? null : failure ?? (r.stderr.trim() || `Codex thoát với mã ${r.exitCode}`);
    return {
      ok,
      text,
      sessionId,
      usage,
      exitCode: r.exitCode,
      cancelled: r.cancelled,
      timedOut: r.timedOut,
      error: errorText,
      errorKind: errorText ? classifyError(errorText) : null,
    };
  }

  async healthCheck(): Promise<ProviderStatus> {
    const { installed, executable } = await this.detectInstallation();
    const auth = installed ? await this.checkAuthentication() : { state: 'unknown' as const, detail: 'Chưa cài Codex CLI' };
    return {
      id: this.id,
      name: this.name,
      installed,
      executable,
      version: installed ? await this.detectVersion() : null,
      authenticated: auth.state,
      authDetail: auth.detail,
      capabilities: await this.getCapabilities(),
      checkedAt: new Date().toISOString(),
    };
  }
}
