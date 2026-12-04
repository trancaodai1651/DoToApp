import fs from 'node:fs';
import path from 'node:path';
import { RUNTIME_DIR } from '../paths';

/**
 * Cô lập workspace theo task: workspace/jobs/{project}/{agent}/{task}/{input,output,temp,logs,context,checkpoints}.
 * Việc cô lập được kiểm tra ở runtime bằng realpath (chặn `..`, đường dẫn tuyệt đối và symlink trỏ ra ngoài),
 * không chỉ dựa vào quy ước đặt tên.
 */

export const TASK_SUBDIRS = ['input', 'output', 'temp', 'logs', 'context', 'checkpoints'] as const;
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/;

export class WorkspaceAccessError extends Error {}

export function workspaceRoot(): string {
  return process.env.DOTO_WORKSPACE_DIR ?? path.join(RUNTIME_DIR, 'workspace');
}

export function assertSafeId(kind: string, id: string): string {
  if (!SAFE_ID.test(id) || id.includes('..')) {
    throw new WorkspaceAccessError(`${kind} không hợp lệ: ${JSON.stringify(id)}`);
  }
  return id;
}

export interface TaskWorkspace {
  root: string;
  dirs: Record<(typeof TASK_SUBDIRS)[number], string>;
  resultFile: string;
}

export function taskWorkspacePath(projectId: string, agentId: string, taskId: string, base = workspaceRoot()): string {
  return path.join(
    base,
    'jobs',
    assertSafeId('projectId', projectId),
    assertSafeId('agentId', agentId),
    assertSafeId('taskId', taskId)
  );
}

export function createTaskWorkspace(projectId: string, agentId: string, taskId: string, base = workspaceRoot()): TaskWorkspace {
  const root = taskWorkspacePath(projectId, agentId, taskId, base);
  const dirs = {} as TaskWorkspace['dirs'];
  for (const sub of TASK_SUBDIRS) {
    dirs[sub] = path.join(root, sub);
    fs.mkdirSync(dirs[sub], { recursive: true });
  }
  return { root, dirs, resultFile: path.join(root, 'result.json') };
}

function realpathOrParent(target: string): string {
  // File chưa tồn tại: chuẩn hóa thư mục cha gần nhất đã tồn tại rồi ghép phần còn lại.
  let current = target;
  const rest: string[] = [];
  while (!fs.existsSync(current)) {
    const parent = path.dirname(current);
    if (parent === current) break;
    rest.unshift(path.basename(current));
    current = parent;
  }
  return path.join(fs.realpathSync(current), ...rest);
}

/** Trả đường dẫn tuyệt đối nằm trong `root`; ném lỗi nếu thoát ra ngoài. */
export function resolveInside(root: string, relative: string): string {
  if (path.isAbsolute(relative) || /^[A-Za-z]:/.test(relative) || relative.includes('\0')) {
    throw new WorkspaceAccessError(`Không cho phép đường dẫn tuyệt đối: ${relative}`);
  }
  const rootReal = fs.realpathSync(root);
  const resolved = realpathOrParent(path.resolve(rootReal, relative));
  const rel = path.relative(rootReal, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new WorkspaceAccessError(`Đường dẫn nằm ngoài workspace: ${relative}`);
  }
  return resolved;
}

/**
 * Kiểm tra quyền của agent trên một đường dẫn: chỉ được vào workspace của chính task,
 * hoặc các thư mục được cấp quyền rõ ràng (vd. git worktree của task).
 */
export function assertAgentAccess(allowedRoots: string[], target: string): string {
  const resolved = realpathOrParent(path.resolve(target));
  for (const root of allowedRoots) {
    if (!fs.existsSync(root)) continue;
    const rootReal = fs.realpathSync(root);
    const rel = path.relative(rootReal, resolved);
    if (!rel.startsWith('..') && !path.isAbsolute(rel)) return resolved;
  }
  throw new WorkspaceAccessError(`Agent không có quyền truy cập: ${target}`);
}
