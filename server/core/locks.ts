import { getDb, nowIso, transaction, type Db } from './db';

/**
 * Resource Lock Manager: khóa có thời hạn (lease) lưu trong SQLite.
 * - Một tài nguyên (vd. `printer:creator5-01`, `repo:/path`, `browser:facebook`) chỉ có một chủ.
 * - Chủ phải gia hạn (heartbeat) trước khi lease hết hạn; nếu tiến trình chết, lease tự hết hạn
 *   và người khác có thể lấy lại, nên không kẹt khóa sau crash.
 * - Lấy khóa cùng chủ là idempotent (gia hạn).
 */

export interface LockInfo {
  resource: string;
  owner: string;
  leaseUntil: number;
  acquiredAt: string;
}

export function acquireLock(
  resource: string,
  owner: string,
  ttlMs: number,
  meta: Record<string, unknown> = {},
  db: Db = getDb(),
  now: number = Date.now()
): boolean {
  return transaction(db, () => {
    const row = db.prepare('SELECT owner, lease_until FROM locks WHERE resource = ?').get(resource) as
      | { owner: string; lease_until: number }
      | undefined;
    if (row && row.owner !== owner && row.lease_until > now) return false;
    db.prepare(
      `INSERT INTO locks (resource, owner, lease_until, acquired_at, meta) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(resource) DO UPDATE SET owner = excluded.owner, lease_until = excluded.lease_until,
         acquired_at = CASE WHEN locks.owner = excluded.owner THEN locks.acquired_at ELSE excluded.acquired_at END,
         meta = excluded.meta`
    ).run(resource, owner, now + ttlMs, nowIso(), JSON.stringify(meta));
    return true;
  });
}

/** Lấy tất cả hoặc không lấy gì (tránh deadlock do giữ một phần). Sắp xếp để thứ tự lấy ổn định. */
export function acquireAll(
  resources: string[],
  owner: string,
  ttlMs: number,
  db: Db = getDb(),
  now: number = Date.now()
): boolean {
  const sorted = [...new Set(resources)].sort();
  return transaction(db, () => {
    const acquired: string[] = [];
    for (const r of sorted) {
      if (!acquireLock(r, owner, ttlMs, {}, db, now)) {
        for (const a of acquired) releaseLock(a, owner, db);
        return false;
      }
      acquired.push(r);
    }
    return true;
  });
}

export function renewLocks(owner: string, ttlMs: number, db: Db = getDb(), now: number = Date.now()): number {
  const info = db.prepare('UPDATE locks SET lease_until = ? WHERE owner = ? AND lease_until > ?').run(now + ttlMs, owner, now);
  return Number(info.changes);
}

export function releaseLock(resource: string, owner: string, db: Db = getDb()): boolean {
  const info = db.prepare('DELETE FROM locks WHERE resource = ? AND owner = ?').run(resource, owner);
  return Number(info.changes) > 0;
}

export function releaseAllForOwner(owner: string, db: Db = getDb()): number {
  return Number(db.prepare('DELETE FROM locks WHERE owner = ?').run(owner).changes);
}

export function getLock(resource: string, db: Db = getDb(), now: number = Date.now()): LockInfo | null {
  const row = db.prepare('SELECT * FROM locks WHERE resource = ? AND lease_until > ?').get(resource, now) as
    | { resource: string; owner: string; lease_until: number; acquired_at: string }
    | undefined;
  return row ? { resource: row.resource, owner: row.owner, leaseUntil: row.lease_until, acquiredAt: row.acquired_at } : null;
}

export function listLocks(db: Db = getDb(), now: number = Date.now()): LockInfo[] {
  const rows = db.prepare('SELECT * FROM locks WHERE lease_until > ? ORDER BY resource').all(now) as unknown as {
    resource: string;
    owner: string;
    lease_until: number;
    acquired_at: string;
  }[];
  return rows.map((r) => ({ resource: r.resource, owner: r.owner, leaseUntil: r.lease_until, acquiredAt: r.acquired_at }));
}
