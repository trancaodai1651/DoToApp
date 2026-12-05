import { useState } from 'react';
import { eventTypeIn } from '../../api/events';
import { fetchTaskDetail, fetchTasks } from '../../api/runtime';
import { useLang, useTr } from '../../i18n/context';
import { formatDateTime } from '../../lib/format';
import { useResource } from '../../lib/hooks';
import { EmptyState, PageHeader, Panel, ResourceView, StatusBadge } from '../../ui/primitives';
import { ArtifactLink } from '../tasks/TaskBits';

/** File kết quả (output/) của từng task: mỗi task có workspace riêng nên file không ghi đè nhau. */
export function FileManager() {
  const tr = useTr();
  const { lang } = useLang();
  const tasks = useResource(() => fetchTasks({ status: ['COMPLETED', 'FAILED'], limit: 200 }), [], { refreshOn: eventTypeIn(['task.status']) });
  const [open, setOpen] = useState<string | null>(null);
  const detail = useResource(() => (open ? fetchTaskDetail(open) : Promise.resolve(null)), [open], { enabled: Boolean(open) });
  return (
    <div className="page-stack">
      <PageHeader
        title={tr('Quản lý file', 'File Manager')}
        lead={tr('File kết quả trong workspace riêng của từng task. Tải về cần đăng nhập.', 'Output files in each task’s own workspace. Downloads require sign-in.')}
      />
      <div className="split-layout">
        <Panel title="Task">
          <ResourceView resource={tasks}>
            {(list) =>
              list.length ? (
                <ul className="plain-list selectable">
                  {list.map((t) => (
                    <li key={t.id} className={open === t.id ? 'selected' : ''}>
                      <button type="button" onClick={() => setOpen(t.id)}>
                        <span>{t.title}</span>
                        <span className="small muted">
                          {t.agentId} · {formatDateTime(t.updatedAt, lang)} <StatusBadge status={t.status} />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title={tr('Chưa có task kết thúc', 'No finished tasks')} />
              )
            }
          </ResourceView>
        </Panel>
        <Panel title={tr('File', 'Files')}>
          {!open ? (
            <p className="muted small">{tr('Chọn một task.', 'Pick a task.')}</p>
          ) : (
            <ResourceView resource={detail}>
              {(d) =>
                d && d.outputs.length ? (
                  <ul className="plain-list">
                    {d.outputs.map((name) => (
                      <li key={name}>
                        <ArtifactLink taskId={d.task.id} name={name} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted small">{tr('Task này không có file kết quả.', 'This task has no output files.')}</p>
                )
              }
            </ResourceView>
          )}
        </Panel>
      </div>
    </div>
  );
}
