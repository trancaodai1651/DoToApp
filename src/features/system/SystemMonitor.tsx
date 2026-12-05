import { eventTypeIn } from '../../api/events';
import { fetchRuntimeOverview, fetchSystem } from '../../api/runtime';
import type { RuntimeOverview, SystemSnapshot } from '../../api/types';
import { useLang, useTr } from '../../i18n/context';
import { formatDuration, formatNumber } from '../../lib/format';
import { useResource } from '../../lib/hooks';
import { KV, Meter, PageHeader, Panel, ResourceView } from '../../ui/primitives';
import { percentTone } from '../../ui/status';

/** Khối phần cứng dùng lại ở Tổng quan và Giám sát hệ thống. GPU/VRAM không đọc được thì ghi rõ. */
export function HardwareWidget({ snap }: { snap: SystemSnapshot }) {
  const tr = useTr();
  const { lang } = useLang();
  const diskUsed = snap.disk.totalGb && snap.disk.freeGb !== null ? ((snap.disk.totalGb - snap.disk.freeGb) / snap.disk.totalGb) * 100 : null;
  return (
    <div className="hw-grid">
      <div>
        <div className="row-between small">
          <strong>CPU</strong>
          <span>{snap.cpu.usagePercent}%</span>
        </div>
        <Meter value={snap.cpu.usagePercent} tone={percentTone(snap.cpu.usagePercent)} />
        <p className="small muted">
          {snap.cpu.model} · {snap.cpu.cores} {tr('lõi', 'cores')}
        </p>
      </div>
      <div>
        <div className="row-between small">
          <strong>RAM</strong>
          <span>{snap.memory.usedPercent}%</span>
        </div>
        <Meter value={snap.memory.usedPercent} tone={percentTone(snap.memory.usedPercent, 80, 92)} />
        <p className="small muted">
          {formatNumber(snap.memory.totalMb - snap.memory.freeMb, lang)} / {formatNumber(snap.memory.totalMb, lang)} MB
        </p>
      </div>
      <div>
        <div className="row-between small">
          <strong>{tr('Ổ đĩa', 'Disk')}</strong>
          <span>{snap.disk.freeGb === null ? tr('Không khả dụng', 'Not available') : `${snap.disk.freeGb} GB ${tr('trống', 'free')}`}</span>
        </div>
        <Meter value={diskUsed} tone={percentTone(diskUsed, 80, 92)} />
        <p className="small muted">{snap.disk.path}</p>
      </div>
      <div>
        <strong className="small">GPU / VRAM</strong>
        {snap.gpu.devices.length ? (
          snap.gpu.devices.map((g) => (
            <p key={g.name} className="small">
              {g.name} ·{' '}
              {g.unifiedMemory
                ? tr(`Bộ nhớ hợp nhất (${formatNumber(snap.memory.totalMb, lang)} MB dùng chung)`, `Unified memory (${formatNumber(snap.memory.totalMb, lang)} MB shared)`)
                : g.vramMb === null
                  ? tr('VRAM không khả dụng', 'VRAM not available')
                  : `${formatNumber(g.vramMb, lang)} MB VRAM`}
            </p>
          ))
        ) : (
          <p className="small muted">{tr('Không khả dụng trên hệ điều hành này', 'Not available on this OS')}</p>
        )}
        <p className="small muted">{tr('Nguồn', 'Source')}: {snap.gpu.source}</p>
      </div>
    </div>
  );
}

