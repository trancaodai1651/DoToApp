import { useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, LayoutGrid } from 'lucide-react';
import { eventTypeIn } from '../../api/events';
import { fetchBackupStatus, fetchGithubActions, fetchProviders, fetchRemoteStatus, fetchRuntimeOverview, fetchSystem, fetchUsage } from '../../api/runtime';
import { navigate } from '../../app/route';
import { useLang, useTr } from '../../i18n/context';
import { formatCountdown, formatDateTime } from '../../lib/format';
import { useNow, useResource } from '../../lib/hooks';
import { readStored, writeStored } from '../../lib/storage';
import { Badge, PageHeader, Panel, ResourceView } from '../../ui/primitives';
import { HardwareWidget, RuntimeWidget } from '../system/SystemMonitor';

type WidgetId = 'runtime' | 'hardware' | 'providers' | 'usage' | 'remote' | 'backup' | 'build';
const DEFAULT: { id: WidgetId; visible: boolean }[] = ['runtime', 'hardware', 'providers', 'usage', 'remote', 'backup', 'build'].map((id) => ({ id: id as WidgetId, visible: true }));
const KEY = 'doto.home.layout';

function Runtime() {
  const rt = useResource(fetchRuntimeOverview, [], { refreshOn: eventTypeIn(['task.status', 'approval.']), intervalMs: 15_000 });
  return <ResourceView resource={rt}>{(d) => <RuntimeWidget rt={d} />}</ResourceView>;
}

function Hardware() {
  const sys = useResource(fetchSystem, [], { intervalMs: 5000 });
  return <ResourceView resource={sys}>{(s) => <HardwareWidget snap={s} />}</ResourceView>;
}

