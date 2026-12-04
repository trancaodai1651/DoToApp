import fs from 'node:fs';
import path from 'node:path';
import { getDb, nowIso, transaction, type Db } from '../core/db';
import { publishEvent } from '../core/events';
import { acquireLock, releaseLock } from '../core/locks';
import { assertSafeId } from '../core/workspace';
import { MEMORY_DIR } from '../paths';

/**
 * Memory service dùng chung cho mọi agent.
 * Namespace: `shared`, `project:<id>`, `agent:<id>`, `session:<id>`, `task:<id>`.
 * - Đọc đồng thời thoải mái; ghi có version (phát hiện xung đột) và lịch sử.
 * - Tự che các chuỗi trông như secret trước khi lưu.
 * - Handoff riêng từng agent ghi vào .agent-memory/agents/<agent>.md, tuần tự hóa bằng khóa.
 */

export class MemoryConflictError extends Error {}

const NAMESPACE = /^(shared|(project|agent|session|task):[A-Za-z0-9][A-Za-z0-9_.-]{0,79})$/;
const KEY = /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,119}$/;

const SECRET_PATTERNS: RegExp[] = [
  /\b(sk|pk|rk)-[A-Za-z0-9_-]{16,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bxox[abpr]-[A-Za-z0-9-]{10,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /((?:password|passwd|secret|token|api[_-]?key)\s*[:=]\s*)["']?[^\s"']{6,}/gi,
];

export function redact(text: string): string {
  let out = text;
  for (const p of SECRET_PATTERNS) out = out.replace(p, (m, prefix?: string) => (typeof prefix === 'string' && m.startsWith(prefix) ? `${prefix}[REDACTED]` : '[REDACTED]'));
  return out;
}

export interface MemoryEntry {
  namespace: string;
  key: string;
  value: string;
  version: number;
  author: string;
  updatedAt: string;
}

function check(namespace: string, key: string): void {
  if (!NAMESPACE.test(namespace)) throw new Error(`Namespace không hợp lệ: ${namespace}`);
  if (!KEY.test(key)) throw new Error(`Key không hợp lệ: ${key}`);
}

interface Row {
  namespace: string;
  key: string;
  value: string;
  version: number;
  author: string;
  updated_at: string;
}

const toEntry = (r: Row): MemoryEntry => ({ namespace: r.namespace, key: r.key, value: r.value, version: r.version, author: r.author, updatedAt: r.updated_at });

export function putMemory(namespace: string, key: string, value: string, author: string, expectedVersion?: number, db: Db = getDb()): MemoryEntry {
  check(namespace, key);
  const clean = redact(value).slice(0, 200_000);
  return transaction(db, () => {
    const row = db.prepare('SELECT * FROM memory WHERE namespace = ? AND key = ?').get(namespace, key) as Row | undefined;
    if (expectedVersion !== undefined && (row?.version ?? 0) !== expectedVersion) {
      throw new MemoryConflictError(`Bộ nhớ ${namespace}/${key} đã đổi (version ${row?.version ?? 0} ≠ ${expectedVersion})`);
    }
    const version = (row?.version ?? 0) + 1;
    const at = nowIso();
    db.prepare(
      `INSERT INTO memory (namespace, key, value, version, author, updated_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(namespace, key) DO UPDATE SET value = excluded.value, version = excluded.version, author = excluded.author, updated_at = excluded.updated_at`
    ).run(namespace, key, clean, version, author, at);
    db.prepare('INSERT INTO memory_history (namespace, key, value, version, author, at) VALUES (?, ?, ?, ?, ?, ?)').run(namespace, key, clean, version, author, at);
    publishEvent('memory.updated', { namespace, key, version, author }, {}, db);
    return { namespace, key, value: clean, version, author, updatedAt: at };
  });
}

export function getMemory(namespace: string, key: string, db: Db = getDb()): MemoryEntry | null {
  check(namespace, key);
  const row = db.prepare('SELECT * FROM memory WHERE namespace = ? AND key = ?').get(namespace, key) as Row | undefined;
  return row ? toEntry(row) : null;
}

/** Danh sách namespace mà một agent được đọc: shared, project của task, của chính agent. */
export function readableNamespaces(agentId: string, projectId: string): string[] {
  return ['shared', `project:${projectId}`, `agent:${agentId}`];
}

export function listMemory(namespace: string, db: Db = getDb()): MemoryEntry[] {
  if (!NAMESPACE.test(namespace)) throw new Error('Namespace không hợp lệ');
  return (db.prepare('SELECT * FROM memory WHERE namespace = ? ORDER BY updated_at DESC LIMIT 500').all(namespace) as unknown as Row[]).map(toEntry);
}

export function searchMemory(query: string, namespaces: string[], db: Db = getDb()): MemoryEntry[] {
  const allowed = namespaces.filter((n) => NAMESPACE.test(n));
  if (!allowed.length || !query.trim()) return [];
  const like = `%${query.trim().replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const rows = db
    .prepare(
      `SELECT * FROM memory WHERE namespace IN (${allowed.map(() => '?').join(',')})
       AND (key LIKE ? ESCAPE '\\' OR value LIKE ? ESCAPE '\\') ORDER BY updated_at DESC LIMIT 100`
    )
    .all(...allowed, like, like) as unknown as Row[];
  return rows.map(toEntry);
}

export function memoryHistory(namespace: string, key: string, db: Db = getDb()): { version: number; author: string; at: string; value: string }[] {
  check(namespace, key);
  return db
    .prepare('SELECT version, author, at, value FROM memory_history WHERE namespace = ? AND key = ? ORDER BY version DESC LIMIT 50')
    .all(namespace, key) as { version: number; author: string; at: string; value: string }[];
}

export function exportMemory(namespaces: string[], db: Db = getDb()): MemoryEntry[] {
  return namespaces.flatMap((n) => listMemory(n, db));
}

export function importMemory(entries: unknown, author: string, db: Db = getDb()): number {
  if (!Array.isArray(entries)) throw new Error('Dữ liệu import phải là mảng');
  let n = 0;
  transaction(db, () => {
    for (const e of entries as Partial<MemoryEntry>[]) {
      if (typeof e.namespace !== 'string' || typeof e.key !== 'string' || typeof e.value !== 'string') continue;
      putMemory(e.namespace, e.key, e.value, author, undefined, db);
      n += 1;
    }
  });
  return n;
}

/** Ghi handoff riêng của agent; nhiều agent ghi cùng lúc được tuần tự hóa bằng khóa. */
export async function appendAgentHandoff(
  agentId: string,
  entry: string,
  baseDir = process.env.DOTO_AGENT_HANDOFF_DIR ?? path.join(MEMORY_DIR, 'agents')
): Promise<string> {
  assertSafeId('agentId', agentId);
  const owner = `handoff:${process.pid}:${Math.random().toString(36).slice(2)}`;
  const resource = `memory:handoff:${agentId}`;
  const deadline = Date.now() + 10_000;
  while (!acquireLock(resource, owner, 10_000)) {
    if (Date.now() > deadline) throw new Error('Không lấy được khóa ghi handoff');
    await new Promise((r) => setTimeout(r, 25));
  }
  try {
    fs.mkdirSync(baseDir, { recursive: true });
    const file = path.join(baseDir, `${agentId}.md`);
    const header = fs.existsSync(file) ? '' : `# Handoff — ${agentId}\n\nNhật ký bàn giao riêng của agent này (mới nhất ở cuối).\n`;
    fs.appendFileSync(file, `${header}\n## ${nowIso()}\n${redact(entry).trim()}\n`);
    return file;
  } finally {
    releaseLock(resource, owner);
  }
}
