import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { createUser, fetchUsers } from '../../api/auth';
import { requestJson, sendJson } from '../../api/client';
import { fetchPerformance, fetchProviders, saveProviderConfig, savePerformance } from '../../api/runtime';
import type { PerformanceMode, ProviderEntry, Role } from '../../api/types';
import { useAuth } from '../auth/authContext';
import { useLang, useTr } from '../../i18n/context';
import { useAction, useResource } from '../../lib/hooks';
import { setThemePref, useThemePref, type ThemePref } from '../../lib/theme';
import { Badge, ErrorNote, Field, KV, PageHeader, Panel, ResourceView } from '../../ui/primitives';

function ProviderConfigCard({ entry, onSaved }: { entry: ProviderEntry; onSaved: () => void }) {
  const tr = useTr();
  const auth = useAuth();
  const action = useAction();
  const [exe, setExe] = useState(entry.config.executable ?? '');
  const [models, setModels] = useState((entry.config.models ?? []).join(', '));
  const [headless, setHeadless] = useState((entry.config.headlessArgs ?? []).join(' '));
  const st = entry.status;
  return (
    <Panel
      title={st?.name ?? entry.id}
      actions={st ? <Badge tone={st.installed ? (st.authenticated === 'yes' ? 'profit' : 'amber') : 'neutral'}>{st.installed ? st.version ?? tr('đã cài', 'installed') : tr('chưa cài', 'not installed')}</Badge> : null}
    >
      {action.error && <ErrorNote error={action.error} />}
      {st && (
        <KV
          items={[
            [tr('Executable', 'Executable'), st.executable ?? '—'],
            [tr('Đăng nhập', 'Auth'), st.authDetail],
            [tr('Model', 'Models'), entry.models ? `${entry.models.state} · ${entry.models.items.map((m) => m.id).join(', ') || entry.models.detail || '—'}` : '—'],
            ['Effort', entry.efforts ? `${entry.efforts.state} · ${entry.efforts.items.join(', ') || '—'}` : '—'],
            [tr('Năng lực', 'Capabilities'), st.capabilities.map((c) => `${c.name}: ${c.state}`).join(' · ')],
          ]}
        />
      )}
      {auth.isOwner && (
        <>
          <div className="form-grid">
            <Field label={tr('Đường dẫn executable tùy chỉnh', 'Custom executable path')} hint={tr('Để trống = tìm trong PATH', 'Empty = search PATH')}>
              <input value={exe} onChange={(e) => setExe(e.target.value)} />
            </Field>
            <Field label={tr('Model khai báo (phân tách dấu phẩy)', 'Declared models (comma-separated)')} hint={tr('Dùng khi CLI không liệt kê được model', 'Used when the CLI cannot list models')}>
              <input value={models} onChange={(e) => setModels(e.target.value)} />
            </Field>
            {entry.id === 'antigravity' && (
              <Field label={tr('Tham số chế độ headless', 'Headless arguments')} hint={tr('Theo tài liệu chính thức của bản CLI đang cài; prompt gửi qua stdin; {model} được thay bằng model.', 'From the official docs of your installed CLI; prompt is sent on stdin; {model} is replaced.')}>
                <input value={headless} onChange={(e) => setHeadless(e.target.value)} />
              </Field>
            )}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={action.busy !== null}
            onClick={() =>
              void action
                .run('save', () =>
                  saveProviderConfig(entry.id, {
                    executable: exe.trim(),
                    models: models.split(',').map((m) => m.trim()).filter(Boolean),
                    ...(entry.id === 'antigravity' ? { headlessArgs: headless.split(/\s+/).filter(Boolean) } : {}),
                  })
                )
                .then((r) => r && onSaved())
            }
          >
            {tr('Lưu & kiểm tra lại', 'Save & re-check')}
          </button>
        </>
      )}
    </Panel>
  );
}

