import { useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import { useLiveEvents } from '../../api/events';
import { decideApproval, fetchTaskDetail } from '../../api/runtime';
import type { TaskEvent } from '../../api/types';
import { useLang, useT } from '../../i18n/context';
import { formatDateTime } from '../../lib/format';
import { useAction, useLiveTick, useResource } from '../../lib/hooks';
import { Badge, Drawer, ErrorNote, KV, ResourceView, StatusBadge } from '../../ui/primitives';
import { useAuth } from '../auth/authContext';
import { ArtifactLink, TaskActionsBar } from './TaskBits';
import { currentStep } from './taskUtils';

function eventLine(e: TaskEvent): string {
  const p = e.payload ?? {};
  switch (e.type) {
    case 'task.log':
      return String(p.line ?? '');
    case 'task.step':
      return `▸ ${String(p.step ?? '')}`;
    case 'task.status':
      return `${String(p.from ?? '?')} → ${String(p.to ?? '?')}${p.error ? ` · ${String(p.error)}` : ''}`;
    default:
      return `${e.type} ${JSON.stringify(p)}`;
  }
}

export function TaskDetailDrawer({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  const t = useT();
  const { lang } = useLang();
  const auth = useAuth();
  const approvalAction = useAction();
  const detail = useResource(() => fetchTaskDetail(taskId), [taskId], {
    refreshOn: (e) => e.taskId === taskId && (e.type === 'task.status' || e.type.startsWith('approval.')),
  });
  const [liveLines, setLiveLines] = useState<{ taskId: string; events: TaskEvent[] }>({ taskId, events: [] });
  useLiveTick((e) => e.taskId === taskId && e.type === 'task.step');
  useLiveEvents(
    (e) => e.taskId === taskId && (e.type === 'task.log' || e.type === 'task.step'),
    (batch) => setLiveLines((prev) => ({ taskId, events: [...(prev.taskId === taskId ? prev.events : []), ...batch].slice(-500) })),
    150
  );

  const logEvents = useMemo(() => {
    const base = detail.data?.events ?? [];
    const seen = new Set(base.map((e) => e.id));
    const extra = liveLines.taskId === taskId ? liveLines.events.filter((e) => !seen.has(e.id)) : [];
    return [...base, ...extra].filter((e) => e.type.startsWith('task.'));
  }, [detail.data, liveLines, taskId]);

  const title = detail.data?.task.title ?? taskId;

  return (
    <Drawer open title={title} onClose={onClose}>
      <ResourceView resource={detail}>
        {({ task, executions, approvals, outputs }) => {
          const step = currentStep(task);
          return (
            <div className="drawer-stack" id="task-detail">
              <div className="inline-row">
                <StatusBadge status={task.status} />
                <Badge>{task.agentId}</Badge>
                {task.provider && <Badge tone="info">{task.provider}</Badge>}
                {task.model && <Badge>{task.model}</Badge>}
                {task.effort && <Badge>effort: {task.effort}</Badge>}
              </div>
              {step && (
                <div className="state-note note-muted">
                  {t('tasks.currentStep')}: <strong>{step}</strong>
                </div>
              )}
              <TaskActionsBar task={task} onChanged={detail.reload} />

              <KV
                items={[
                  ['ID', <span className="mono" key="id">{task.id}</span>],
                  [t('common.project'), task.projectId],
                  [t('tasks.attempts'), `${task.attempts} / ${task.retryPolicy?.maxAttempts ?? '—'}`],
                  [t('common.created'), formatDateTime(task.createdAt, lang)],
                  [t('common.updated'), formatDateTime(task.updatedAt, lang)],
                  [t('tasks.parent'), task.parentId ? <span className="mono" key="p">{task.parentId}</span> : '—'],
                  [t('tasks.dependencies'), task.dependencies.length ? task.dependencies.join(', ') : '—'],
                  [t('tasks.workspace'), task.workspace ? <span className="mono break" key="w">{task.workspace}</span> : '—'],
                ]}
              />

              <section>
                <h3 className="section-h">{t('tasks.objective')}</h3>
                <p className="prewrap">{task.objective || '—'}</p>
              </section>
              {task.routingReason && (
                <section>
                  <h3 className="section-h">{t('tasks.routingReason')}</h3>
                  <p className="prewrap muted">{task.routingReason}</p>
                </section>
              )}
              {Object.keys(task.input ?? {}).length > 0 && (
                <details>
                  <summary>{t('tasks.input')}</summary>
                  <pre>{JSON.stringify(task.input, null, 2)}</pre>
                </details>
              )}
              {task.result && (
                <section>
                  <h3 className="section-h">{t('tasks.result')}</h3>
                  <p className="prewrap">{task.result.summary || '—'}</p>
                  {task.result.usage && (
                    <p className="field-hint">
                      {t('usage.input')}: {task.result.usage.inputTokens ?? '—'} · {t('usage.output')}: {task.result.usage.outputTokens ?? '—'}
                      {task.result.usage.costUsd !== undefined ? ` · $${task.result.usage.costUsd}` : ''}
                    </p>
                  )}
                </section>
              )}
              {task.error && (
                <div className="state-note note-danger">
                  <strong>{t('tasks.error')}:</strong> <span className="prewrap">{task.error}</span>
                </div>
              )}

              <section>
                <h3 className="section-h">
                  {t('tasks.outputs')} ({outputs.length})
                </h3>
                {outputs.length ? (
                  <ul className="artifact-list">
                    {outputs.map((name) => (
                      <li key={name}>
                        <ArtifactLink taskId={task.id} name={name} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="field-hint">{t('tasks.noOutputs')}</p>
                )}
              </section>

              <section>
                <h3 className="section-h">
                  {t('nav.approvals')} ({approvals.length})
                </h3>
                {approvals.length === 0 && <p className="field-hint">{t('approvals.noneForTask')}</p>}
                {approvals.map((a) => (
                  <div className="list-row" key={a.id}>
                    <div style={{ minWidth: 0 }}>
                      <div className="inline-row">
                        <Badge tone={a.status === 'pending' ? 'amber' : a.status === 'approved' ? 'profit' : 'danger'}>{t(`approvals.status.${a.status}`)}</Badge>
                        <span className="mono">{a.action}</span>
                      </div>
                      <div className="muted">{a.summary}</div>
                    </div>
                    {a.status === 'pending' && auth.canWrite && (
                      <div className="inline-row">
                        <button type="button" className="btn btn-sm btn-profit" disabled={approvalAction.busy !== null} onClick={() => void approvalAction.run('a', () => decideApproval(a.id, true)).then(detail.reload)}>
                          <Check size={13} /> {t('approvals.approve')}
                        </button>
                        <button type="button" className="btn btn-sm btn-danger-soft" disabled={approvalAction.busy !== null} onClick={() => void approvalAction.run('r', () => decideApproval(a.id, false)).then(detail.reload)}>
                          <X size={13} /> {t('approvals.reject')}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {approvalAction.error && <ErrorNote error={approvalAction.error} />}
              </section>

              <section>
                <h3 className="section-h">
                  {t('tasks.executions')} ({executions.length})
                </h3>
                {executions.length ? (
                  <div className="table-scroll">
                    <table className="clean-table compact">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>{t('common.status')}</th>
                          <th>{t('tasks.started')}</th>
                          <th>{t('tasks.finished')}</th>
                          <th>exit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {executions.map((x) => (
                          <tr key={x.id}>
                            <td>{x.attempt}</td>
                            <td>{x.status}</td>
                            <td>{formatDateTime(x.started_at, lang)}</td>
                            <td>{formatDateTime(x.finished_at, lang)}</td>
                            <td className="mono">{x.exit_code ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="field-hint">{t('tasks.noExecutions')}</p>
                )}
              </section>

              <section>
                <h3 className="section-h">{t('tasks.liveLog')}</h3>
                <div className="log-viewer" id="task-log">
                  {logEvents.length === 0 && <div className="muted">{t('tasks.noLog')}</div>}
                  {logEvents.map((e) => (
                    <div key={e.id} className={`log-line log-${e.type.replace('.', '-')} ${e.payload?.stream === 'error' ? 'log-err' : ''}`}>
                      <span className="log-time">{new Date(e.at).toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-US', { hour12: false })}</span>
                      <span className="log-text">{eventLine(e)}</span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          );
        }}
      </ResourceView>
    </Drawer>
  );
}
