import type { ApprovalAction } from '../../shared/contracts/tasks';
import { getDb, json, nowIso, transaction, type Db } from './db';
import { audit, publishEvent } from './events';
import { newId } from './taskStore';

/**
 * Approval Center: hành động nhạy cảm (push, phát hành, đăng bài, nhắn tin, đổi ngân sách ads,
 * chi tiền, bắt đầu in, điều khiển máy in...) phải được người có quyền duyệt trước khi chạy.
 */

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface ApprovalRecord {
  id: string;
  taskId: string | null;
  action: ApprovalAction;
  summary: string;
  payload: Record<string, unknown>;
  status: ApprovalStatus;
  requestedAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
}

interface Row {
  id: string;
  task_id: string | null;
  action: ApprovalAction;
  summary: string;
  payload: string;
  status: ApprovalStatus;
  requested_at: string;
  decided_at: string | null;
  decided_by: string | null;
}

const toRecord = (r: Row): ApprovalRecord => ({
  id: r.id,
  taskId: r.task_id,
  action: r.action,
  summary: r.summary,
  payload: json(r.payload, {}),
  status: r.status,
  requestedAt: r.requested_at,
  decidedAt: r.decided_at,
  decidedBy: r.decided_by,
});

export function requestApproval(
  taskId: string | null,
  action: ApprovalAction,
  summary: string,
  payload: Record<string, unknown> = {},
  db: Db = getDb()
): ApprovalRecord {
  return transaction(db, () => {
    if (taskId) {
      const existing = db
        .prepare("SELECT * FROM approvals WHERE task_id = ? AND action = ? AND status IN ('pending','approved')")
        .get(taskId, action) as Row | undefined;
      if (existing) return toRecord(existing);
    }
    const id = newId('apr');
    db.prepare(
      'INSERT INTO approvals (id, task_id, action, summary, payload, status, requested_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(id, taskId, action, summary, JSON.stringify(payload), 'pending', nowIso());
    publishEvent('approval.requested', { approvalId: id, action, summary }, { taskId }, db);
    return toRecord(db.prepare('SELECT * FROM approvals WHERE id = ?').get(id) as unknown as Row);
  });
}

export function decideApproval(id: string, approve: boolean, actor: string, db: Db = getDb()): ApprovalRecord {
  return transaction(db, () => {
    const row = db.prepare('SELECT * FROM approvals WHERE id = ?').get(id) as Row | undefined;
    if (!row) throw new Error(`Không tìm thấy yêu cầu duyệt ${id}`);
    if (row.status !== 'pending') throw new Error(`Yêu cầu ${id} đã được xử lý (${row.status})`);
    const status: ApprovalStatus = approve ? 'approved' : 'rejected';
    db.prepare('UPDATE approvals SET status = ?, decided_at = ?, decided_by = ? WHERE id = ?').run(status, nowIso(), actor, id);
    audit(actor, `approval.${status}`, id, { action: row.action, taskId: row.task_id }, db);
    publishEvent('approval.decided', { approvalId: id, status, action: row.action }, { taskId: row.task_id }, db);
    return toRecord(db.prepare('SELECT * FROM approvals WHERE id = ?').get(id) as unknown as Row);
  });
}

export function approvalsForTask(taskId: string, db: Db = getDb()): ApprovalRecord[] {
  return (db.prepare('SELECT * FROM approvals WHERE task_id = ? ORDER BY requested_at').all(taskId) as unknown as Row[]).map(toRecord);
}

export function listApprovals(status?: ApprovalStatus, db: Db = getDb()): ApprovalRecord[] {
  const rows = status
    ? db.prepare('SELECT * FROM approvals WHERE status = ? ORDER BY requested_at DESC LIMIT 500').all(status)
    : db.prepare('SELECT * FROM approvals ORDER BY requested_at DESC LIMIT 500').all();
  return (rows as unknown as Row[]).map(toRecord);
}

/** Trả danh sách hành động còn thiếu phê duyệt và trạng thái tổng thể. */
export function approvalState(
  taskId: string,
  required: ApprovalAction[],
  db: Db = getDb()
): { missing: ApprovalAction[]; rejected: ApprovalAction[] } {
  const list = approvalsForTask(taskId, db);
  const missing: ApprovalAction[] = [];
  const rejected: ApprovalAction[] = [];
  for (const action of required) {
    const latest = list.filter((a) => a.action === action).pop();
    if (latest?.status === 'approved') continue;
    if (latest?.status === 'rejected') rejected.push(action);
    else missing.push(action);
  }
  return { missing, rejected };
}
