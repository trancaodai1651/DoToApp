import { EventEmitter } from 'node:events';
import type { TaskEvent } from '../../shared/contracts/tasks';
import { getDb, json, nowIso, type Db } from './db';

/**
 * Event bus của runtime. Mỗi sự kiện được ghi vào bảng `events` với id tăng dần,
 * nên client SSE/WebSocket reconnect có thể gửi `Last-Event-ID` để nhận lại phần bị lỡ.
 */

const MAX_EVENTS = 5000;
const emitter = new EventEmitter();
emitter.setMaxListeners(200);
let writes = 0;

export function publishEvent(
  type: string,
  payload: Record<string, unknown>,
  refs: { taskId?: string | null; agentId?: string | null } = {},
  db: Db = getDb()
): TaskEvent {
  const at = nowIso();
  const info = db
    .prepare('INSERT INTO events (at, type, task_id, agent_id, payload) VALUES (?, ?, ?, ?, ?)')
    .run(at, type, refs.taskId ?? null, refs.agentId ?? null, JSON.stringify(payload));
  const event: TaskEvent = {
    id: Number(info.lastInsertRowid),
    at,
    type,
    taskId: refs.taskId ?? null,
    agentId: refs.agentId ?? null,
    payload,
  };
  writes += 1;
  if (writes % 500 === 0) {
    db.prepare('DELETE FROM events WHERE id <= ?').run(event.id - MAX_EVENTS);
  }
  emitter.emit('event', event);
  return event;
}

export function subscribeEvents(listener: (event: TaskEvent) => void): () => void {
  emitter.on('event', listener);
  return () => emitter.off('event', listener);
}

interface EventRow {
  id: number;
  at: string;
  type: string;
  task_id: string | null;
  agent_id: string | null;
  payload: string;
}

export function listEventsSince(
  afterId: number,
  filter: { taskId?: string; agentId?: string; limit?: number } = {},
  db: Db = getDb()
): TaskEvent[] {
  const clauses = ['id > ?'];
  const params: (string | number)[] = [afterId];
  if (filter.taskId) {
    clauses.push('task_id = ?');
    params.push(filter.taskId);
  }
  if (filter.agentId) {
    clauses.push('agent_id = ?');
    params.push(filter.agentId);
  }
  params.push(Math.min(filter.limit ?? 500, 2000));
  const rows = db
    .prepare(`SELECT * FROM events WHERE ${clauses.join(' AND ')} ORDER BY id ASC LIMIT ?`)
    .all(...params) as unknown as EventRow[];
  return rows.map((r) => ({
    id: r.id,
    at: r.at,
    type: r.type,
    taskId: r.task_id,
    agentId: r.agent_id,
    payload: json(r.payload, {}),
  }));
}

export function audit(
  actor: string,
  action: string,
  target: string | null,
  detail: Record<string, unknown> = {},
  db: Db = getDb()
): void {
  db.prepare('INSERT INTO audit_logs (at, actor, action, target, detail) VALUES (?, ?, ?, ?, ?)').run(
    nowIso(),
    actor,
    action,
    target,
    JSON.stringify(detail)
  );
}

export function latestEventId(db: Db = getDb()): number {
  return (db.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM events').get() as { id: number }).id;
}
