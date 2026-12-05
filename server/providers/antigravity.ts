import type { CapabilityReport } from '../../shared/contracts/tasks';
import { runProcess } from '../core/supervisor';
import { classifyError, probe, providerConfig, resolveExecutable } from './executables';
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
 * Adapter Google Antigravity CLI.
 * Giao diện headless/ACP của Antigravity chưa được kiểm chứng trong môi trường phát triển, nên adapter:
 * - Chỉ phát hiện cài đặt, phiên bản và các lệnh con có thật trong `--help`.
 * - Liệt kê model bằng lệnh `models` nếu CLI có lệnh đó.
 * - Chỉ thực thi khi người dùng cấu hình `headlessArgs` (argv chính thức của bản đang cài,
 *   prompt gửi qua stdin). Không dùng token Antigravity làm proxy cho model khác, không sửa runtime.
 * - Usage/quota: CLI chưa có đầu ra máy đọc được → Not Available.
 */

const NAMES = ['agy', 'antigravity'];

function subcommands(help: string | null): Set<string> {
  if (!help) return new Set();
  const section = help.split(/\n(?=Commands:|COMMANDS:|Available Commands:)/i)[1] ?? '';
  return new Set([...section.matchAll(/^\s{2,}([a-z][a-z0-9-]*)/gm)].map((m) => m[1]));
}

export class AntigravityAdapter implements ProviderAdapter {
  id = 'antigravity' as const;
  name = 'Google Antigravity';

  async detectInstallation() {
    const executable = resolveExecutable(this.id, NAMES);
    return { installed: Boolean(executable), executable };
  }

  async detectVersion() {
    const { executable } = await this.detectInstallation();
    if (!executable) return null;
    return (await probe(executable, ['--version']))?.trim().split('\n')[0] ?? null;
  }

  async checkAuthentication() {
    return { state: 'unknown' as const, detail: 'Antigravity CLI chưa có lệnh kiểm tra đăng nhập máy đọc được' };
  }

  async discoverModels(): Promise<DiscoveryResult<ModelInfo>> {
    const { executable } = await this.detectInstallation();
    if (!executable) return { state: 'not_installed', source: 'none', items: [] };
    const cmds = subcommands(await probe(executable, ['--help']));
    if (cmds.has('models')) {
      const out = await probe(executable, ['models']);
      const items = (out ?? '')
        .split('\n')
        .map((l) => l.trim().split(/\s+/)[0])
        .filter((id) => id && /^[A-Za-z0-9][\w.:/-]+$/.test(id) && !/^(model|name|id)$/i.test(id))
        .map((id) => ({ id }));
      if (items.length) return { state: 'supported', source: 'agy models', items };
    }
    const configured = providerConfig(this.id).models ?? [];
    return configured.length
      ? { state: 'supported', source: 'user_config', items: configured.map((id) => ({ id })) }
      : { state: 'unsupported', source: 'agy --help', items: [], detail: 'CLI không có lệnh liệt kê model' };
  }

  async discoverEfforts(): Promise<DiscoveryResult<string>> {
    const { installed } = await this.detectInstallation();
    if (!installed) return { state: 'not_installed', source: 'none', items: [] };
    return { state: 'unsupported', source: 'agy --help', items: [], detail: 'Chưa xác minh được cách chọn effort qua CLI' };
  }

  async getUsage(): Promise<ProviderUsage> {
    const { installed } = await this.detectInstallation();
    return {
      provider: this.id,
      state: installed ? 'unsupported' : 'not_installed',
      source: 'none',
      accuracy: 'not_available',
      accountHint: null,
      plan: null,
      windows: [],
      tokens: [],
      updatedAt: new Date().toISOString(),
      detail: installed ? 'Antigravity chỉ hiển thị /usage, /quota trong phiên tương tác; chưa có đầu ra máy đọc được.' : undefined,
    };
  }

  async getCapabilities(): Promise<CapabilityReport[]> {
    const { executable } = await this.detectInstallation();
    if (!executable) return [{ name: 'execute', state: 'not_installed' }];
    const headless = providerConfig(this.id).headlessArgs;
    return [
      {
        name: 'execute',
        state: headless?.length ? 'not_verified' : 'unsupported',
        detail: headless?.length ? 'theo headlessArgs người dùng cấu hình' : 'Cần cấu hình headlessArgs từ tài liệu chính thức',
      },
      { name: 'list_models', state: subcommands(await probe(executable, ['--help'])).has('models') ? 'not_verified' : 'unsupported' },
      { name: 'resume', state: 'unsupported' },
      { name: 'effort', state: 'unsupported' },
      { name: 'usage_quota', state: 'unsupported' },
    ];
  }

  async executeTask(request: ExecuteRequest): Promise<ExecuteResult> {
    const { executable } = await this.detectInstallation();
    const headless = providerConfig(this.id).headlessArgs;
    if (!executable || !headless?.length) {
      return {
        ok: false,
        text: '',
        sessionId: null,
        usage: null,
        exitCode: null,
        cancelled: false,
        timedOut: false,
        error: executable ? 'Antigravity chưa được cấu hình chế độ headless (Unsupported)' : 'Antigravity CLI chưa được cài',
        errorKind: 'invalid_option',
      };
    }
    const args = headless.flatMap((a) => (a === '{model}' ? (request.model ? [request.model] : []) : [a]));
    const r = await runProcess({
      command: executable,
      args,
      cwd: request.cwd,
      timeoutMs: request.timeoutMs,
      signal: request.signal,
      stdin: request.systemPrompt ? `${request.systemPrompt}\n\n${request.prompt}` : request.prompt,
      onSpawn: request.onPid,
      onStdoutLine: (line) => request.onEvent?.({ kind: 'text', text: line }),
      onStderrLine: (line) => request.onEvent?.({ kind: 'error', text: line }),
    });
    const ok = !r.cancelled && !r.timedOut && r.exitCode === 0;
    const error = ok ? null : r.stderr.trim() || `Antigravity thoát với mã ${r.exitCode}`;
    return {
      ok,
      text: r.stdout.trim(),
      sessionId: null,
      usage: null,
      exitCode: r.exitCode,
      cancelled: r.cancelled,
      timedOut: r.timedOut,
      error,
      errorKind: error ? classifyError(error) : null,
    };
  }

  async healthCheck(): Promise<ProviderStatus> {
    const { installed, executable } = await this.detectInstallation();
    return {
      id: this.id,
      name: this.name,
      installed,
      executable,
      version: installed ? await this.detectVersion() : null,
      authenticated: 'unknown',
      authDetail: installed ? 'Chưa có lệnh kiểm tra đăng nhập máy đọc được' : 'Chưa cài Antigravity CLI',
      capabilities: await this.getCapabilities(),
      checkedAt: new Date().toISOString(),
    };
  }
}
