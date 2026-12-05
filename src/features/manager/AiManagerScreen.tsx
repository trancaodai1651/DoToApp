import { useMemo, useState } from 'react';
import { AlertTriangle, Eye, GitBranch, Send } from 'lucide-react';
import { eventTypeIn } from '../../api/events';
import { fetchAgents, fetchManagerTree, fetchProviders, fetchTasks, previewPlan, submitManager } from '../../api/runtime';
import { DISPATCH_MODES, type DispatchMode, type ManagerRequest, type Plan, type ProviderId, type TaskContract } from '../../api/types';
import { PROVIDER_IDS } from '../../../shared/contracts/tasks';
import { useT, type TKey } from '../../i18n/context';
import { readStored, writeStored } from '../../lib/storage';
import { useAction, useLiveTick, useResource } from '../../lib/hooks';
import { Badge, EmptyState, ErrorNote, Field, PageHeader, Panel, ReadOnlyNote, ResourceView, StatusBadge } from '../../ui/primitives';
import { useAuth } from '../auth/authContext';
import { useOpenTask } from '../tasks/taskDrawerContext';
import { currentStep } from '../tasks/taskUtils';

const LAST_KEY = 'doto.manager.last';

interface LastSubmit {
  rootId: string | null;
  taskIds: string[];
  at: string;
}

