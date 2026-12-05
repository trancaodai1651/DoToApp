import fs from 'node:fs';
import path from 'node:path';
import { runProcess } from '../core/supervisor';

/**
 * Sao lưu repo bằng git (clone/fetch), cùng thuật toán với scripts/backup-project.sh nhưng chạy
 * trong worker, không thực thi script nằm trong repo (tránh chạy mã không tin cậy).
 * - Không xóa/mirror đè; đích bẩn, không phải repo hoặc trùng workspace → snapshot có timestamp.
 * - Kết quả kèm xác minh commit SHA và danh sách file thiếu/bị cấm.
 */

export interface BackupResult {
  source: string;
  target: string;
  mode: 'clone' | 'update' | 'snapshot';
  reason: string | null;
  branch: string;
  sha: string;
  verify: { shaMatch: boolean; trackedFiles: number; missingFiles: string[]; forbiddenPresent: string[]; ok: boolean };
  warnings: string[];
}

const FORBIDDEN = ['node_modules', 'src-tauri/target', '.doto-data', '.env', '.doto-local.json'];

async function git(cwd: string, args: string[], timeoutMs = 600_000): Promise<string> {
  const r = await runProcess({ command: 'git', args, cwd, timeoutMs });
  if (r.exitCode !== 0) throw new Error(`git ${args[0]} thất bại: ${r.stderr.trim()}`);
  return r.stdout.trim();
}

async function isRepo(dir: string): Promise<boolean> {
  const r = await runProcess({ command: 'git', args: ['-C', dir, 'rev-parse', '--is-inside-work-tree'], cwd: dir, timeoutMs: 15_000 });
  return r.exitCode === 0;
}

function stamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Kiểm tra ổ đĩa của đích (vd. `E:`) có tồn tại không trên Windows. */
export function destinationAvailable(dest: string): { ok: boolean; reason: string | null } {
  const drive = dest.match(/^([A-Za-z]):[\\/]/);
  if (drive) {
    if (process.platform !== 'win32') return { ok: false, reason: `Đường dẫn ổ ${drive[1]}: chỉ dùng được trên Windows` };
    if (!fs.existsSync(`${drive[1]}:\\`)) return { ok: false, reason: `Ổ ${drive[1]}: không khả dụng` };
  }
  return { ok: true, reason: null };
}

export async function verifyBackup(source: string, backup: string): Promise<BackupResult['verify']> {
  const sourceSha = await git(source, ['rev-parse', 'HEAD']);
  const backupSha = await git(backup, ['rev-parse', 'HEAD']);
  const files = (await git(backup, ['ls-tree', '-r', '--name-only', 'HEAD'])).split('\n').filter(Boolean);
  const missingFiles = files.filter((f) => !fs.existsSync(path.join(backup, f))).slice(0, 50);
  const forbiddenPresent = FORBIDDEN.filter((f) => fs.existsSync(path.join(backup, f)));
  const shaMatch = sourceSha === backupSha;
  return { shaMatch, trackedFiles: files.length, missingFiles, forbiddenPresent, ok: shaMatch && !missingFiles.length && !forbiddenPresent.length };
}

export async function backupRepository(sourceDir: string, dest: string): Promise<BackupResult> {
  const available = destinationAvailable(dest);
  if (!available.ok) throw new Error(`Backup BLOCKED: ${available.reason}`);
  const source = await git(sourceDir, ['rev-parse', '--show-toplevel']);
  const branch = await git(source, ['rev-parse', '--abbrev-ref', 'HEAD']);
  const sha = await git(source, ['rev-parse', 'HEAD']);
  const warnings: string[] = [];
  if (await git(source, ['status', '--porcelain'])) warnings.push(`Nguồn có thay đổi chưa commit; bản sao chỉ chứa commit ${sha}`);

  const snapshotDir = () => path.join(path.dirname(dest), `${path.basename(dest)}_snapshots`, stamp());
  let target = dest;
  let mode: BackupResult['mode'] = 'clone';
  let reason: string | null = null;
  if (fs.existsSync(dest)) {
    const destReal = fs.realpathSync(dest);
    if (destReal === fs.realpathSync(source)) {
      target = snapshotDir();
      mode = 'snapshot';
      reason = 'đích trùng workspace';
    } else if (await isRepo(dest)) {
      if (await git(dest, ['status', '--porcelain'])) {
        target = snapshotDir();
        mode = 'snapshot';
        reason = 'đích có thay đổi chưa commit';
      } else {
        mode = 'update';
      }
    } else if (fs.readdirSync(dest).length) {
      target = snapshotDir();
      mode = 'snapshot';
      reason = 'đích không phải repo Git';
    }
  }

  if (mode === 'update') {
    await git(target, ['fetch', '--quiet', source, '+refs/heads/*:refs/remotes/doto-source/*', '+refs/tags/*:refs/tags/*']);
    await git(target, ['checkout', '--quiet', '-B', branch, `refs/remotes/doto-source/${branch}`]);
  } else {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    await git(path.dirname(target), ['clone', '--quiet', '--no-hardlinks', source, target]);
    const r = await runProcess({ command: 'git', args: ['checkout', '--quiet', '-B', branch, `origin/${branch}`], cwd: target, timeoutMs: 60_000 });
    if (r.exitCode !== 0) await git(target, ['checkout', '--quiet', sha]);
  }

  return { source, target, mode, reason, branch, sha, verify: await verifyBackup(source, target), warnings };
}
