import { useState } from 'react';
import { Play, QrCode, Square, Trash2 } from 'lucide-react';
import { createPairingCode, fetchDevices, revokeDevice } from '../../api/auth';
import { sendJson } from '../../api/client';
import { cloudflareAction, createCloudflareProfile, deleteCloudflareProfile, fetchCloudflareLogs, fetchRemoteStatus, qrPath, setLanEnabled, setTailscaleServe } from '../../api/runtime';
import type { PairingCode, Role } from '../../api/types';
import { useAuth } from '../auth/authContext';
import { useLang, useTr } from '../../i18n/context';
import { formatDateTime } from '../../lib/format';
import { useAction, useResource } from '../../lib/hooks';
import { AuthImage, Badge, ErrorNote, Field, KV, PageHeader, Panel, ResourceView } from '../../ui/primitives';

export function RemoteAccessScreen() {
  const tr = useTr();
  const { lang } = useLang();
  const auth = useAuth();
  const status = useResource(fetchRemoteStatus, [], { intervalMs: 30_000 });
  const devices = useResource(fetchDevices, [], { enabled: auth.isOwner });
  const action = useAction();
  const [pairing, setPairing] = useState<PairingCode | null>(null);
  const [pairRole, setPairRole] = useState<Role>('operator');
  const [baseUrl, setBaseUrl] = useState('');
  const [logs, setLogs] = useState<{ id: string; lines: string[] } | null>(null);
  const [cf, setCf] = useState({ name: '', hostname: '', localPort: 3001, tunnelToken: '', accessProtected: false });

  const run = (key: string, fn: () => Promise<unknown>) => void action.run(key, fn).then(() => status.reload());

  return (
    <div className="page-stack">
      <PageHeader
        title={tr('Truy cập từ xa', 'Remote Access')}
        lead={tr(
          'Máy host chạy agent, slicing và lưu trữ; điện thoại/tablet/máy khác chỉ điều khiển qua trình duyệt (PWA). Mặc định chỉ máy host truy cập được.',
          'The host runs agents, slicing and storage; phones, tablets and other computers only control it from a browser (PWA). By default only the host itself can connect.'
        )}
      />
      {action.error && <ErrorNote error={action.error} />}
      {!auth.isOwner && <p className="muted">{tr('Chỉ Owner thay đổi được cấu hình truy cập từ xa.', 'Only the Owner can change remote access.')}</p>}
      <ResourceView resource={status}>
        {(s) => (
          <>
            <Panel title="LAN" subtitle={tr('HTTP không mã hóa trong mạng nội bộ. Ưu tiên Tailscale khi có thể.', 'Unencrypted HTTP on the local network. Prefer Tailscale when possible.')}>
              <KV
                items={[
                  [tr('Đang lắng nghe', 'Listening on'), `${s.bind.host}:${s.bind.port}`],
                  [tr('Địa chỉ LAN', 'LAN URLs'), s.lanUrls.join(' · ') || '—'],
                ]}
              />
              {auth.isOwner && (
                <button type="button" className="btn btn-secondary btn-sm" disabled={action.busy !== null} onClick={() => run('lan', () => setLanEnabled(!s.bind.lanEnabled))}>
                  {s.bind.lanEnabled ? tr('Tắt LAN', 'Disable LAN') : tr('Bật LAN', 'Enable LAN')}
                </button>
              )}
            </Panel>

            <Panel title="Tailscale" subtitle={tr('Riêng tư trong tailnet của bạn, có HTTPS. DoToApp không bao giờ bật Funnel.', 'Private to your tailnet, with HTTPS. DoToApp never enables Funnel.')}>
              <KV
                items={[
                  [tr('Trạng thái', 'Status'), s.tailscale.detail],
                  [tr('Phiên bản', 'Version'), s.tailscale.version ?? '—'],
                  ['IP', s.tailscale.ips.join(', ') || '—'],
                  ['MagicDNS', s.tailscale.magicDns ?? '—'],
                  ['Serve', s.tailscale.serveUrl ?? tr('tắt', 'off')],
                ]}
              />
              {auth.isOwner && s.tailscale.installed && s.tailscale.loggedIn && (
                <button type="button" className="btn btn-secondary btn-sm" disabled={action.busy !== null} onClick={() => run('ts', () => setTailscaleServe(!s.tailscale.serveUrl))}>
                  {s.tailscale.serveUrl ? tr('Tắt Tailscale Serve', 'Disable Tailscale Serve') : tr('Bật Tailscale Serve', 'Enable Tailscale Serve')}
                </button>
              )}
            </Panel>

            <Panel title="Cloudflare Tunnel" subtitle={s.cloudflared.detail}>
              <p className="small muted">
                {tr(
                  'Tạo tunnel và hostname trên Cloudflare Zero Trust, bật Cloudflare Access cho hostname, rồi dán token tunnel vào đây (lưu trong kho secret của hệ điều hành).',
                  'Create the tunnel and hostname in Cloudflare Zero Trust, protect the hostname with Cloudflare Access, then paste the tunnel token here (stored in the OS secret store).'
                )}
              </p>
              {s.cloudflared.profiles.map((p) => (
                <div key={p.id} className="row-between list-row">
                  <div>
                    <strong>{p.name}</strong> <span className="small">{p.hostname} → :{p.localPort}</span>
                    {p.lastError && <div className="small text-danger">{p.lastError}</div>}
                  </div>
                  <div className="card-actions">
                    <Badge tone={p.running ? 'profit' : 'neutral'}>{p.running ? tr('đang chạy', 'running') : tr('dừng', 'stopped')}</Badge>
                    {auth.isOwner && (
                      <>
                        <button type="button" className="btn btn-ghost btn-sm" aria-label="start-stop" onClick={() => run(p.id, () => cloudflareAction(p.id, p.running ? 'stop' : 'start'))}>
                          {p.running ? <Square size={13} /> : <Play size={13} />}
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void fetchCloudflareLogs(p.id).then((lines) => setLogs({ id: p.id, lines }))}>
                          Logs
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" aria-label="delete" onClick={() => window.confirm(tr('Xóa profile tunnel?', 'Delete tunnel profile?')) && run(p.id, () => deleteCloudflareProfile(p.id))}>
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
              {logs && <pre className="log-box">{logs.lines.join('\n') || tr('Chưa có log', 'No logs')}</pre>}
              {auth.isOwner && s.cloudflared.installed && (
                <div className="form-grid">
                  <Field label={tr('Tên', 'Name')}>
                    <input value={cf.name} onChange={(e) => setCf({ ...cf, name: e.target.value })} />
                  </Field>
                  <Field label="Hostname">
                    <input value={cf.hostname} onChange={(e) => setCf({ ...cf, hostname: e.target.value })} placeholder="doto.example.com" />
                  </Field>
                  <Field label={tr('Cổng cục bộ', 'Local port')}>
                    <input type="number" value={cf.localPort} onChange={(e) => setCf({ ...cf, localPort: Number(e.target.value) })} />
                  </Field>
                  <Field label="Tunnel token">
                    <input type="password" autoComplete="off" value={cf.tunnelToken} onChange={(e) => setCf({ ...cf, tunnelToken: e.target.value })} />
                  </Field>
                  <label className="checkbox-row">
                    <input type="checkbox" checked={cf.accessProtected} onChange={(e) => setCf({ ...cf, accessProtected: e.target.checked })} />
                    {tr('Hostname đã được bảo vệ bằng Cloudflare Access', 'Hostname is protected by Cloudflare Access')}
                  </label>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={!cf.name || !cf.hostname || action.busy !== null}
                    onClick={() => run('cf', () => createCloudflareProfile(cf)) }
                  >
                    {tr('Thêm profile', 'Add profile')}
                  </button>
                </div>
              )}
            </Panel>

            {auth.isOwner && (
              <Panel title={tr('Ghép thiết bị', 'Pair a device')} subtitle={tr('Mã dùng một lần, hết hạn sau 10 phút.', 'One-time code, expires in 10 minutes.')}>
                <div className="form-grid">
                  <Field label={tr('Vai trò', 'Role')}>
                    <select value={pairRole} onChange={(e) => setPairRole(e.target.value as Role)}>
                      <option value="operator">Operator</option>
                      <option value="viewer">Viewer</option>
                    </select>
                  </Field>
                  <Field label={tr('Địa chỉ thiết bị sẽ mở', 'Address the device will open')} hint={tr('Để trống = địa chỉ hiện tại', 'Empty = current address')}>
                    <select value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)}>
                      <option value="">{window.location.origin}</option>
                      {[s.tailscale.serveUrl, ...s.lanUrls].filter((u): u is string => Boolean(u)).map((u) => (
                        <option key={u}>{u}</option>
                      ))}
                    </select>
                  </Field>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    void action
                      .run('pair', () => createPairingCodeWithBase(pairRole, baseUrl))
                      .then((code) => {
                        if (code) setPairing(code);
                      })
                  }
                >
                  <QrCode size={13} /> {tr('Tạo mã ghép', 'Create pairing code')}
                </button>
                {pairing && (
                  <div className="pair-box">
                    <AuthImage path={qrPath(pairing.pairUrl)} alt="QR" className="qr-image" />
                    <div>
                      <div className="pair-code">{pairing.code}</div>
                      <p className="small">{pairing.pairUrl}</p>
                      <p className="small muted">
                        {tr('Hết hạn', 'Expires')} {formatDateTime(pairing.expiresAt, lang)}
                      </p>
                    </div>
                  </div>
                )}
              </Panel>
            )}
          </>
        )}
      </ResourceView>

      {auth.isOwner && (
        <Panel title={tr('Thiết bị đã ghép', 'Paired devices')}>
          <ResourceView resource={devices}>
            {(list) => (
              <div className="table-scroll">
                <table className="clean-table compact">
                  <thead>
                    <tr>
                      <th>{tr('Thiết bị', 'Device')}</th>
                      <th>{tr('Vai trò', 'Role')}</th>
                      <th>{tr('Ghép lúc', 'Paired')}</th>
                      <th>{tr('Lần cuối', 'Last seen')}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((d) => (
                      <tr key={d.id}>
                        <td>
                          {d.name}
                          <div className="small muted">{d.username}</div>
                        </td>
                        <td>{d.role}</td>
                        <td>{formatDateTime(d.pairedAt, lang)}</td>
                        <td>{formatDateTime(d.lastSeenAt, lang)}</td>
                        <td>
                          {d.revokedAt ? (
                            <Badge>{tr('đã thu hồi', 'revoked')}</Badge>
                          ) : (
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void action.run(d.id, () => revokeDevice(d.id)).then(() => devices.reload())}>
                              {tr('Thu hồi', 'Revoke')}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </ResourceView>
        </Panel>
      )}
    </div>
  );
}

function createPairingCodeWithBase(role: Role, baseUrl: string): Promise<PairingCode> {
  if (!baseUrl) return createPairingCode(role);
  return sendJson<PairingCode>('/api/auth/pairing-codes', 'POST', { role, baseUrl });
}
