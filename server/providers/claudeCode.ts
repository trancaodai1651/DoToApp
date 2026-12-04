import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import type { CapabilityReport } from '../../shared/contracts/tasks';
import { runProcess } from '../core/supervisor';
import { classifyError, parseChoices, parseFlags, probe, providerConfig, resolveExecutable } from './executables';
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
 * Adapter Claude Code CLI (chế độ `--print` + `--output-format stream-json`).
 * - Prompt gửi qua stdin (không lộ trong danh sách tiến trình, không giới hạn độ dài argv).
 * - Chỉ gửi cờ mà `claude --help` của bản đang cài liệt kê; giá trị effort/permission phải nằm
 *   trong danh sách lựa chọn của help.
 * - Không ghi đè cấu hình cá nhân (~/.claude), không tự chuyển sang API key.
 * - Model: CLI không có lệnh liệt kê → dùng danh sách người dùng khai báo; nếu không có thì để
 *   CLI tự chọn model mặc định.
 */

const NAMES = ['claude'];
export const STATUSLINE_FILE = path.join(os.homedir(), '.doto', 'usage', 'claude-statusline.json');

async function help(exe: string) {
  return probe(exe, ['--help']);
}

interface ParsedLine {
  sessionId?: string;
  text?: string;
  result?: { text: string; isError: boolean; usage: ExecuteResult['usage']; sessionId?: string };
}

export function parseClaudeStreamLine(line: string): ParsedLine | null {
  let msg: Record<string, unknown>;
  try {
    msg = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return null;
  }
  const out: ParsedLine = {};
  if (typeof msg.session_id === 'string') out.sessionId = msg.session_id;
  if (msg.type === 'assistant') {
    const content = (msg.message as { content?: { type: string; text?: string }[] } | undefined)?.content ?? [];
    const text = content
      .filter((c) => c.type === 'text' && c.text)
      .map((c) => c.text)
      .join('');
    if (text) out.text = text;
  }
  if (msg.type === 'result') {
    const usage = (msg.usage ?? {}) as Record<string, number>;
    out.result = {
      text: typeof msg.result === 'string' ? msg.result : '',
      isError: Boolean(msg.is_error) || (typeof msg.subtype === 'string' && msg.subtype !== 'success'),
      sessionId: typeof msg.session_id === 'string' ? msg.session_id : undefined,
      usage: {
        inputTokens: usage.input_tokens,
        outputTokens: usage.output_tokens,
        cachedTokens: (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0),
        costUsd: typeof msg.total_cost_usd === 'number' ? msg.total_cost_usd : undefined,
      },
    };
  }
  return out;
}

