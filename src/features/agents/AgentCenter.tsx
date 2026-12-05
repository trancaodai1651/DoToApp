import { useMemo, useState } from 'react';
import { Copy, Download, Power, Search, Settings2, Upload, UserPlus } from 'lucide-react';
import { eventTypeIn } from '../../api/events';
import { cloneAgent, exportAgents, fetchAgents, fetchProviders, importAgents, patchAgent, setAgentEnabled } from '../../api/runtime';
import type { AgentView, ProviderEntry } from '../../api/types';
import { useAuth } from '../auth/authContext';
import { useTr } from '../../i18n/context';
import { useAction, useResource } from '../../lib/hooks';
import { Badge, EmptyState, ErrorNote, Field, Modal, PageHeader, Panel, ResourceView } from '../../ui/primitives';
import type { Tone } from '../../ui/status';
import { AssignTaskModal } from './AssignTaskModal';
import { navigate } from '../../app/route';

const MATURITY_TONE: Record<string, Tone> = { active: 'profit', experimental: 'amber', planned: 'neutral' };
const HEALTH_TONE: Record<string, Tone> = { idle: 'neutral', busy: 'info', degraded: 'danger', disabled: 'neutral', planned: 'neutral' };
const MATURITY_ORDER: Record<string, number> = { active: 0, experimental: 1, planned: 2 };
const GROUPS = ['management', 'marketing', 'advertising', 'social', 'ecommerce', 'finance', 'creative', 'development', 'printing', 'system'];

