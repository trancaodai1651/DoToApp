import { execFile, spawn, type ChildProcess } from 'node:child_process';
import readline from 'node:readline';

/**
 * Process Supervisor: chạy tiến trình con cho từng task, cô lập theo cây tiến trình.
 * - Luôn dùng mảng argv, không bao giờ qua shell (chống command injection).
 * - POSIX: tiến trình con là trưởng một process group riêng (`detached`), hủy task = kill(-pgid),
 *   nên chỉ cây tiến trình của task đó bị dừng, không đụng tới CLI khác đang chạy cùng tên.
 * - Windows: `taskkill /PID <pid> /T /F` dừng đúng cây tiến trình của PID đó.
 * - Timeout, AbortSignal và heartbeat; output đọc theo dòng, không chặn event loop.
 */

export interface RunProcessOptions {
  command: string;
  args: string[];
  cwd: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs: number;
  signal?: AbortSignal;
  stdin?: string;
  onStdoutLine?: (line: string) => void;
  onStderrLine?: (line: string) => void;
  onSpawn?: (pid: number) => void;
  /** Gọi định kỳ trong lúc tiến trình còn sống. */
  onHeartbeat?: () => void;
  heartbeatMs?: number;
  /** Giới hạn số byte output giữ lại trong bộ nhớ. */
  maxBufferedBytes?: number;
}

export interface RunProcessResult {
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  cancelled: boolean;
  stdout: string;
  stderr: string;
  pid: number | null;
  durationMs: number;
}

const running = new Map<number, ChildProcess>();

export function runningPids(): number[] {
  return [...running.keys()];
}

export function killProcessTree(pid: number): Promise<void> {
  return new Promise((resolve) => {
    if (process.platform === 'win32') {
      execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, () => resolve());
      return;
    }
    try {
      process.kill(-pid, 'SIGTERM');
    } catch {
      try {
        process.kill(pid, 'SIGTERM');
      } catch {
        // đã thoát
      }
    }
    // Cho 3 giây để thoát êm rồi SIGKILL cả nhóm.
    setTimeout(() => {
      try {
        process.kill(-pid, 'SIGKILL');
      } catch {
        // đã thoát
      }
      resolve();
    }, 3000).unref();
  });
}

export function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function runProcess(opts: RunProcessOptions): Promise<RunProcessResult> {
  const started = Date.now();
  const maxBuffered = opts.maxBufferedBytes ?? 2_000_000;
  return new Promise((resolve, reject) => {
    if (opts.signal?.aborted) {
      resolve({ exitCode: null, signal: null, timedOut: false, cancelled: true, stdout: '', stderr: '', pid: null, durationMs: 0 });
      return;
    }
    let child: ChildProcess;
    try {
      child = spawn(opts.command, opts.args, {
        cwd: opts.cwd,
        env: opts.env ?? process.env,
        shell: false,
        detached: process.platform !== 'win32',
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (error) {
      reject(error);
      return;
    }

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let cancelled = false;
    let settled = false;
    const pid = child.pid ?? null;
    if (pid) {
      running.set(pid, child);
      opts.onSpawn?.(pid);
    }

    const append = (current: string, line: string) =>
      current.length > maxBuffered ? current : `${current}${line}\n`;

    if (child.stdout) {
      readline.createInterface({ input: child.stdout }).on('line', (line) => {
        stdout = append(stdout, line);
        opts.onStdoutLine?.(line);
      });
    }
    if (child.stderr) {
      readline.createInterface({ input: child.stderr }).on('line', (line) => {
        stderr = append(stderr, line);
        opts.onStderrLine?.(line);
      });
    }
    if (child.stdin) {
      child.stdin.on('error', () => undefined);
      if (opts.stdin !== undefined) child.stdin.end(opts.stdin);
      else child.stdin.end();
    }

    const stop = () => {
      if (pid) void killProcessTree(pid);
      else child.kill('SIGKILL');
    };
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, opts.timeoutMs);
    const heartbeat = opts.onHeartbeat
      ? setInterval(() => opts.onHeartbeat?.(), opts.heartbeatMs ?? 5000)
      : null;
    const onAbort = () => {
      cancelled = true;
      stop();
    };
    opts.signal?.addEventListener('abort', onAbort, { once: true });

    const finish = (exitCode: number | null, signal: NodeJS.Signals | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (heartbeat) clearInterval(heartbeat);
      opts.signal?.removeEventListener('abort', onAbort);
      if (pid) running.delete(pid);
      // Dọn tiến trình cháu còn sót trong cùng process group.
      if (pid && process.platform !== 'win32') {
        try {
          process.kill(-pid, 'SIGKILL');
        } catch {
          // không còn gì
        }
      }
      resolve({ exitCode, signal, timedOut, cancelled, stdout, stderr, pid, durationMs: Date.now() - started });
    };

    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (heartbeat) clearInterval(heartbeat);
      if (pid) running.delete(pid);
      reject(error);
    });
    child.on('close', (code, signal) => finish(code, signal));
  });
}

export interface ProcessStats {
  pid: number;
  rssMb: number | null;
  cpuPercent: number | null;
  source: 'ps' | 'not_available';
}

/** Đo RAM/CPU của một PID qua `ps` (macOS/Linux). Windows: trả not_available thay vì số giả. */
export function processStats(pid: number): Promise<ProcessStats> {
  return new Promise((resolve) => {
    if (process.platform === 'win32') {
      resolve({ pid, rssMb: null, cpuPercent: null, source: 'not_available' });
      return;
    }
    execFile('ps', ['-o', 'rss=,pcpu=', '-p', String(pid)], (error, out) => {
      if (error) {
        resolve({ pid, rssMb: null, cpuPercent: null, source: 'not_available' });
        return;
      }
      const [rss, cpu] = out.trim().split(/\s+/).map(Number);
      resolve({
        pid,
        rssMb: Number.isFinite(rss) ? Math.round((rss / 1024) * 10) / 10 : null,
        cpuPercent: Number.isFinite(cpu) ? cpu : null,
        source: 'ps',
      });
    });
  });
}
