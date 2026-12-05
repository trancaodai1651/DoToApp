import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { eventTypeIn } from '../../api/events';
import { fetchUsage, refreshUsage, saveThresholds } from '../../api/runtime';
import type { ProviderUsage, UsageOverview, UsageThresholds } from '../../api/types';
import { useAuth } from '../auth/authContext';
import { useLang, useTr } from '../../i18n/context';
import { formatCountdown, formatDateTime, formatNumber } from '../../lib/format';
import { useAction, useNow, useResource } from '../../lib/hooks';
import { Badge, ErrorNote, Field, KV, Meter, PageHeader, Panel, ResourceView } from '../../ui/primitives';
import type { Tone } from '../../ui/status';

const DECISION_TONE: Record<string, Tone> = { ok: 'profit', warn: 'amber', restrict: 'amber', stop: 'danger' };
const NAMES: Record<string, string> = { claude_code: 'Claude Code', codex: 'OpenAI Codex', antigravity: 'Google Antigravity' };

function ProviderCard({ usage, thresholds }: { usage: ProviderUsage; thresholds: UsageThresholds }) {
  const tr = useTr();
  const { lang } = useLang();
  const now = useNow(1000);
  const accuracyLabel =
    usage.accuracy === 'official'
      ? tr('Quota chính thức từ provider', 'Official provider quota')
      : usage.accuracy === 'local_tokens'
        ? tr('Chỉ có token đếm cục bộ (không phải % quota)', 'Local token counts only (not quota %)')
        : tr('Không có dữ liệu', 'Not available');
  return (
    <Panel
      title={NAMES[usage.provider] ?? usage.provider}
      subtitle={`${usage.state} · ${usage.source}`}
      actions={<Badge tone={DECISION_TONE[usage.decision] ?? 'neutral'}>{usage.decision}</Badge>}
    >
      <KV
        items={[
          [tr('Độ chính xác', 'Accuracy'), accuracyLabel],
          [tr('Tài khoản', 'Account'), usage.accountHint ?? '—'],
          [tr('Gói', 'Plan'), usage.plan ?? '—'],
          [tr('Cập nhật', 'Updated'), formatDateTime(usage.updatedAt, lang)],
        ]}
      />
      {usage.rateLimitedUntil && (
        <p className="text-danger small">
          {tr('Provider báo hết quota; dừng giao việc mới tới', 'Provider reported quota exhausted; new tasks paused until')} {formatDateTime(usage.rateLimitedUntil, lang)} (
          {formatCountdown(usage.rateLimitedUntil, now)})
        </p>
      )}
      {usage.windows.length ? (
        <div className="usage-windows">
          {usage.windows.map((w) => (
            <div key={w.window}>
              <div className="row-between small">
                <strong>{w.window}</strong>
                <span>
                  {w.usedPercent === null ? '—' : `${formatNumber(w.usedPercent, lang, 1)}%`}
                  {w.resetsAt && ` · reset ${formatCountdown(w.resetsAt, now) ?? formatDateTime(w.resetsAt, lang)}`}
                </span>
              </div>
              <Meter value={w.usedPercent} tone={w.usedPercent !== null && w.usedPercent >= thresholds.restrict ? 'danger' : w.usedPercent !== null && w.usedPercent >= thresholds.warn ? 'amber' : 'accent'} />
            </div>
          ))}
        </div>
      ) : (
        <p className="small muted">{usage.detail ?? tr('Provider không cung cấp cửa sổ quota (5 giờ/tuần): Not Available.', 'No quota windows from this provider (5h/week): Not Available.')}</p>
      )}
      {usage.tokens.length > 0 && (
        <div className="table-scroll">
          <table className="clean-table compact">
            <thead>
              <tr>
                <th>{tr('Cửa sổ', 'Window')}</th>
                <th>Input</th>
                <th>Output</th>
                <th>Cached</th>
                <th>Model</th>
              </tr>
            </thead>
            <tbody>
              {usage.tokens.map((tk) => (
                <tr key={tk.window}>
                  <td>{tk.window}</td>
                  <td>{formatNumber(tk.inputTokens, lang)}</td>
                  <td>{formatNumber(tk.outputTokens, lang)}</td>
                  <td>{formatNumber(tk.cachedTokens, lang)}</td>
                  <td className="small">{Object.keys(tk.byModel).join(', ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function LocalTable({ title, rows }: { title: string; rows: UsageOverview['byAgent'] }) {
  const { lang } = useLang();
  const tr = useTr();
  return (
    <Panel title={title} subtitle={tr('Token do DoToApp ghi nhận từ kết quả task (7 ngày)', 'Tokens recorded by DoToApp from task results (7 days)')}>
      {rows.length ? (
        <div className="table-scroll">
          <table className="clean-table compact">
            <thead>
              <tr>
                <th>{tr('Tên', 'Name')}</th>
                <th>Provider</th>
                <th>Task</th>
                <th>Input</th>
                <th>Output</th>
                <th>Cached</th>
                <th>USD</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.key}-${r.provider}`}>
                  <td>{r.key}</td>
                  <td>{r.provider ?? 'builtin'}</td>
                  <td>{r.tasks}</td>
                  <td>{formatNumber(r.inputTokens, lang)}</td>
                  <td>{formatNumber(r.outputTokens, lang)}</td>
                  <td>{formatNumber(r.cachedTokens, lang)}</td>
                  <td>{r.costUsd ? r.costUsd.toFixed(3) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted small">{tr('Chưa có dữ liệu.', 'No data yet.')}</p>
      )}
    </Panel>
  );
}

function ThresholdEditor({ value, onSaved }: { value: UsageThresholds; onSaved: () => void }) {
  const tr = useTr();
  const action = useAction();
  const [t, setT] = useState(value);
  return (
    <Panel title={tr('Ngưỡng điều phối', 'Routing thresholds')} subtitle={tr('Chỉ áp dụng khi có quota chính thức.', 'Applied only to official quota data.')}>
      {action.error && <ErrorNote error={action.error} />}
      <div className="form-grid">
        <Field label={tr('Cảnh báo (%)', 'Warn (%)')}>
          <input type="number" value={t.warn} onChange={(e) => setT({ ...t, warn: Number(e.target.value) })} />
        </Field>
        <Field label={tr('Hạn chế task mới (%)', 'Restrict new tasks (%)')}>
          <input type="number" value={t.restrict} onChange={(e) => setT({ ...t, restrict: Number(e.target.value) })} />
        </Field>
        <Field label={tr('Dừng task mới (%)', 'Stop new tasks (%)')}>
          <input type="number" value={t.stop} onChange={(e) => setT({ ...t, stop: Number(e.target.value) })} />
        </Field>
      </div>
      <button type="button" className="btn btn-primary btn-sm" disabled={action.busy !== null} onClick={() => void action.run('save', () => saveThresholds(t)).then((r) => r && onSaved())}>
        {tr('Lưu ngưỡng', 'Save thresholds')}
      </button>
    </Panel>
  );
}

export function AiUsageScreen() {
  const tr = useTr();
  const auth = useAuth();
  const usage = useResource(fetchUsage, [], { refreshOn: eventTypeIn(['usage.']), intervalMs: 60_000 });
  const action = useAction();
  return (
    <div className="page-stack">
      <PageHeader
        title="AI Usage"
        lead={tr(
          'Quota tài khoản chỉ lấy từ nguồn chính thức của provider. Token đếm cục bộ được hiển thị riêng, không quy đổi thành %.',
          'Account quota comes only from official provider sources. Local token counts are shown separately and never converted to %.'
        )}
        actions={
          auth.canWrite && (
            <button type="button" className="btn btn-secondary btn-sm" disabled={action.busy !== null} onClick={() => void action.run('refresh', refreshUsage).then(usage.reload)}>
              <RefreshCw size={13} /> {tr('Làm mới', 'Refresh')}
            </button>
          )
        }
      />
      {action.error && <ErrorNote error={action.error} />}
      <ResourceView resource={usage}>
        {(data) => (
          <>
            <div className="usage-grid">
              {data.providers.map((p) => (
                <ProviderCard key={p.provider} usage={p} thresholds={data.thresholds} />
              ))}
            </div>
            <LocalTable title={tr('Theo agent', 'By agent')} rows={data.byAgent} />
            <LocalTable title={tr('Theo dự án', 'By project')} rows={data.byProject} />
            {auth.canWrite && <ThresholdEditor value={data.thresholds} onSaved={usage.reload} />}
          </>
        )}
      </ResourceView>
    </div>
  );
}
