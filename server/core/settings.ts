import { getDb, json, nowIso, type Db } from './db';

/** Cài đặt key/value của runtime (không chứa secret; secret nằm trong OS keychain). */

export function getSetting<T>(key: string, fallback: T, db: Db = getDb()): T {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? json<T>(row.value, fallback) : fallback;
}

export function setSetting(key: string, value: unknown, db: Db = getDb()): void {
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, JSON.stringify(value), nowIso());
}

export function allSettings(db: Db = getDb()): Record<string, unknown> {
  const rows = db.prepare('SELECT key, value FROM settings ORDER BY key').all() as { key: string; value: string }[];
  return Object.fromEntries(rows.map((r) => [r.key, json(r.value, null)]));
}
