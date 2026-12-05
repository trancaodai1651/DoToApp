import { useState } from 'react';
import { eventTypeIn } from '../../api/events';
import { decideApproval, fetchApprovals } from '../../api/runtime';
import { useAuth } from '../auth/authContext';
import { useLang, useT, useTr } from '../../i18n/context';
import { formatDateTime } from '../../lib/format';
import { useAction, useResource } from '../../lib/hooks';
import { Badge, EmptyState, ErrorNote, PageHeader, Panel, ResourceView } from '../../ui/primitives';
import { useOpenTask } from '../tasks/taskDrawerContext';

/** Approval Center: hành động nhạy cảm (đăng bài, ads, chi tiền, push, phát hành, in) chờ người duyệt. */
export function ApprovalsScreen() {
  const t = useT();
  const tr = useTr();
  const { lang } = useLang();
  const auth = useAuth();
  const openTask = useOpenTask();
  const [status, setStatus] = useState<'pending' | 'approved' | 'rejected' | ''>('pending');
  const approvals = useResource(() => fetchApprovals(status || undefined), [status], { refreshOn: eventTypeIn(['approval.']) });
  const action = useAction();

  return (
    <div className="page-stack">
      <PageHeader
        title={t('nav.approvals')}
        lead={tr(
          'Đăng bài, nhắn tin, đổi ngân sách ads, chi tiền, push, phát hành và bắt đầu in đều chờ người có quyền duyệt.',
          'Posting, messaging, ad budget changes, spending, pushes, releases and starting prints wait for an authorised person.'
        )}
      />
      {!auth.canWrite && <p className="muted">{t('common.readOnly')}</p>}
      {action.error && <ErrorNote error={action.error} />}
      <Panel
        actions={
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="status">
            <option value="pending">{t('approvals.status.pending')}</option>
            <option value="approved">{t('approvals.status.approved')}</option>
            <option value="rejected">{t('approvals.status.rejected')}</option>
            <option value="">{t('common.all')}</option>
          </select>
        }
      >
        <ResourceView resource={approvals}>
          {(list) =>
            list.length ? (
              <ul className="approval-list">
                {list.map((a) => (
                  <li key={a.id}>
                    <div>
                      <strong>{a.summary}</strong>
                      <div className="small muted">
                        <Badge tone="amber">{a.action}</Badge> · {formatDateTime(a.requestedAt, lang)}
                        {a.decidedBy && ` · ${a.decidedBy}`}
                      </div>
                      {typeof a.payload.objective === 'string' && <p className="small">{a.payload.objective}</p>}
                    </div>
                    <div className="card-actions">
                      {a.taskId && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => openTask(a.taskId!)}>
                          Task
                        </button>
                      )}
                      {a.status === 'pending' && auth.canWrite ? (
                        <>
                          <button type="button" className="btn btn-primary btn-sm" disabled={action.busy !== null} onClick={() => void action.run(a.id, () => decideApproval(a.id, true)).then(approvals.reload)}>
                            {t('approvals.approve')}
                          </button>
                          <button type="button" className="btn btn-secondary btn-sm" disabled={action.busy !== null} onClick={() => void action.run(a.id, () => decideApproval(a.id, false)).then(approvals.reload)}>
                            {t('approvals.reject')}
                          </button>
                        </>
                      ) : (
                        <Badge tone={a.status === 'approved' ? 'profit' : a.status === 'rejected' ? 'danger' : 'amber'}>{t(`approvals.status.${a.status}`)}</Badge>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title={t('approvals.noneForTask')} />
            )
          }
        </ResourceView>
      </Panel>
    </div>
  );
}