export function RuntimeWidget({ rt }: { rt: RuntimeOverview }) {
  const tr = useTr();
  const c = rt.counts;
  const n = (k: keyof RuntimeOverview['counts']) => c[k] ?? 0;
  return (
    <div className="stat-row">
      <div className="stat">
        <span className="stat-value">{rt.running.length}</span>
        <span className="stat-label">{tr('Đang chạy', 'Running')}</span>
      </div>
      <div className="stat">
        <span className="stat-value">{n('QUEUED') + n('RETRYING')}</span>
        <span className="stat-label">{tr('Đang chờ', 'Queued')}</span>
      </div>
      <div className="stat">
        <span className="stat-value">{n('WAITING_APPROVAL') + n('WAITING_QUOTA') + n('WAITING_RESOURCE')}</span>
        <span className="stat-label">{tr('Chờ duyệt/quota/tài nguyên', 'Waiting approval/quota/resource')}</span>
      </div>
      <div className="stat">
        <span className="stat-value">{n('COMPLETED')}</span>
        <span className="stat-label">{tr('Hoàn thành', 'Completed')}</span>
      </div>
      <div className="stat">
        <span className="stat-value">{n('FAILED') + n('BLOCKED')}</span>
        <span className="stat-label">{tr('Lỗi/bị chặn', 'Failed/blocked')}</span>
      </div>
      <div className="stat">
        <span className="stat-value">{rt.pendingApprovals}</span>
        <span className="stat-label">{tr('Phê duyệt chờ', 'Pending approvals')}</span>
      </div>
    </div>
  );
}

export function SystemMonitor() {
  const tr = useTr();
  const sys = useResource(fetchSystem, [], { intervalMs: 5000 });
  const rt = useResource(fetchRuntimeOverview, [], { refreshOn: eventTypeIn(['task.status']), intervalMs: 10_000 });
  return (
    <div className="page-stack">
      <PageHeader title={tr('Giám sát hệ thống', 'System Monitor')} lead={tr('Tài nguyên máy host và runtime agent, làm mới mỗi 5 giây.', 'Host resources and agent runtime, refreshed every 5 seconds.')} />
      <Panel title={tr('Phần cứng', 'Hardware')}>
        <ResourceView resource={sys}>
          {(snap) => (
            <>
              <HardwareWidget snap={snap} />
              <KV
                items={[
                  [tr('Hệ điều hành', 'OS'), `${snap.os.platform} ${snap.os.release} (${snap.os.arch})${snap.os.appleSilicon ? ' · Apple Silicon' : ''}`],
                  ['Host', snap.os.hostname],
                  [tr('Thời gian chạy', 'Uptime'), formatDuration(snap.uptimeSec)],
                  [tr('Mạng', 'Network'), snap.network.interfaces.filter((i) => !i.internal).map((i) => `${i.name} ${i.address}`).join(' · ') || '—'],
                  [tr('Lưu lượng mạng', 'Network throughput'), tr('Không khả dụng', 'Not available')],
                ]}
              />
            </>
          )}
        </ResourceView>
      </Panel>
      <Panel title="Runtime">
        <ResourceView resource={rt}>
          {(data) => (
            <>
              <RuntimeWidget rt={data} />
              <KV
                items={[
                  [tr('Chế độ hiệu năng', 'Performance mode'), `${data.limits.mode} · ${data.limits.globalConcurrency} ${tr('task song song', 'parallel tasks')} · ${data.limits.providerConcurrency}/provider`],
                  [tr('Khóa tài nguyên', 'Resource locks'), data.locks.map((l) => `${l.resource} → ${l.owner}`).join(' · ') || '—'],
                ]}
              />
              {data.running.length > 0 && (
                <div className="table-scroll">
                  <table className="clean-table compact">
                    <thead>
                      <tr>
                        <th>Task</th>
                        <th>Agent</th>
                        <th>Provider</th>
                        <th>PID</th>
                        <th>{tr('Bước', 'Step')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.running.map((r) => (
                        <tr key={r.taskId}>
                          <td className="mono small">{r.taskId}</td>
                          <td>{r.agentId}</td>
                          <td>{r.provider ?? 'builtin'}</td>
                          <td>{r.pid ?? '—'}</td>
                          <td>{r.step ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </ResourceView>
      </Panel>
    </div>
  );
}