function Providers() {
  const tr = useTr();
  const p = useResource(() => fetchProviders(false), [], { intervalMs: 60_000 });
  return (
    <ResourceView resource={p}>
      {(list) => (
        <ul className="plain-list">
          {list.map((e) => (
            <li key={e.id} className="row-between">
              <span>{e.status?.name ?? e.id}</span>
              <span>
                {!e.status ? (
                  <Badge>{tr('đang kiểm tra', 'checking')}</Badge>
                ) : e.status.installed ? (
                  <Badge tone={e.status.authenticated === 'yes' ? 'profit' : 'amber'}>
                    {e.status.version ?? tr('đã cài', 'installed')} · {e.status.authenticated === 'yes' ? tr('đã đăng nhập', 'signed in') : e.status.authenticated === 'no' ? tr('chưa đăng nhập', 'signed out') : '?'}
                  </Badge>
                ) : (
                  <Badge>{tr('chưa cài', 'not installed')}</Badge>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </ResourceView>
  );
}

function Usage() {
  const tr = useTr();
  const now = useNow(1000);
  const u = useResource(fetchUsage, [], { refreshOn: eventTypeIn(['usage.']), intervalMs: 60_000 });
  return (
    <ResourceView resource={u}>
      {(d) => (
        <ul className="plain-list">
          {d.providers.map((p) => {
            const w = p.windows.find((x) => x.window === '5h') ?? p.windows[0];
            return (
              <li key={p.provider} className="row-between">
                <span>{p.provider}</span>
                <span className="small">
                  {w && w.usedPercent !== null ? `${w.window} ${w.usedPercent.toFixed(0)}%${w.resetsAt ? ` · reset ${formatCountdown(w.resetsAt, now)}` : ''}` : tr('Not Available', 'Not Available')} <Badge tone={p.decision === 'ok' ? 'profit' : p.decision === 'stop' ? 'danger' : 'amber'}>{p.decision}</Badge>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </ResourceView>
  );
}

function Remote() {
  const tr = useTr();
  const r = useResource(fetchRemoteStatus, [], { intervalMs: 60_000 });
  return (
    <ResourceView resource={r}>
      {(d) => (
        <ul className="plain-list small">
          <li>LAN: {d.bind.lanEnabled ? d.lanUrls.join(', ') || tr('bật', 'on') : tr('tắt (chỉ máy host)', 'off (host only)')}</li>
          <li>Tailscale: {!d.tailscale.installed ? tr('chưa cài', 'not installed') : d.tailscale.serveUrl ?? (d.tailscale.loggedIn ? tr('đã kết nối, chưa Serve', 'connected, Serve off') : tr('chưa đăng nhập', 'signed out'))}</li>
          <li>Cloudflare: {!d.cloudflared.installed ? tr('chưa cài', 'not installed') : `${d.cloudflared.profiles.filter((p) => p.running).length}/${d.cloudflared.profiles.length} tunnel`}</li>
        </ul>
      )}
    </ResourceView>
  );
}

function Backup() {
  const tr = useTr();
  const { lang } = useLang();
  const b = useResource(fetchBackupStatus, [], { refreshOn: eventTypeIn(['task.status']) });
  return (
    <ResourceView resource={b}>
      {(d) => (
        <p className="small">
          {d.destination ?? tr('Chưa cấu hình thư mục backup', 'Backup folder not configured')}
          <br />
          {d.lastRun ? `${d.lastRun.ok ? '✅' : '⚠'} ${formatDateTime(d.lastRun.at, lang)} ${d.lastRun.sha?.slice(0, 10) ?? ''}` : tr('Chưa backup lần nào', 'No backup yet')}
        </p>
      )}
    </ResourceView>
  );
}

function Build() {
  const tr = useTr();
  const a = useResource(fetchGithubActions, [], { intervalMs: 120_000 });
  return (
    <ResourceView resource={a}>
      {(d) =>
        d.state !== 'supported' ? (
          <p className="small muted">{d.detail ?? tr('Không khả dụng', 'Not available')}</p>
        ) : (
          <ul className="plain-list small">
            {d.runs.slice(0, 4).map((r) => (
              <li key={r.id} className="row-between">
                <a href={r.url} target="_blank" rel="noreferrer">
                  {r.name} · {r.branch}
                </a>
                <Badge tone={r.conclusion === 'success' ? 'profit' : r.conclusion === 'failure' ? 'danger' : 'info'}>{r.conclusion ?? r.status}</Badge>
              </li>
            ))}
          </ul>
        )
      }
    </ResourceView>
  );
}

export function HomeOverview() {
  const tr = useTr();
  const [layout, setLayout] = useState(() => {
    const stored = readStored<{ id: WidgetId; visible: boolean }[]>(KEY, DEFAULT);
    const known = stored.filter((w) => DEFAULT.some((d) => d.id === w.id));
    return [...known, ...DEFAULT.filter((d) => !known.some((k) => k.id === d.id))];
  });
  const [editing, setEditing] = useState(false);
  const save = (next: typeof layout) => {
    setLayout(next);
    writeStored(KEY, next);
  };
  const move = (i: number, d: -1 | 1) => {
    const next = [...layout];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    save(next);
  };
  const widgets: Record<WidgetId, { title: string; body: ReactNode; link?: Parameters<typeof navigate>[0] }> = {
    runtime: { title: tr('Agent & task', 'Agents & tasks'), body: <Runtime />, link: 'task_manager' },
    hardware: { title: tr('Tài nguyên máy host', 'Host resources'), body: <Hardware />, link: 'system_monitor' },
    providers: { title: 'AI provider', body: <Providers />, link: 'settings' },
    usage: { title: 'AI usage', body: <Usage />, link: 'ai_usage' },
    remote: { title: tr('Truy cập từ xa', 'Remote access'), body: <Remote />, link: 'remote_access' },
    backup: { title: 'Backup', body: <Backup />, link: 'backup' },
    build: { title: 'Build & Release', body: <Build />, link: 'github_manager' },
  };
  return (
    <div className="page-stack">
      <PageHeader
        title={tr('Tổng quan', 'Overview')}
        lead={tr('Trạng thái thời gian thực của máy host, agent và kết nối.', 'Live status of the host, agents and connections.')}
        actions={
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing((e) => !e)}>
            <LayoutGrid size={13} /> {editing ? tr('Xong', 'Done') : tr('Tùy chỉnh', 'Customize')}
          </button>
        }
      />
      <div className="widget-grid">
        {layout.map((w, i) =>
          !w.visible && !editing ? null : (
            <Panel
              key={w.id}
              className={w.visible ? '' : 'widget-hidden'}
              title={widgets[w.id].title}
              actions={
                editing ? (
                  <span className="card-actions">
                    <button type="button" className="btn btn-ghost btn-sm" aria-label="up" onClick={() => move(i, -1)}>
                      <ArrowUp size={13} />
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" aria-label="down" onClick={() => move(i, 1)}>
                      <ArrowDown size={13} />
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" aria-label="toggle" onClick={() => save(layout.map((x) => (x.id === w.id ? { ...x, visible: !x.visible } : x)))}>
                      {w.visible ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </span>
                ) : (
                  widgets[w.id].link && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate(widgets[w.id].link!)}>
                      {tr('Chi tiết', 'Details')}
                    </button>
                  )
                )
              }
            >
              {w.visible ? widgets[w.id].body : <p className="muted small">{tr('Đang ẩn', 'Hidden')}</p>}
            </Panel>
          )
        )}
      </div>
    </div>
  );
}