export function AiManagerScreen() {
  const t = useT();
  const auth = useAuth();
  const [request, setRequest] = useState('');
  const [projectId, setProjectId] = useState('default');
  const [mode, setMode] = useState<DispatchMode>('full_auto');
  const [agentId, setAgentId] = useState('');
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState('');
  const [effort, setEffort] = useState('');
  const [planner, setPlanner] = useState<'deterministic' | 'provider'>('deterministic');
  const [plannerProvider, setPlannerProvider] = useState<ProviderId>('claude_code');
  const [repoPath, setRepoPath] = useState('');
  const [plan, setPlan] = useState<Plan | null>(null);
  const [last, setLast] = useState<LastSubmit | null>(() => readStored<LastSubmit | null>(LAST_KEY, null));
  const action = useAction();

  const agents = useResource(fetchAgents, []);
  const providers = useResource(() => fetchProviders(false), []);
  const providerEntry = providers.data?.find((p) => p.id === provider);
  const modelOptions = providerEntry?.models?.state === 'supported' ? providerEntry.models.items : [];
  const effortOptions = (modelOptions.find((m) => m.id === model)?.efforts ?? (providerEntry?.efforts?.state === 'supported' ? providerEntry.efforts.items : [])) as string[];
  const selectedAgent = agents.data?.find((a) => a.manifest.id === agentId);
  const providerChoices = selectedAgent ? selectedAgent.manifest.supportedProviders : PROVIDER_IDS;

  const buildRequest = (): ManagerRequest => ({
    request: request.trim(),
    projectId: projectId.trim() || 'default',
    mode,
    agentId: mode === 'manual' || mode === 'auto_model' ? agentId || null : null,
    provider: mode === 'manual' || mode === 'auto_model' ? ((provider || null) as ProviderId | null) : null,
    model: mode === 'manual' ? model || null : null,
    effort: mode === 'manual' ? effort || null : null,
    planner,
    plannerProvider: planner === 'provider' ? plannerProvider : null,
    repoPath: repoPath.trim() || null,
  });

  const doPreview = async () => {
    const p = await action.run('plan', () => previewPlan(buildRequest()));
    if (p) setPlan(p);
  };

  const doSubmit = async () => {
    const result = await action.run('submit', () => submitManager(buildRequest()));
    if (result) {
      setPlan(result.plan);
      const next: LastSubmit = { rootId: result.managerTask?.id ?? null, taskIds: result.tasks.map((x) => x.id), at: new Date().toISOString() };
      writeStored(LAST_KEY, next);
      setLast(next);
    }
  };

  const canSubmit = request.trim().length > 0 && action.busy === null;

  return (
    <div className="page-stack" id="screen-ai-manager">
      <PageHeader title={t('nav.ai_manager')} lead={t('manager.lead')} />
      <div className="grid-2-col">
        <Panel title={t('manager.requestTitle')}>
          <Field label={t('manager.request')} hint={t('manager.requestHint')} htmlFor="manager-request">
            <textarea id="manager-request" className="textarea-box" rows={5} value={request} onChange={(e) => setRequest(e.target.value)} placeholder={t('manager.placeholder')} />
          </Field>
          <div className="form-grid">
            <Field label={t('common.project')} htmlFor="manager-project">
              <input id="manager-project" className="input-box mono" value={projectId} onChange={(e) => setProjectId(e.target.value)} />
            </Field>
            <Field label={t('manager.mode')} hint={t(`manager.modeHint.${mode}` as TKey)} htmlFor="manager-mode">
              <select id="manager-mode" className="select-box" value={mode} onChange={(e) => setMode(e.target.value as DispatchMode)}>
                {DISPATCH_MODES.map((m) => (
                  <option key={m} value={m}>
                    {t(`manager.modeName.${m}` as TKey)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {(mode === 'manual' || mode === 'auto_model') && (
            <div className="form-grid">
              <Field label={t('common.agent')} htmlFor="manager-agent">
                <select id="manager-agent" className="select-box" value={agentId} onChange={(e) => setAgentId(e.target.value)}>
                  <option value="">{t('manager.agentAuto')}</option>
                  {(agents.data ?? [])
                    .filter((a) => a.manifest.id !== 'ai_manager')
                    .map((a) => (
                      <option key={a.manifest.id} value={a.manifest.id} disabled={!a.enabled || a.manifest.maturity === 'planned'}>
                        {a.manifest.name}
                        {a.manifest.maturity === 'planned' ? ` (${t('maturity.planned')})` : ''}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label={t('common.provider')} htmlFor="manager-provider">
                <select id="manager-provider" className="select-box" value={provider} onChange={(e) => setProvider(e.target.value)}>
                  <option value="">{t('manager.providerAuto')}</option>
                  {providerChoices.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </Field>
              {mode === 'manual' && (
                <>
                  <Field label={t('common.model')} hint={modelOptions.length ? t('manager.modelFromDiscovery') : t('manager.modelFree')} htmlFor="manager-model">
                    <input id="manager-model" className="input-box mono" list="manager-model-list" value={model} onChange={(e) => setModel(e.target.value)} placeholder={t('manager.cliDefault')} />
                    <datalist id="manager-model-list">
                      {modelOptions.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label ?? m.id}
                        </option>
                      ))}
                    </datalist>
                  </Field>
                  <Field label={t('common.effort')} htmlFor="manager-effort">
                    {effortOptions.length ? (
                      <select id="manager-effort" className="select-box" value={effort} onChange={(e) => setEffort(e.target.value)}>
                        <option value="">{t('manager.cliDefault')}</option>
                        {effortOptions.map((x) => (
                          <option key={x} value={x}>
                            {x}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input id="manager-effort" className="input-box mono" value={effort} onChange={(e) => setEffort(e.target.value)} placeholder={t('manager.cliDefault')} />
                    )}
                  </Field>
                </>
              )}
            </div>
          )}
          <div className="form-grid">
            <Field label={t('manager.planner')} htmlFor="manager-planner">
              <select id="manager-planner" className="select-box" value={planner} onChange={(e) => setPlanner(e.target.value as 'deterministic' | 'provider')}>
                <option value="deterministic">{t('manager.plannerDeterministic')}</option>
                <option value="provider">{t('manager.plannerProvider')}</option>
              </select>
            </Field>
            {planner === 'provider' && (
              <Field label={t('manager.plannerWhich')} htmlFor="manager-planner-provider">
                <select id="manager-planner-provider" className="select-box" value={plannerProvider} onChange={(e) => setPlannerProvider(e.target.value as ProviderId)}>
                  {PROVIDER_IDS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label={t('manager.repoPath')} hint={t('manager.repoPathHint')} htmlFor="manager-repo">
              <input id="manager-repo" className="input-box mono" value={repoPath} onChange={(e) => setRepoPath(e.target.value)} placeholder="/path/to/repo" />
            </Field>
          </div>
          {planner === 'provider' && <p className="field-hint">{t('manager.plannerNote')}</p>}
          {action.error && <ErrorNote error={action.error} />}
          <div className="inline-row form-actions">
            <button type="button" id="btn-plan-preview" className="btn btn-secondary" disabled={!canSubmit} onClick={() => void doPreview()}>
              <Eye size={14} /> {t('manager.preview')}
            </button>
            {auth.canWrite ? (
              <button type="button" id="btn-plan-submit" className="btn btn-primary" disabled={!canSubmit} onClick={() => void doSubmit()}>
                <Send size={14} /> {t('manager.submit')}
              </button>
            ) : (
              <ReadOnlyNote />
            )}
          </div>
        </Panel>

        <Panel title={t('manager.planTitle')} subtitle={plan ? `${t('manager.plannerLabel')}: ${plan.planner} · ${t(`manager.modeName.${plan.mode}` as TKey)}` : undefined}>
          {plan ? <PlanView plan={plan} /> : <EmptyState title={t('manager.noPlan')} text={t('manager.noPlanHint')} />}
        </Panel>
      </div>

      <Panel
        title={t('manager.treeTitle')}
        subtitle={last ? `${t('manager.submittedAt')} ${new Date(last.at).toLocaleString()}` : undefined}
        actions={
          last && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                writeStored(LAST_KEY, null);
                setLast(null);
              }}
            >
              {t('common.clear')}
            </button>
          )
        }
      >
        {!last && <EmptyState title={t('manager.noTree')} text={t('manager.noTreeHint')} icon={<GitBranch size={20} />} />}
        {last?.rootId && <ManagerTree rootId={last.rootId} />}
        {last && !last.rootId && <ManualTasks ids={last.taskIds} />}
      </Panel>
    </div>
  );
}

function PlanView({ plan }: { plan: Plan }) {
  const t = useT();
  return (
    <div className="plan-view" id="plan-view">
      {plan.warnings.length > 0 && (
        <div className="state-note note-amber">
          <AlertTriangle size={15} />
          <ul className="plain-list">
            {plan.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      {plan.subtasks.length === 0 && <EmptyState title={t('manager.noSubtasks')} />}
      <ol className="plan-list">
        {plan.subtasks.map((s) => (
          <li key={s.key} className="plan-item" data-agent={s.agentId}>
            <div className="plan-item-head">
              <span className="mono plan-key">{s.key}</span>
              <strong>{s.title}</strong>
            </div>
            <div className="inline-row">
              <Badge tone="accent">{s.agentId}</Badge>
              <Badge tone="info">{s.provider ?? t('manager.builtinOrNone')}</Badge>
              <Badge>{s.model ?? t('manager.cliDefault')}</Badge>
              <Badge>effort: {s.effort ?? '—'}</Badge>
              <Badge>{s.complexity}</Badge>
              {s.dependsOn.length > 0 && <Badge tone="amber">{t('manager.dependsOn')}: {s.dependsOn.join(', ')}</Badge>}
            </div>
            {s.objective !== s.title && <p className="muted prewrap">{s.objective}</p>}
            {s.reasons.length > 0 && (
              <ul className="reason-list">
                {s.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function TreeNode({ task, childrenOf, depth }: { task: TaskContract; childrenOf: Map<string, TaskContract[]>; depth: number }) {
  const openTask = useOpenTask();
  const t = useT();
  const kids = childrenOf.get(task.id) ?? [];
  const step = currentStep(task);
  return (
    <li className="tree-node" data-task-id={task.id} data-status={task.status}>
      <button type="button" className="tree-row" onClick={() => openTask(task.id)} style={{ paddingLeft: 8 + Math.min(depth, 6) * 14 }}>
        <StatusBadge status={task.status} />
        <span className="tree-title">{task.title}</span>
        <span className="tree-meta mono">
          {task.agentId}
          {task.provider ? ` · ${task.provider}` : ''}
          {task.model ? ` · ${task.model}` : ''}
          {task.effort ? ` · ${task.effort}` : ''}
        </span>
        {task.dependencies.length > 0 && (
          <span className="tree-meta">
            {t('manager.dependsOn')}: {task.dependencies.length}
          </span>
        )}
        {step && <span className="tree-step">▸ {step}</span>}
      </button>
      {kids.length > 0 && (
        <ul className="tree-list">
          {kids.map((k) => (
            <TreeNode key={k.id} task={k} childrenOf={childrenOf} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}

function ManagerTree({ rootId }: { rootId: string }) {
  const tree = useResource(() => fetchManagerTree(rootId), [rootId], { refreshOn: eventTypeIn(['task.created', 'task.status']) });
  useLiveTick((e) => e.type === 'task.step');
  const t = useT();
  return (
    <ResourceView resource={tree}>
      {({ root, tasks }) => {
        if (!root) return <EmptyState title={t('manager.rootMissing')} />;
        const childrenOf = new Map<string, TaskContract[]>();
        for (const task of tasks) {
          const key = task.parentId ?? rootId;
          childrenOf.set(key, [...(childrenOf.get(key) ?? []), task]);
        }
        return (
          <ul className="tree-list root" id="manager-tree">
            <TreeNode task={root} childrenOf={childrenOf} depth={0} />
          </ul>
        );
      }}
    </ResourceView>
  );
}

function ManualTasks({ ids }: { ids: string[] }) {
  const tasks = useResource(() => fetchTasks({ limit: 1000 }), [], { refreshOn: eventTypeIn(['task.created', 'task.status']) });
  useLiveTick((e) => e.type === 'task.step');
  const list = useMemo(() => (tasks.data ?? []).filter((x) => ids.includes(x.id)), [tasks.data, ids]);
  const empty = new Map<string, TaskContract[]>();
  return (
    <ResourceView resource={tasks}>
      {() => (
        <ul className="tree-list root" id="manager-tree">
          {list.map((task) => (
            <TreeNode key={task.id} task={task} childrenOf={empty} depth={0} />
          ))}
        </ul>
      )}
    </ResourceView>
  );
}
