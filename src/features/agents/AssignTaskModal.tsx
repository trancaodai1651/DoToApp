import { useState } from 'react';
import { createTask, fetchProviders } from '../../api/runtime';
import type { AgentView, ProviderId, TaskContract } from '../../api/types';
import { useT } from '../../i18n/context';
import { useAction, useResource } from '../../lib/hooks';
import { ErrorNote, Field, Modal } from '../../ui/primitives';

/** Giao việc trực tiếp cho một agent (POST /api/tasks). */
export function AssignTaskModal({ agent, onClose, onCreated }: { agent: AgentView; onClose: () => void; onCreated?: (task: TaskContract) => void }) {
  const t = useT();
  const action = useAction();
  const providers = useResource(() => fetchProviders(false), []);
  const m = agent.manifest;
  const [title, setTitle] = useState('');
  const [objective, setObjective] = useState('');
  const [projectId, setProjectId] = useState('default');
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState('');
  const [effort, setEffort] = useState('');
  const [priority, setPriority] = useState(0);
  const entry = providers.data?.find((p) => p.id === provider);
  const models = entry?.models?.state === 'supported' ? entry.models.items : [];
  const efforts = (models.find((x) => x.id === model)?.efforts ?? (entry?.efforts?.state === 'supported' ? entry.efforts.items : [])) as string[];

  const submit = async () => {
    const task = await action.run('create', () =>
      createTask({
        agentId: m.id,
        title: title.trim() || objective.trim().slice(0, 80),
        objective: objective.trim() || title.trim(),
        projectId: projectId.trim() || 'default',
        provider: (provider || null) as ProviderId | null,
        model: model || null,
        effort: effort || null,
        priority,
      })
    );
    if (task) {
      onCreated?.(task);
      onClose();
    }
  };

  return (
    <Modal
      open
      title={`${t('agents.assign')} · ${m.name}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" id="btn-assign-submit" className="btn btn-primary" disabled={action.busy !== null || (!title.trim() && !objective.trim())} onClick={() => void submit()}>
            {t('agents.assignSubmit')}
          </button>
        </>
      }
    >
      {m.maturity === 'planned' && <div className="state-note note-amber">{t('agents.plannedWarning')}</div>}
      <Field label={t('tasks.title')} htmlFor="assign-title">
        <input id="assign-title" className="input-box" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
      </Field>
      <Field label={t('tasks.objective')} htmlFor="assign-objective">
        <textarea id="assign-objective" className="textarea-box" rows={4} value={objective} onChange={(e) => setObjective(e.target.value)} />
      </Field>
      <div className="form-grid">
        <Field label={t('common.project')} htmlFor="assign-project">
          <input id="assign-project" className="input-box mono" value={projectId} onChange={(e) => setProjectId(e.target.value)} />
        </Field>
        <Field label={t('agents.priority')} htmlFor="assign-priority">
          <input id="assign-priority" type="number" className="input-box" value={priority} onChange={(e) => setPriority(Math.trunc(Number(e.target.value) || 0))} />
        </Field>
      </div>
      {m.executor === 'provider' ? (
        <div className="form-grid">
          <Field label={t('common.provider')} htmlFor="assign-provider">
            <select id="assign-provider" className="select-box" value={provider} onChange={(e) => setProvider(e.target.value)}>
              <option value="">{t('agents.agentDefault')}</option>
              {m.supportedProviders.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('common.model')} htmlFor="assign-model">
            <input id="assign-model" className="input-box mono" list="assign-model-list" value={model} onChange={(e) => setModel(e.target.value)} placeholder={t('manager.cliDefault')} />
            <datalist id="assign-model-list">
              {models.map((x) => (
                <option key={x.id} value={x.id} />
              ))}
            </datalist>
          </Field>
          <Field label={t('common.effort')} htmlFor="assign-effort">
            <input id="assign-effort" className="input-box mono" list="assign-effort-list" value={effort} onChange={(e) => setEffort(e.target.value)} placeholder={t('manager.cliDefault')} />
            <datalist id="assign-effort-list">
              {efforts.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </Field>
        </div>
      ) : (
        <p className="field-hint">{t('agents.builtinNote')}</p>
      )}
      {action.error && <ErrorNote error={action.error} />}
    </Modal>
  );
}