export function SettingsScreen() {
  const tr = useTr();
  const { lang, setLang } = useLang();
  const theme = useThemePref();
  const auth = useAuth();
  const action = useAction();
  const perf = useResource(fetchPerformance, [], { enabled: auth.isOwner });
  const providers = useResource(() => fetchProviders(false), []);
  const host = useResource(() => requestJson<{ keepRunningOnClose: boolean }>('/api/settings/host'), [], { enabled: auth.isOwner });
  const users = useResource(fetchUsers, [], { enabled: auth.isOwner });
  const [newUser, setNewUser] = useState({ username: '', password: '', role: 'operator' as Role });

  return (
    <div className="page-stack">
      <PageHeader title={tr('Cài đặt', 'Settings')} />
      {action.error && <ErrorNote error={action.error} />}
      <Panel title={tr('Giao diện', 'Appearance')}>
        <div className="form-grid">
          <Field label={tr('Chủ đề', 'Theme')}>
            <select value={theme} onChange={(e) => setThemePref(e.target.value as ThemePref)} data-testid="theme-select">
              <option value="system">{tr('Theo hệ thống', 'System')}</option>
              <option value="light">{tr('Sáng', 'Light')}</option>
              <option value="dark">{tr('Tối', 'Dark')}</option>
            </select>
          </Field>
          <Field label={tr('Ngôn ngữ', 'Language')} hint={tr('Một số màn hình cũ chỉ có tiếng Việt.', 'Some legacy screens are Vietnamese only.')}>
            <select value={lang} onChange={(e) => setLang(e.target.value as 'vi' | 'en')} data-testid="lang-select">
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </select>
          </Field>
        </div>
      </Panel>

      {auth.isOwner && (
        <Panel title={tr('Hiệu năng', 'Performance')} subtitle={tr('Giới hạn số agent chạy song song theo phần cứng thật để máy không thiếu RAM.', 'Limits parallel agents by real hardware so the host does not run out of RAM.')}>
          <ResourceView resource={perf}>
            {(p) => (
              <div className="mode-picker">
                {p.modes.map((m) => (
                  <button
                    key={m.mode}
                    type="button"
                    className={`mode-option ${p.current.mode === m.mode ? 'selected' : ''}`}
                    onClick={() => void action.run('perf', () => savePerformance(m.mode as PerformanceMode)).then(() => perf.reload())}
                  >
                    <strong>{m.mode === 'light' ? 'Light' : m.mode === 'max' ? 'Maximum' : 'Balanced'}</strong>
                    <span className="small">
                      {m.globalConcurrency} {tr('task song song', 'parallel tasks')} · {m.providerConcurrency}/provider · RAM ≤ {Math.round(m.memoryCeiling * 100)}%
                    </span>
                  </button>
                ))}
              </div>
            )}
          </ResourceView>
        </Panel>
      )}

      {auth.isOwner && (
        <Panel title={tr('Máy host (desktop)', 'Host (desktop)')}>
          <ResourceView resource={host}>
            {(h) => (
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={h.keepRunningOnClose}
                  onChange={(e) => void action.run('host', () => sendJson('/api/settings/host', 'PUT', { keepRunningOnClose: e.target.checked })).then(() => host.reload())}
                />
                {tr(
                  'Giữ host chạy khi đóng cửa sổ (agent và truy cập từ xa tiếp tục; mở lại hoặc thoát từ biểu tượng khay hệ thống)',
                  'Keep the host running when the window closes (agents and remote access continue; reopen or quit from the tray icon)'
                )}
              </label>
            )}
          </ResourceView>
        </Panel>
      )}

      <Panel
        title="AI provider"
        subtitle={tr('Dò từ CLI đã cài trên máy host. Không ghi đè cấu hình cá nhân của CLI.', 'Detected from CLIs installed on the host. Your personal CLI config is never overwritten.')}
        actions={
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void action.run('ref', () => fetchProviders(true)).then(() => providers.reload())}>
            <RefreshCw size={13} /> {tr('Dò lại', 'Re-detect')}
          </button>
        }
      >
        <ResourceView resource={providers}>
          {(list) => (
            <div className="usage-grid">
              {list.map((p) => (
                <ProviderConfigCard key={p.id} entry={p} onSaved={providers.reload} />
              ))}
            </div>
          )}
        </ResourceView>
      </Panel>

      {auth.isOwner && (
        <Panel title={tr('Người dùng', 'Users')}>
          <ResourceView resource={users}>
            {(list) => (
              <ul className="plain-list">
                {list.map((u) => (
                  <li key={u.username} className="row-between">
                    <span>{u.username}</span>
                    <Badge>{u.role}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </ResourceView>
          <div className="form-grid">
            <Field label={tr('Tên đăng nhập', 'Username')}>
              <input value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} autoComplete="off" />
            </Field>
            <Field label={tr('Mật khẩu (≥ 10 ký tự)', 'Password (≥ 10 chars)')}>
              <input type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} autoComplete="new-password" />
            </Field>
            <Field label={tr('Vai trò', 'Role')}>
              <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value as Role })}>
                <option value="operator">Operator</option>
                <option value="viewer">Viewer</option>
                <option value="owner">Owner</option>
              </select>
            </Field>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!newUser.username || newUser.password.length < 10}
            onClick={() =>
              void action.run('user', () => createUser(newUser.username, newUser.password, newUser.role)).then((r) => {
                if (r !== undefined) {
                  setNewUser({ username: '', password: '', role: 'operator' });
                  users.reload();
                }
              })
            }
          >
            {tr('Thêm người dùng', 'Add user')}
          </button>
        </Panel>
      )}
    </div>
  );
}
