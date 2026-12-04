import fs from 'node:fs';
import path from 'node:path';
import type { ProviderId } from '../../shared/contracts/tasks';
import { getSetting } from '../core/settings';
import { runProcess } from '../core/supervisor';

/**
 * Tìm executable của CLI mà không dùng shell (`which`), ưu tiên đường dẫn tùy chỉnh người dùng nhập.
 * Đọc `--help`/`--version` một lần rồi cache để biết bản đang cài hỗ trợ cờ nào.
 */

export interface ProviderConfig {
  executable?: string;
  /** Danh sách model người dùng khai báo khi CLI không có lệnh liệt kê model. */
  models?: string[];
  enabled?: boolean;
  /** Antigravity/provider tùy chỉnh: argv cho chế độ headless, prompt gửi qua stdin. */
  headlessArgs?: string[];
  permissionMode?: string;
}

export function providerConfig(id: ProviderId): ProviderConfig {
  return getSetting<ProviderConfig>(`providers.${id}`, {});
}

function candidates(name: string): string[] {
  if (process.platform !== 'win32') return [name];
  const exts = (process.env.PATHEXT ?? '.EXE;.CMD;.BAT').split(';').filter(Boolean);
  return [name, ...exts.map((e) => `${name}${e.toLowerCase()}`)];
}

export function findOnPath(names: string[]): string | null {
  const dirs = (process.env.PATH ?? '').split(path.delimiter).filter(Boolean);
  for (const name of names) {
    for (const dir of dirs) {
      for (const file of candidates(name)) {
        const full = path.join(dir, file);
        try {
          const st = fs.statSync(full);
          if (st.isFile()) {
            if (process.platform === 'win32') return full;
            fs.accessSync(full, fs.constants.X_OK);
            return full;
          }
        } catch {
          // thử tiếp
        }
      }
    }
  }
  return null;
}

export function resolveExecutable(id: ProviderId, names: string[]): string | null {
  const custom = providerConfig(id).executable;
  if (custom) return fs.existsSync(custom) ? custom : null;
  return findOnPath(names);
}

const cache = new Map<string, { at: number; text: string | null }>();

/** Chạy một lệnh ngắn (vd. `--help`) và cache 10 phút. */
export async function probe(executable: string, args: string[], timeoutMs = 15_000): Promise<string | null> {
  const key = `${executable}\0${args.join('\0')}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 600_000) return hit.text;
  let text: string | null = null;
  try {
    const r = await runProcess({ command: executable, args, cwd: process.cwd(), timeoutMs, signal: AbortSignal.timeout(timeoutMs) });
    text = r.exitCode === 0 || r.stdout ? `${r.stdout}\n${r.stderr}` : null;
  } catch {
    text = null;
  }
  cache.set(key, { at: Date.now(), text });
  return text;
}

export function clearProbeCache(): void {
  cache.clear();
}

/** Các cờ dài xuất hiện trong output `--help`. */
export function parseFlags(help: string | null): Set<string> {
  return new Set(help ? help.match(/--[a-zA-Z][a-zA-Z0-9-]*/g) ?? [] : []);
}

/** Khối mô tả của một cờ trong `--help` (gồm các dòng xuống hàng tới cờ kế tiếp). */
export function flagBlock(help: string | null, flag: string): string | null {
  if (!help) return null;
  const lines = help.split('\n');
  const escaped = flag.replace(/[-]/g, '\\-');
  const start = lines.findIndex((l) => new RegExp(`^\\s{0,6}(-[a-zA-Z], )?${escaped}(\\b|[ ,=<])`).test(l));
  if (start < 0) return null;
  const block = [lines[start]];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^\s{0,6}-/.test(lines[i]) || lines[i].trim() === '') break;
    block.push(lines[i].trim());
  }
  return block.join(' ');
}

/**
 * Lấy danh sách lựa chọn ghi trong help cho một cờ:
 * `(choices: "a", "b")`, `(low, medium, high)` hoặc `<a|b|c>`.
 */
export function parseChoices(help: string | null, flag: string): string[] {
  const block = flagBlock(help, flag);
  if (!block) return [];
  const choices = block.match(/choices:\s*([^)]+)\)/i);
  if (choices) return [...choices[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const plain = block.match(/\(([a-zA-Z]+(?:,\s*[a-zA-Z]+)+)\)/);
  if (plain) return plain[1].split(',').map((s) => s.trim());
  const pipes = block.match(/<([a-zA-Z]+(?:\|[a-zA-Z]+)+)>/);
  return pipes ? pipes[1].split('|') : [];
}

export function classifyError(text: string): 'auth' | 'rate_limit' | 'invalid_option' | 'other' {
  const t = text.toLowerCase();
  if (/(not (logged|signed) in|unauthori[sz]ed|invalid api key|please (log|sign) ?in|authentication)/.test(t)) return 'auth';
  if (/(rate limit|usage limit|quota|too many requests|429|limit reached)/.test(t)) return 'rate_limit';
  if (/(unknown option|unrecognized|invalid (value|choice|argument)|unexpected argument)/.test(t)) return 'invalid_option';
  return 'other';
}
