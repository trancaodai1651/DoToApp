import { useState } from 'react';
import { Search } from 'lucide-react';
import { eventTypeIn } from '../../api/events';
import { fetchMemory, putMemory, searchMemory } from '../../api/runtime';
import type { MemoryEntry } from '../../api/types';
import { useAuth } from '../auth/authContext';
import { useLang, useTr } from '../../i18n/context';
import { formatDateTime } from '../../lib/format';
import { useAction, useResource } from '../../lib/hooks';
import { EmptyState, ErrorNote, Field, PageHeader, Panel, ResourceView } from '../../ui/primitives';

/** Bộ nhớ chung theo namespace (shared, project:<id>, agent:<id>...). Ghi có version để phát hiện xung đột. */
export function MemoryScreen() {
  const tr = useTr();
  const { lang } = useLang();
  const auth = useAuth();
  const [namespace, setNamespace] = useState('shared');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MemoryEntry[] | null>(null);
  const [editing, setEditing] = useState<{ namespace: string; key: string; value: string; version?: number } | null>(null);
  const entries = useResource(() => fetchMemory(namespace), [namespace], { refreshOn: eventTypeIn(['memory.']) });
  const action = useAction();

  const list = results ?? entries.data ?? [];
  return (
    <div className="page-stack">
      <PageHeader
        title={tr('Bộ nhớ chung', 'Shared Memory')}
        lead={tr(
          'Tri thức dùng chung giữa các agent và giữa Claude Code, Codex, Antigravity. Không phải nơi lưu toàn bộ hội thoại; chuỗi trông như secret được tự che.',
          'Knowledge shared between agents and across Claude Code, Codex and Antigravity. Not a full conversation log; secret-looking strings are redacted automatically.'
        )}
      />
      {action.error && <ErrorNote error={action.error} />}
      <Panel>
        <div className="toolbar">
          <label className="search-box">
            Namespace
            <input value={namespace} onChange={(e) => setNamespace(e.target.value)} placeholder="shared | project:default | agent:seo" />
          </label>
          <label className="search-box">
            <Search size={14} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr('Tìm trong bộ nhớ dự án…', 'Search project memory…')} />
          </label>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void action.run('search', () => searchMemory(query, 'default')).then((r) => r && setResults(r))}>
            {tr('Tìm', 'Search')}
          </button>
          {results && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setResults(null)}>
              {tr('Xóa kết quả', 'Clear results')}
            </button>
          )}
          {auth.canWrite && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing({ namespace, key: '', value: '' })}>
              {tr('Thêm mục', 'Add entry')}
            </button>
          )}
        </div>
      </Panel>
      {editing && (
        <Panel title={editing.version ? tr('Sửa mục', 'Edit entry') : tr('Mục mới', 'New entry')}>
          <div className="form-grid">
            <Field label="Namespace">
              <input value={editing.namespace} onChange={(e) => setEditing({ ...editing, namespace: e.target.value })} disabled={Boolean(editing.version)} />
            </Field>
            <Field label="Key">
              <input value={editing.key} onChange={(e) => setEditing({ ...editing, key: e.target.value })} disabled={Boolean(editing.version)} />
            </Field>
          </div>
          <Field label={tr('Nội dung', 'Value')}>
            <textarea rows={6} value={editing.value} onChange={(e) => setEditing({ ...editing, value: e.target.value })} />
          </Field>
          <div className="card-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                void action.run('save', () => putMemory(editing.namespace, editing.key, editing.value, editing.version)).then((r) => {
                  if (r) {
                    setEditing(null);
                    entries.reload();
                  }
                })
              }
            >
              {tr('Lưu', 'Save')}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>
              {tr('Hủy', 'Cancel')}
            </button>
          </div>
        </Panel>
      )}
      <ResourceView resource={entries}>
        {() =>
          list.length ? (
            <div className="memory-list">
              {list.map((e) => (
                <Panel
                  key={`${e.namespace}/${e.key}`}
                  title={e.key}
                  subtitle={`${e.namespace} · v${e.version} · ${e.author} · ${formatDateTime(e.updatedAt, lang)}`}
                  actions={
                    auth.canWrite && (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing({ namespace: e.namespace, key: e.key, value: e.value, version: e.version })}>
                        {tr('Sửa', 'Edit')}
                      </button>
                    )
                  }
                >
                  <pre className="memory-value">{e.value}</pre>
                </Panel>
              ))}
            </div>
          ) : (
            <EmptyState title={tr('Chưa có mục nào', 'No entries')} />
          )
        }
      </ResourceView>
    </div>
  );
}