function ConfigureModal({ agent, providers, onClose, onSaved }: { agent: AgentView; providers: ProviderEntry[]; onClose: () => void; onSaved: () => void }) {
  const tr = useTr();
  const action = useAction();
  const m = agent.manifest;
  const [provider, setProvider] = useState(m.defaultProvider ?? '');
  const [model, setModel] = useState(m.defaultModel ?? '');
  const [effort, setEffort] = useState(m.defaultEffort ?? '');
  const [maxConcurrent, setMaxConcurrent] = useState(m.limits.maxConcurrent);
  const entry = providers.find((p) => p.id === provider);
  const models = entry?.models?.state === 'supported' ? entry.models.items.map((x) => x.id) : [];
  const efforts = entry?.efforts?.state === 'supported' ? entry.efforts.items : [];
  const save = () =>
    void action
      .run('save', () =>
        patchAgent(m.id, {
          defaultProvider: provider || null,
          defaultModel: model || null,
          defaultEffort: effort || null,
          limits: { maxConcurrent },
        })
      )
      .then((r) => {
        if (r) {
          onSaved();
          onClose();
        }
      });
  return (
    <Modal
      open
      title={tr(`Cấu hình ${m.name}`, `Configure ${m.nameEn}`)}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary btn-sm" disabled={action.busy !== null} onClick={save}>
          {tr('Lưu', 'Save')}
        </button>
      }
    >
      {action.error && <ErrorNote error={action.error} />}
      {m.executor === 'builtin' ? (
        <p className="muted">{tr('Agent chạy code nội bộ, không dùng AI provider.', 'Built-in agent: no AI provider.')}</p>
      ) : (
        <div className="form-grid">
          <Field label="Provider">
            <select value={provider} onChange={(e) => setProvider(e.target.value)}>
              <option value="">{tr('Tự chọn khi giao việc', 'Choose automatically')}</option>
              {m.supportedProviders.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Model" hint={models.length ? tr('Theo danh sách provider công bố', 'From provider list') : tr('Để trống = mặc định của CLI', 'Empty = CLI default')}>
            {models.length ? (
              <select value={model} onChange={(e) => setModel(e.target.value)}>
                <option value="">{tr('Mặc định của CLI', 'CLI default')}</option>
                {models.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            ) : (
              <input value={model} onChange={(e) => setModel(e.target.value)} placeholder={tr('Tên model', 'Model name')} />
            )}
          </Field>
          <Field label="Effort" hint={efforts.length ? '' : tr('Provider không công bố effort', 'Provider publishes no efforts')}>
            <select value={effort} onChange={(e) => setEffort(e.target.value)} disabled={!efforts.length}>
              <option value="">{tr('Tự chọn', 'Automatic')}</option>
              {efforts.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
        </div>
      )}
      <Field label={tr('Số task chạy song song tối đa', 'Max concurrent tasks')}>
        <input type="number" min={1} max={16} value={maxConcurrent} onChange={(e) => setMaxConcurrent(Number(e.target.value) || 1)} />
      </Field>
    </Modal>
  );
}

export function AgentCenter() {
  const tr = useTr();
  const auth = useAuth();
  const agents = useResource(fetchAgents, [], { refreshOn: eventTypeIn(['task.status', 'circuit.']) });
  const providers = useResource(() => fetchProviders(false), []);
  const action = useAction();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [maturity, setMaturity] = useState('');
  const [assign, setAssign] = useState<AgentView | null>(null);
  const [configure, setConfigure] = useState<AgentView | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (agents.data ?? []).filter(
      (a) =>
        (!group || a.manifest.group === group) &&
        (!maturity || a.manifest.maturity === maturity) &&
        (!q || `${a.manifest.name} ${a.manifest.nameEn} ${a.manifest.description} ${a.manifest.keywords.join(' ')}`.toLowerCase().includes(q))
    ).sort((x, y) => MATURITY_ORDER[x.manifest.maturity] - MATURITY_ORDER[y.manifest.maturity] || GROUPS.indexOf(x.manifest.group) - GROUPS.indexOf(y.manifest.group));
  }, [agents.data, query, group, maturity]);

  const counts = useMemo(() => {
    const c = { active: 0, experimental: 0, planned: 0 };
    for (const a of agents.data ?? []) c[a.manifest.maturity] += 1;
    return c;
  }, [agents.data]);

  const doExport = () =>
    void action.run('export', async () => {
      const data = await exportAgents();
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'doto-agents.json';
      a.click();
      URL.revokeObjectURL(url);
    });

  const doImport = (file: File) =>
    void action.run('import', async () => {
      const result = await importAgents(JSON.parse(await file.text()));
      agents.reload();
      return result;
    });

  const doClone = (a: AgentView) => {
    const suffix = window.prompt(tr('ID mới (chữ thường, số, _):', 'New id (lowercase, digits, _):'), `${a.manifest.id}_copy`);
    if (!suffix) return;
    void action.run('clone', () => cloneAgent(a.manifest.id, `custom_${suffix.replace(/^custom_/, '')}`, `${a.manifest.name} (copy)`)).then(() => agents.reload());
  };

  return (
    <div className="page-stack">
      <PageHeader
        title="Agent Center"
        lead={tr(
          `Mỗi agent là một nhân viên AI độc lập với queue, workspace, phiên và quyền riêng. ${counts.active} active · ${counts.experimental} experimental · ${counts.planned} planned.`,
          `Each agent is an independent AI worker with its own queue, workspace, session and permissions. ${counts.active} active · ${counts.experimental} experimental · ${counts.planned} planned.`
        )}
        actions={
          <>
            <button type="button" className="btn btn-secondary btn-sm" onClick={doExport}>
              <Download size={13} /> Export
            </button>
            {auth.isOwner && (
              <label className="btn btn-secondary btn-sm">
                <Upload size={13} /> Import
                <input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
              </label>
            )}
          </>
        }
      />
      {action.error && <ErrorNote error={action.error} />}
      <Panel>
        <div className="toolbar">
          <label className="search-box">
            <Search size={14} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr('Tìm agent…', 'Search agents…')} />
          </label>
          <select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="group">
            <option value="">{tr('Mọi nhóm', 'All groups')}</option>
            {GROUPS.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <select value={maturity} onChange={(e) => setMaturity(e.target.value)} aria-label="maturity">
            <option value="">{tr('Mọi mức', 'All levels')}</option>
            <option>active</option>
            <option>experimental</option>
            <option>planned</option>
          </select>
        </div>
      </Panel>
      <ResourceView resource={agents}>
        {() =>
          filtered.length ? (
            <div className="agent-grid">
              {filtered.map((a) => {
                const m = a.manifest;
                const s = a.status;
                return (
                  <article key={m.id} className={`agent-card ${a.enabled ? '' : 'is-disabled'}`}>
                    <header>
                      <div>
                        <h3>{tr(m.name, m.nameEn)}</h3>
                        <span className="muted small">{m.group}</span>
                      </div>
                      <div className="badge-row">
                        <Badge tone={MATURITY_TONE[m.maturity]} title={m.maturityNote}>
                          {m.maturity}
                        </Badge>
                        {s && s.health !== 'planned' && <Badge tone={HEALTH_TONE[s.health] ?? 'neutral'}>{s.health}</Badge>}
                      </div>
                    </header>
                    <p className="small">{m.description}</p>
                    {m.maturityNote && <p className="small muted">{m.maturityNote}</p>}
                    <dl className="agent-meta">
                      <div>
                        <dt>Provider</dt>
                        <dd>{m.executor === 'builtin' ? 'builtin' : (m.defaultProvider ?? tr('tự chọn', 'auto'))}</dd>
                      </div>
                      <div>
                        <dt>Model</dt>
                        <dd>{m.defaultModel ?? '—'}</dd>
                      </div>
                      <div>
                        <dt>Effort</dt>
                        <dd>{m.defaultEffort ?? '—'}</dd>
                      </div>
                      {s && (
                        <div>
                          <dt>{tr('Chạy / chờ / xong / lỗi', 'Run / wait / done / fail')}</dt>
                          <dd>
                            {s.running} / {s.queued + s.waiting} / {s.completed} / {s.failed}
                          </dd>
                        </div>
                      )}
                    </dl>
                    {s?.currentStep && <p className="small">▶ {s.currentStep}</p>}
                    {s?.lastError && <p className="small text-danger" title={s.lastError}>⚠ {s.lastError.slice(0, 140)}</p>}
                    <footer className="card-actions">
                      {auth.canWrite && a.enabled && m.maturity !== 'planned' && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => setAssign(a)}>
                          <UserPlus size={13} /> {tr('Giao việc', 'Assign')}
                        </button>
                      )}
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('task_manager', { agent: m.id })}>
                        {tr('Task & log', 'Tasks & logs')}
                      </button>
                      {auth.canWrite && (
                        <>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfigure(a)} aria-label="configure">
                            <Settings2 size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            title={a.enabled ? tr('Tắt agent', 'Disable') : tr('Bật agent', 'Enable')}
                            onClick={() => void action.run(`en-${m.id}`, () => setAgentEnabled(m.id, !a.enabled)).then(() => agents.reload())}
                          >
                            <Power size={13} />
                          </button>
                          {m.executor === 'provider' && (
                            <button type="button" className="btn btn-ghost btn-sm" title="Clone" onClick={() => doClone(a)}>
                              <Copy size={13} />
                            </button>
                          )}
                        </>
                      )}
                    </footer>
                  </article>
                );
              })}
            </div>
          ) : (
            <EmptyState title={tr('Không có agent phù hợp', 'No matching agents')} />
          )
        }
      </ResourceView>
      {assign && <AssignTaskModal agent={assign} onClose={() => setAssign(null)} onCreated={() => agents.reload()} />}
      {configure && <ConfigureModal agent={configure} providers={providers.data ?? []} onClose={() => setConfigure(null)} onSaved={() => agents.reload()} />}
    </div>
  );
}
