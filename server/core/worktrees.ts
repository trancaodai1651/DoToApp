import fs from 'node:fs';
import path from 'node:path';
import { acquireLock, releaseLock } from './locks';
import { runProcess } from './supervisor';
import { assertSafeId, workspaceRoot } from './workspace';

/**
 * Git worktree isolation cho agent lập trình: mỗi task có branch `agent/<role>/<task>` và
 * worktree riêng, nên nhiều agent sửa cùng repo mà không chung working tree.
 * Thao tác thay đổi metadata của repo (thêm/xóa worktree) giữ khóa `repo:<path>` trong thời gian ngắn.
 */

export interface WorktreeInfo {
  repo: string;
  path: string;
  branch: string;
  baseSha: string;
}

async function git(cwd: string, args: string[], timeoutMs = 60_000): Promise<string> {
  const r = await runProcess({ command: 'git', args, cwd, timeoutMs });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(' ')} thất bại: ${r.stderr.trim() || r.stdout.trim()}`);
  return r.stdout.trim();
}

export async function repoTopLevel(repoPath: string): Promise<string> {
  if (!fs.existsSync(repoPath)) throw new Error(`Không tìm thấy repo: ${repoPath}`);
  return git(repoPath, ['rev-parse', '--show-toplevel']);
}

async function withRepoLock<T>(top: string, owner: string, fn: () => Promise<T>): Promise<T> {
  const resource = `repo:${top}`;
  const deadline = Date.now() + 30_000;
  while (!acquireLock(resource, owner, 30_000)) {
    if (Date.now() > deadline) throw new Error(`Repo đang bị khóa: ${top}`);
    await new Promise((r) => setTimeout(r, 100));
  }
  try {
    return await fn();
  } finally {
    releaseLock(resource, owner);
  }
}

export async function createWorktree(repoPath: string, role: string, taskId: string, base = workspaceRoot()): Promise<WorktreeInfo> {
  assertSafeId('role', role);
  assertSafeId('taskId', taskId);
  const top = await repoTopLevel(repoPath);
  const target = path.join(base, 'worktrees', taskId);
  const branch = `agent/${role}/${taskId}`;
  return withRepoLock(top, `worktree:${taskId}`, async () => {
    const baseSha = await git(top, ['rev-parse', 'HEAD']);
    if (fs.existsSync(target)) {
      return { repo: top, path: target, branch, baseSha };
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    await git(top, ['worktree', 'add', '-b', branch, target, baseSha]);
    return { repo: top, path: target, branch, baseSha };
  });
}

export async function removeWorktree(info: WorktreeInfo, deleteBranch = false): Promise<void> {
  await withRepoLock(info.repo, `worktree-rm:${info.branch}`, async () => {
    if (fs.existsSync(info.path)) await git(info.repo, ['worktree', 'remove', '--force', info.path]);
    if (deleteBranch) await git(info.repo, ['branch', '-D', info.branch]);
  });
}

export async function changedFiles(info: WorktreeInfo): Promise<string[]> {
  const committed = await git(info.path, ['diff', '--name-only', `${info.baseSha}...HEAD`]);
  const working = await git(info.path, ['status', '--porcelain']);
  const files = new Set(committed.split('\n').filter(Boolean));
  for (const line of working.split('\n').filter(Boolean)) files.add(line.slice(3));
  return [...files].sort();
}

/**
 * Kiểm tra xung đột trước khi tích hợp, không đụng vào working tree (git merge-tree --write-tree, Git ≥ 2.38).
 */
export async function checkMergeConflicts(repo: string, target: string, branch: string): Promise<{ clean: boolean; conflicts: string[] }> {
  const r = await runProcess({ command: 'git', args: ['merge-tree', '--write-tree', '--name-only', target, branch], cwd: repo, timeoutMs: 60_000 });
  if (r.exitCode === 0) return { clean: true, conflicts: [] };
  if (r.exitCode === 1) {
    const lines = r.stdout.split('\n').slice(1).map((l) => l.trim()).filter((l) => l && !l.startsWith('Auto-merging') && !l.startsWith('CONFLICT'));
    return { clean: false, conflicts: [...new Set(lines)] };
  }
  throw new Error(`git merge-tree thất bại: ${r.stderr.trim()}`);
}
