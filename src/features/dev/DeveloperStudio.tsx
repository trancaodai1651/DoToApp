import { useMemo } from 'react';
import { eventTypeIn } from '../../api/events';
import { fetchAgents, fetchRuntimeOverview, fetchTasks } from '../../api/runtime';
import { navigate } from '../../app/route';
import { useTr } from '../../i18n/context';
import { useResource } from '../../lib/hooks';
import { Badge, KV, PageHeader, Panel, ResourceView } from '../../ui/primitives';
import { TaskTable } from '../tasks/TaskManager';

/** Task của agent lập trình: mỗi task có git worktree + branch riêng `agent/<role>/<task>`. */
export function DeveloperStudio() {
  const tr = useTr();
  const agents = useResource(fetchAgents, []);
  const devIds = useMemo(() => new Set((agents.data ?? []).filter((a) => a.manifest.group === 'development' || a.manifest.usesWorktree).map((a) => a.manifest.id)), [agents.data]);
  const tasks = useResource(() => fetchTasks({ limit: 500 }), [], { refreshOn: eventTypeIn(['task.']) });
  const rt = useResource(fetchRuntimeOverview, [], { intervalMs: 10_000 });
  const devTasks = (tasks.data ?? []).filter((t) => devIds.has(t.agentId));
  return (
    <div className="page-stack">
      <PageHeader
        title="Developer Studio"
        lead={tr(
          'Agent lập trình làm việc trong git worktree riêng (branch agent/<vai trò>/<task>), không chung working tree. Tích hợp vào nhánh chính sau khi kiểm tra xung đột, review và test.',
          'Coding agents work in their own git worktree (branch agent/<role>/<task>), never a shared working tree. Changes are integrated only after conflict checks, review and tests.'
        )}
        actions={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('ai_manager')}>
            {tr('Giao việc lập trình', 'Assign coding work')}
          </button>
        }
      />
      <Panel title={tr('Khóa repo đang giữ', 'Repository locks held')}>
        <ResourceView resource={rt}>
          {(d) => <KV items={d.locks.filter((l) => l.resource.startsWith('repo:')).map((l) => [l.resource, l.owner] as [string, string]).concat(d.locks.some((l) => l.resource.startsWith('repo:')) ? [] : [[tr('Không có', 'None'), '']])} />}
        </ResourceView>
      </Panel>
      <Panel title={tr('Task lập trình', 'Coding tasks')}>
        <ResourceView resource={tasks}>
          {() => (
            <TaskTable
              tasks={devTasks}
              extraColumn={{
                title: 'Branch / worktree',
                render: (t) => (typeof t.result?.data?.branch === 'string' ? <Badge tone="info">{String(t.result.data.branch)}</Badge> : typeof t.input.repoPath === 'string' ? <span className="small">{t.input.repoPath}</span> : '—'),
              }}
            />
          )}
        </ResourceView>
      </Panel>
    </div>
  );
}