/** Cộng token từ log phiên cục bộ của Claude Code (chỉ đọc). Trùng message.id chỉ tính một lần. */
export async function aggregateClaudeLogs(
  projectsDir: string,
  now = Date.now()
): Promise<ProviderUsage['tokens']> {
  const windows = [
    { window: '5h', ms: 5 * 3600_000 },
    { window: '24h', ms: 24 * 3600_000 },
    { window: '7d', ms: 7 * 24 * 3600_000 },
  ];
  const buckets = windows.map((w) => ({
    window: w.window,
    ms: w.ms,
    inputTokens: 0,
    outputTokens: 0,
    cachedTokens: 0,
    costUsd: null as number | null,
    byModel: {} as Record<string, { inputTokens: number; outputTokens: number; cachedTokens: number }>,
  }));
  if (!fs.existsSync(projectsDir)) return buckets.map(({ ms: _ms, ...b }) => b);
  const files: string[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 4) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, depth + 1);
      else if (entry.name.endsWith('.jsonl') && now - fs.statSync(full).mtimeMs < 8 * 24 * 3600_000) files.push(full);
    }
  };
  walk(projectsDir, 0);
  const seen = new Set<string>();
  for (const file of files) {
    const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
    for await (const line of rl) {
      if (!line.includes('"usage"')) continue;
      let entry: { type?: string; timestamp?: string; message?: { id?: string; model?: string; usage?: Record<string, number> } };
      try {
        entry = JSON.parse(line);
      } catch {
        continue;
      }
      if (entry.type !== 'assistant' || !entry.message?.usage || !entry.timestamp) continue;
      const id = entry.message.id ?? `${file}:${entry.timestamp}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const age = now - Date.parse(entry.timestamp);
      const u = entry.message.usage;
      const input = u.input_tokens ?? 0;
      const output = u.output_tokens ?? 0;
      const cached = (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
      const model = entry.message.model ?? 'unknown';
      for (const b of buckets) {
        if (age < 0 || age > b.ms) continue;
        b.inputTokens += input;
        b.outputTokens += output;
        b.cachedTokens += cached;
        const m = (b.byModel[model] ??= { inputTokens: 0, outputTokens: 0, cachedTokens: 0 });
        m.inputTokens += input;
        m.outputTokens += output;
        m.cachedTokens += cached;
      }
    }
  }
  return buckets.map(({ ms: _ms, ...b }) => b);
}

/**
 * Đọc dữ liệu rate limit mà statusline của Claude Code chuyển cho script `scripts/doto-statusline.mjs`.
 * Chỉ nhận các trường có thật trong file; tìm cấu trúc `{ used_percentage|utilization, resets_at }`.
 */
export function readStatuslineRateLimits(file = STATUSLINE_FILE): ProviderUsage['windows'] {
  if (!fs.existsSync(file)) return [];
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
  } catch {
    return [];
  }
  const limits = (data.rate_limits ?? data.rateLimits) as Record<string, Record<string, unknown>> | undefined;
  if (!limits || typeof limits !== 'object') return [];
  const windows: ProviderUsage['windows'] = [];
  for (const [name, value] of Object.entries(limits)) {
    if (!value || typeof value !== 'object') continue;
    const pct = value.used_percentage ?? value.utilization ?? value.used_percent ?? value.usedPercent;
    const reset = value.resets_at ?? value.resetsAt;
    if (typeof pct !== 'number') continue;
    windows.push({
      window: name,
      usedPercent: pct <= 1 && name !== 'percent' && value.utilization !== undefined ? pct * 100 : pct,
      resetsAt: typeof reset === 'number' ? new Date(reset * (reset < 1e12 ? 1000 : 1)).toISOString() : typeof reset === 'string' ? reset : null,
      windowMinutes: name.includes('five') || name.includes('5h') ? 300 : name.includes('seven') || name.includes('week') ? 10080 : null,
    });
  }
  return windows;
}

export class ClaudeCodeAdapter implements ProviderAdapter {
  id = 'claude_code' as const;
  name = 'Claude Code';

  async detectInstallation() {
    const executable = resolveExecutable(this.id, NAMES);
    return { installed: Boolean(executable), executable };
  }

  async detectVersion(): Promise<string | null> {
    const { executable } = await this.detectInstallation();
    if (!executable) return null;
    const out = await probe(executable, ['--version']);
    return out?.trim().split('\n')[0] ?? null;
  }

  async authStatus(): Promise<Record<string, unknown> | null> {
    const { executable } = await this.detectInstallation();
    if (!executable) return null;
    const out = await probe(executable, ['auth', 'status', '--json'], 20_000);
    if (!out) return null;
    try {
      return JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  async checkAuthentication() {
    const status = await this.authStatus();
    if (!status) return { state: 'unknown' as const, detail: 'Không đọc được `claude auth status`' };
    return {
      state: status.loggedIn ? ('yes' as const) : ('no' as const),
      detail: status.loggedIn ? `Đăng nhập qua ${String(status.authMethod ?? 'không rõ')}` : 'Chưa đăng nhập: chạy `claude auth login`',
    };
  }

  async discoverModels(): Promise<DiscoveryResult<ModelInfo>> {
    const { installed } = await this.detectInstallation();
    if (!installed) return { state: 'not_installed', source: 'none', items: [] };
    const configured = providerConfig(this.id).models ?? [];
    if (configured.length) {
      return { state: 'supported', source: 'user_config', items: configured.map((id) => ({ id })) };
    }
    return {
      state: 'unsupported',
      source: 'cli',
      items: [],
      detail: 'Claude Code CLI không có lệnh liệt kê model. Khai báo model trong Cài đặt, hoặc để CLI dùng model mặc định.',
    };
  }

  async discoverEfforts(): Promise<DiscoveryResult<string>> {
    const { executable } = await this.detectInstallation();
    if (!executable) return { state: 'not_installed', source: 'none', items: [] };
    const h = await help(executable);
    if (!parseFlags(h).has('--effort')) return { state: 'unsupported', source: 'claude --help', items: [] };
    return { state: 'supported', source: 'claude --help', items: parseChoices(h, '--effort') };
  }

  async getUsage(): Promise<ProviderUsage> {
    const updatedAt = new Date().toISOString();
    const { installed } = await this.detectInstallation();
    if (!installed) {
      return { provider: this.id, state: 'not_installed', source: 'none', accuracy: 'not_available', accountHint: null, plan: null, windows: [], tokens: [], updatedAt };
    }
    const status = await this.authStatus();
    const projectsDir =
      typeof status?.projectsDirectory === 'string' ? status.projectsDirectory : path.join(os.homedir(), '.claude', 'projects');
    const tokens = await aggregateClaudeLogs(projectsDir);
    const windows = readStatuslineRateLimits();
    return {
      provider: this.id,
      state: 'supported',
      source: windows.length ? 'statusline + local session logs' : 'local session logs',
      accuracy: windows.length ? 'official' : 'local_tokens',
      accountHint: status ? `${String(status.authMethod ?? 'unknown')} · ${String(status.apiProvider ?? '')}`.trim() : null,
      plan: typeof status?.subscriptionType === 'string' ? status.subscriptionType : null,
      windows,
      tokens,
      updatedAt,
      detail: windows.length
        ? undefined
        : 'Quota 5 giờ/tuần chỉ hiển thị khi statusline của Claude Code gửi dữ liệu rate limit (xem scripts/doto-statusline.mjs).',
    };
  }

  async getCapabilities(): Promise<CapabilityReport[]> {
    const { executable } = await this.detectInstallation();
    if (!executable) return [{ name: 'execute', state: 'not_installed' }];
    const flags = parseFlags(await help(executable));
    const has = (f: string): CapabilityReport['state'] => (flags.has(f) ? 'supported' : 'unsupported');
    return [
      { name: 'execute', state: has('--print') },
      { name: 'stream', state: flags.has('--output-format') ? 'supported' : 'unsupported' },
      { name: 'resume', state: has('--resume') },
      { name: 'model', state: has('--model') },
      { name: 'effort', state: has('--effort') },
      { name: 'permission_mode', state: has('--permission-mode') },
      { name: 'extra_dirs', state: has('--add-dir') },
      { name: 'list_models', state: 'unsupported', detail: 'CLI không có lệnh liệt kê model' },
      { name: 'usage_quota', state: readStatuslineRateLimits().length ? 'supported' : 'not_verified', detail: 'qua statusline' },
    ];
  }

  async buildArgs(request: ExecuteRequest): Promise<{ executable: string; args: string[] }> {
    const { executable } = await this.detectInstallation();
    if (!executable) throw new Error('Claude Code CLI chưa được cài');
    const h = await help(executable);
    const flags = parseFlags(h);
    const args = ['--print', '--output-format', 'stream-json', '--verbose'];
    if (request.model && flags.has('--model')) args.push('--model', request.model);
    if (request.effort) {
      const efforts = parseChoices(h, '--effort');
      if (!flags.has('--effort') || (efforts.length && !efforts.includes(request.effort))) {
        throw new Error(`Effort "${request.effort}" không được Claude Code bản này hỗ trợ`);
      }
      args.push('--effort', request.effort);
    }
    const mode = request.permissionMode ?? providerConfig(this.id).permissionMode;
    if (mode && flags.has('--permission-mode')) {
      const modes = parseChoices(h, '--permission-mode');
      if (modes.length && !modes.includes(mode)) throw new Error(`Permission mode "${mode}" không hợp lệ`);
      args.push('--permission-mode', mode);
    }
    if (request.resumeSessionId && flags.has('--resume')) args.push('--resume', request.resumeSessionId);
    if (request.systemPrompt && flags.has('--append-system-prompt')) args.push('--append-system-prompt', request.systemPrompt);
    if (request.allowedTools?.length && flags.has('--allowedTools')) args.push('--allowedTools', request.allowedTools.join(','));
    for (const dir of request.extraDirs ?? []) if (flags.has('--add-dir')) args.push('--add-dir', dir);
    return { executable, args };
  }

  async executeTask(request: ExecuteRequest): Promise<ExecuteResult> {
    const { executable, args } = await this.buildArgs(request);
    let sessionId: string | null = request.resumeSessionId ?? null;
    let text = '';
    let final: ParsedLine['result'] | null = null;
    const r = await runProcess({
      command: executable,
      args,
      cwd: request.cwd,
      timeoutMs: request.timeoutMs,
      signal: request.signal,
      stdin: request.prompt,
      onSpawn: request.onPid,
      onStdoutLine: (line) => {
        const parsed = parseClaudeStreamLine(line);
        if (!parsed) {
          request.onEvent?.({ kind: 'raw', text: line });
          return;
        }
        if (parsed.sessionId) sessionId = parsed.sessionId;
        if (parsed.text) {
          text += parsed.text;
          request.onEvent?.({ kind: 'text', text: parsed.text });
        }
        if (parsed.result) {
          final = parsed.result;
          request.onEvent?.({ kind: 'result', text: parsed.result.text, data: { usage: parsed.result.usage } });
        }
      },
      onStderrLine: (line) => request.onEvent?.({ kind: 'error', text: line }),
    });
    const result = final as ParsedLine['result'] | null;
    const ok = !r.cancelled && !r.timedOut && r.exitCode === 0 && Boolean(result) && !result?.isError;
    const errorText = ok ? null : result?.text || r.stderr.trim() || `Claude Code thoát với mã ${r.exitCode}`;
    return {
      ok,
      text: result?.text || text,
      sessionId: result?.sessionId ?? sessionId,
      usage: result?.usage ?? null,
      exitCode: r.exitCode,
      cancelled: r.cancelled,
      timedOut: r.timedOut,
      error: errorText,
      errorKind: errorText ? classifyError(errorText) : null,
    };
  }

  async healthCheck(): Promise<ProviderStatus> {
    const { installed, executable } = await this.detectInstallation();
    const auth = installed ? await this.checkAuthentication() : { state: 'unknown' as const, detail: 'Chưa cài Claude Code CLI' };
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
