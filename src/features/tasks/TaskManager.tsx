import { useMemo, useState, type ReactNode } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { eventTypeIn } from '../../api/events';
import { fetchAgents, fetchTasks } from '../../api/runtime';
import type { TaskContract, TaskStatus } from '../../api/types';
import { TASK_STATUSES } from '../../../shared/contracts/tasks';
import { useLang, useT } from '../../i18n/context';
import { formatDateTime } from '../../lib/format';
import { useLiveTick, useResource } from '../../lib/hooks';
import { EmptyState, PageHeader, Panel, ResourceView, StatusBadge } from '../../ui/primitives';
import { useOpenTask } from './taskDrawerContext';
import { currentStep } from './taskUtils';

/** Bảng task dùng chung (Task Manager, Developer Studio, cây AI Manager). */
export function TaskTable({ tasks, showReason = true, extraColumn }: { tasks: TaskContract[]; showReason?: boolean; extraColumn?: { title: string; render: (t: TaskContract) => ReactNode } }) {
  const t = useT();
  const { lang } = useLang();
  const openTask = useOpenTask();
  useLiveTick((e) => e.type === 'task.step');
  if (!tasks.length) return <EmptyState title={t('tasks.empty')} text={t('tasks.emptyHint')} />;
  return (
    <div className="table-scroll">
      <table className="clean-table task-table">
        <thead>
          <tr>
            <th>{t('tasks.title')}</th>
            <th>{t('common.status')}</th>
            <th>{t('common.agent')}</th>
            <th>{t('common.provider')}</th>
            <th>{t('tasks.attemptsShort')}</th>
            <th>{t('common.created')}</th>
            <th>{t('common.updated')}</th>
            {extraColumn && <th>{extraColumn.title}</th>}
            {showReason && <th>{t('tasks.routingReason')}</th>}
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => {
            const step = currentStep(task);
            return (
              <tr key={task.id} className="row-click" onClick={() => openTask(task.id)} data-task-id={task.id} data-status={task.status}>
                <td data-label={t('tasks.title')}>
                  <div className="cell-title">{task.title}</div>
                  <div className="cell-sub mono">{task.id}</div>
                  {step && <div className="cell-sub">▸ {step}</div>}
                </td>
                <td data-label={t('common.status')}>
                  <StatusBadge status={task.status} />
                </td>
                <td data-label={t('common.agent')} className="mono">
                  {task.agentId}
                </td>
                <td data-label={t('common.provider')}>
                  {task.provider ?? '—'}
                  {task.model && <div className="cell-sub">{task.model}</div>}
                </td>
                <td data-label={t('tasks.attemptsShort')} className="mono">
                  {task.attempts}
                </td>
                <td data-label={t('common.created')}>{formatDateTime(task.createdAt, lang)}</td>
                <td data-label={t('common.updated')}>{formatDateTime(task.updatedAt, lang)}</td>
                {extraColumn && <td data-label={extraColumn.title}>{extraColumn.render(task)}</td>}
                {showReason && (
                  <td data-label={t('tasks.routingReason')} className="cell-reason" title={task.routingReason ?? ''}>
                    {task.routingReason ?? '—'}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function TaskManager() {
  const t = useT();
  const [statuses, setStatuses] = useState<TaskStatus[]>([]);
  // Agent Center mở Task Manager với `#/task_manager?agent=<id>` để lọc sẵn theo agent.
  const [agentId, setAgentId] = useState(() => new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('agent') ?? '');
  const [query, setQuery] = useState('');
  const tasks = useResource(() => fetchTasks({ status: statuses, agentId: agentId || undefined, limit: 500 }), [statuses.join(','), agentId], {
    refreshOn: eventTypeIn(['task.created', 'task.status']),
  });
  const agents = useResource(fetchAgents, []);
  const allTasks = useResource(() => fetchTasks({ limit: 1000 }), [], { refreshOn: eventTypeIn(['task.created', 'task.status']) });

  const counts = useMemo(() => {
    const c: Partial<Record<TaskStatus, number>> = {};
    for (const task of allTasks.data ?? []) c[task.status] = (c[task.status] ?? 0) + 1;
    return c;
  }, [allTasks.data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tasks.data ?? [];
    return (tasks.data ?? []).filter((task) => `${task.title} ${task.id} ${task.objective} ${task.agentId}`.toLowerCase().includes(q));
  }, [tasks.data, query]);

  const toggle = (s: TaskStatus) => setStatuses((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));

  return (
    <div className="page-stack" id="screen-task-manager">
      <PageHeader
        title={t('nav.task_manager')}
        lead={t('tasks.lead')}
        actions={
          <button type="button" className="btn btn-secondary btn-sm" onClick={tasks.reload}>
            <RefreshCw size={13} /> {t('common.refresh')}
          </button>
        }
      />
      <Panel>
        <div className="filter-bar">
          <div className="search-box">
            <Search size={14} />
            <input className="input-box" placeholder={t('common.search')} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t('common.search')} />
          </div>
          <select className="select-box" value={agentId} onChange={(e) => setAgentId(e.target.value)} aria-label={t('common.agent')}>
            <option value="">{t('tasks.allAgents')}</option>
            {(agents.data ?? []).map((a) => (
              <option key={a.manifest.id} value={a.manifest.id}>
                {a.manifest.name}
              </option>
            ))}
          </select>
        </div>
        <div className="chip-row status-chips" role="group" aria-label={t('common.status')}>
          <button type="button" className={`choice-chip ${statuses.length === 0 ? 'selected' : ''}`} onClick={() => setStatuses([])}>
            {t('common.all')} <span className="chip-count">{allTasks.data?.length ?? 0}</span>
          </button>
          {TASK_STATUSES.map((s) => (
            <button type="button" key={s} className={`choice-chip ${statuses.includes(s) ? 'selected' : ''}`} onClick={() => toggle(s)} data-status-filter={s}>
              {s} <span className="chip-count">{counts[s] ?? 0}</span>
            </button>
          ))}
        </div>
      </Panel>
      <Panel title={`${t('tasks.list')} (${filtered.length})`}>
        <ResourceView resource={tasks}>{() => <TaskTable tasks={filtered} />}</ResourceView>
      </Panel>
    </div>
  );
}
