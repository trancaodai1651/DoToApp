import { useState } from 'react';
import { Ban, Download, Pause, Play, RotateCcw, Shuffle } from 'lucide-react';
import { apiUrl, downloadWithAuth, hasBearerToken } from '../../api/client';
import { artifactPath, fetchAgents, reassignTask, taskAction } from '../../api/runtime';
import type { ProviderId, TaskContract } from '../../api/types';
import { PROVIDER_IDS } from '../../../shared/contracts/tasks';
import { useT, type TKey } from '../../i18n/context';
import { availableActions } from './taskUtils';
import { useAction, useResource } from '../../lib/hooks';
import { ErrorNote, Field, Modal } from '../../ui/primitives';
import { useAuth } from '../auth/authContext';

/** Liên kết tải artifact; ở chế độ Bearer (desktop) tải qua fetch vì thẻ <a> không gắn được header. */
export function ArtifactLink({ taskId, name }: { taskId: string; name: string }) {
  const path = artifactPath(taskId, name);
  return (
    <a
      className="artifact-link"
      href={apiUrl(path)}
      download={name}
      onClick={(e) => {
        if (hasBearerToken()) {
          e.preventDefault();
          void downloadWithAuth(path, name).catch(() => undefined);
        }
      }}
    >
      <Download size={13} /> <span className="mono">{name}</span>
    </a>
  );
}

const ICONS = { cancel: Ban, pause: Pause, resume: Play, retry: RotateCcw } as const;

export function TaskActionsBar({ task, onChanged }: { task: TaskContract; onChanged: () => void }) {
  const t = useT();
  const auth = useAuth();
  const action = useAction();
  const [reassignOpen, setReassignOpen] = useState(false);
  if (!auth.canWrite) return null;
  const actions = availableActions(task);
  return (
    <div className="task-actions">
      <div className="inline-row">
        {actions.map((a) => {
          const Icon = ICONS[a];
          return (
            <button
              key={a}
              type="button"
              id={`btn-task-${a}`}
              className={`btn btn-sm ${a === 'cancel' ? 'btn-danger-soft' : 'btn-secondary'}`}
              disabled={action.busy !== null}
              onClick={async () => {
                if (a === 'cancel' && !window.confirm(t('tasks.confirmCancel'))) return;
                const r = await action.run(a, () => taskAction(task.id, a));
                if (r) onChanged();
              }}
            >
              <Icon size={13} /> {t(`tasks.action.${a}` as TKey)}
            </button>
          );
        })}
        {task.status !== 'COMPLETED' && task.status !== 'CANCELLED' && (
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => setReassignOpen(true)}>
            <Shuffle size={13} /> {t('tasks.action.reassign')}
          </button>
        )}
      </div>
      {action.error && <ErrorNote error={action.error} />}
      {reassignOpen && <ReassignModal task={task} onClose={() => setReassignOpen(false)} onDone={onChanged} />}
    </div>
  );
}

function ReassignModal({ task, onClose, onDone }: { task: TaskContract; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const agents = useResource(fetchAgents, []);
  const action = useAction();
  const [agentId, setAgentId] = useState(task.agentId);
  const [provider, setProvider] = useState<string>('');
  const target = agents.data?.find((a) => a.manifest.id === agentId);
  const providers = target?.manifest.supportedProviders ?? PROVIDER_IDS;
  return (
    <Modal
      open
      title={t('tasks.reassignTitle')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={action.busy !== null || !agentId}
            onClick={async () => {
              const r = await action.run('reassign', () => reassignTask(task.id, agentId, provider ? (provider as ProviderId) : undefined));
              if (r) {
                onDone();
                onClose();
              }
            }}
          >
            {t('common.save')}
          </button>
        </>
      }
    >
      <Field label={t('common.agent')}>
        <select className="select-box" value={agentId} onChange={(e) => setAgentId(e.target.value)}>
          {(agents.data ?? []).map((a) => (
            <option key={a.manifest.id} value={a.manifest.id} disabled={!a.enabled || a.manifest.maturity === 'planned'}>
              {a.manifest.name} ({a.manifest.id})
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('common.provider')} hint={t('tasks.reassignProviderHint')}>
        <select className="select-box" value={provider} onChange={(e) => setProvider(e.target.value)}>
          <option value="">{t('common.keepCurrent')}</option>
          {providers.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </Field>
      {action.error && <ErrorNote error={action.error} />}
    </Modal>
  );
}
