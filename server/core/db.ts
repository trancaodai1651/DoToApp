import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { RUNTIME_DIR } from '../paths';

/**
 * Persistence của runtime đa agent: SQLite tích hợp sẵn trong Node 22 (`node:sqlite`),
 * không cần native module nên không ảnh hưởng bản build macOS Universal/Windows.
 * - WAL để nhiều reader đọc trong khi một writer ghi.
 * - Migrations đánh số; không bao giờ sửa migration đã phát hành, chỉ thêm mới.
 * - Mọi ghi nhiều bước đi qua `transaction()` (BEGIN IMMEDIATE).
 */

export type Db = DatabaseSync;

const MIGRATIONS: { version: number; sql: string }[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE tasks (
        id TEXT PRIMARY KEY,
        parent_id TEXT,
        project_id TEXT NOT NULL,
        agent_id TEXT NOT NULL,
        provider TEXT,
        model TEXT,
        effort TEXT,
        title TEXT NOT NULL,
        objective TEXT NOT NULL,
        body TEXT NOT NULL,
        status TEXT NOT NULL,
        priority INTEGER NOT NULL DEFAULT 0,
        attempts INTEGER NOT NULL DEFAULT 0,
        not_before TEXT,
        recurring_ms INTEGER,
        idempotency_key TEXT UNIQUE,
        idempotent INTEGER NOT NULL DEFAULT 0,
        execution_id TEXT,
        workspace TEXT,
        result TEXT,
        error TEXT,
        checkpoint TEXT,
        dead_letter INTEGER NOT NULL DEFAULT 0,
        routing_reason TEXT,
        version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX idx_tasks_status ON tasks(status, priority DESC, created_at);
      CREATE INDEX idx_tasks_agent ON tasks(agent_id, status);
      CREATE INDEX idx_tasks_project ON tasks(project_id);
      CREATE INDEX idx_tasks_parent ON tasks(parent_id);

      CREATE TABLE task_deps (
        task_id TEXT NOT NULL,
        depends_on TEXT NOT NULL,
        PRIMARY KEY (task_id, depends_on)
      );

      CREATE TABLE executions (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL,
        attempt INTEGER NOT NULL,
        pid INTEGER,
        status TEXT NOT NULL,
        exit_code INTEGER,
        started_at TEXT NOT NULL,
        heartbeat_at TEXT,
        finished_at TEXT,
        log_path TEXT
      );
      CREATE INDEX idx_exec_task ON executions(task_id);

      CREATE TABLE agent_sessions (
        id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        project_id TEXT NOT NULL,
        provider TEXT NOT NULL,
        provider_session_id TEXT,
        created_at TEXT NOT NULL,
        last_used_at TEXT NOT NULL
      );
      CREATE INDEX idx_sessions_agent ON agent_sessions(agent_id, project_id, provider);

      CREATE TABLE agents (
        id TEXT PRIMARY KEY,
        manifest TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        overrides TEXT NOT NULL DEFAULT '{}',
        custom INTEGER NOT NULL DEFAULT 0,
        version INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE locks (
        resource TEXT PRIMARY KEY,
        owner TEXT NOT NULL,
        lease_until INTEGER NOT NULL,
        acquired_at TEXT NOT NULL,
        meta TEXT
      );

      CREATE TABLE events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        at TEXT NOT NULL,
        type TEXT NOT NULL,
        task_id TEXT,
        agent_id TEXT,
        payload TEXT NOT NULL
      );

      CREATE TABLE usage_snapshots (
        id TEXT PRIMARY KEY,
        provider TEXT NOT NULL,
        account_hint TEXT,
        source TEXT NOT NULL,
        window TEXT NOT NULL,
        used_percent REAL,
        reset_at TEXT,
        tokens TEXT,
        accuracy TEXT NOT NULL,
        captured_at TEXT NOT NULL
      );
      CREATE INDEX idx_usage_provider ON usage_snapshots(provider, captured_at);

      CREATE TABLE memory (
        namespace TEXT NOT NULL,
        key TEXT NOT NULL,
        value TEXT NOT NULL,
        version INTEGER NOT NULL,
        author TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (namespace, key)
      );
      CREATE TABLE memory_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        namespace TEXT NOT NULL,
        key TEXT NOT NULL,
        value TEXT NOT NULL,
        version INTEGER NOT NULL,
        author TEXT NOT NULL,
        at TEXT NOT NULL
      );

      CREATE TABLE approvals (
        id TEXT PRIMARY KEY,
        task_id TEXT,
        action TEXT NOT NULL,
        summary TEXT NOT NULL,
        payload TEXT NOT NULL,
        status TEXT NOT NULL,
        requested_at TEXT NOT NULL,
        decided_at TEXT,
        decided_by TEXT
      );

      CREATE TABLE audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        at TEXT NOT NULL,
        actor TEXT NOT NULL,
        action TEXT NOT NULL,
        target TEXT,
        detail TEXT
      );

      CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 2,
    sql: `
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE devices (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        user_agent TEXT,
        paired_at TEXT NOT NULL,
        last_seen_at TEXT,
        revoked_at TEXT
      );
      CREATE TABLE auth_sessions (
        id TEXT PRIMARY KEY,
        token_hash TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL,
        device_id TEXT,
        csrf_token TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        revoked_at TEXT
      );
      CREATE TABLE pairing_codes (
        code_hash TEXT PRIMARY KEY,
        role TEXT NOT NULL,
        created_by TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        used_at TEXT
      );
    `,
  },
];

export function openDatabase(file: string): Db {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  migrate(db);
  return db;
}

export function migrate(db: Db): number {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);');
  const row = db.prepare('SELECT MAX(version) AS v FROM schema_migrations').get() as { v: number | null };
  const current = row.v ?? 0;
  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    transaction(db, () => {
      db.exec(m.sql);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        m.version,
        new Date().toISOString()
      );
    });
  }
  return MIGRATIONS[MIGRATIONS.length - 1].version;
}

let depth = 0;

/** Chạy fn trong một transaction. Lồng nhau thì dùng SAVEPOINT. */
export function transaction<T>(db: Db, fn: () => T): T {
  const savepoint = `sp_${depth}`;
  if (depth === 0) db.exec('BEGIN IMMEDIATE');
  else db.exec(`SAVEPOINT ${savepoint}`);
  depth += 1;
  try {
    const result = fn();
    depth -= 1;
    if (depth === 0) db.exec('COMMIT');
    else db.exec(`RELEASE ${savepoint}`);
    return result;
  } catch (error) {
    depth -= 1;
    if (depth === 0) db.exec('ROLLBACK');
    else db.exec(`ROLLBACK TO ${savepoint}`);
    throw error;
  }
}

let shared: Db | null = null;

export function getDb(): Db {
  if (!shared) {
    shared = openDatabase(process.env.DOTO_DB_PATH ?? path.join(RUNTIME_DIR, 'doto.db'));
  }
  return shared;
}

/** Dùng trong test để thay DB dùng chung bằng DB tạm. */
export function setDbForTesting(db: Db | null): void {
  shared = db;
}

export function json<T>(value: string | null | undefined, fallback: T): T {
  if (value == null) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}
