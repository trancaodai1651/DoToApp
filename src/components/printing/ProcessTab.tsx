import { useMemo, useState } from 'react';
import type { SettingAction, SettingClass, SettingDecision, SettingsComparison } from '../../../shared/printing/types';
import { CLASS_LABEL, STATUS_BADGE, STATUS_LABEL, formatSetting, sourceText } from './format';

interface ProcessTabProps {
  comparison: SettingsComparison | null;
  decisions: Record<string, SettingDecision>;
  busy: boolean;
  onDecision: (decision: SettingDecision | null, key: string) => void;
  onRecompute: () => void;
}

const ACTIONS: { action: SettingAction; label: string }[] = [
  { action: 'keep', label: 'Giữ' },
  { action: 'target_default', label: 'Mặc định đích' },
  { action: 'auto', label: 'Tự động' },
  { action: 'override', label: 'Ghi đè' },
];

export function ProcessTab({ comparison, decisions, busy, onDecision, onRecompute }: ProcessTabProps) {
  const [cls, setCls] = useState<SettingClass | 'all'>('all');
  const [onlyChanged, setOnlyChanged] = useState(true);
  const [query, setQuery] = useState('');
  const [overrideDraft, setOverrideDraft] = useState<Record<string, string>>({});

  const rows = useMemo(() => {
    if (!comparison) return [];
    return comparison.rows.filter(
      (r) =>
        (cls === 'all' || r.settingClass === cls) &&
        (!onlyChanged || r.original !== null) &&
        (!query || r.key.includes(query.trim().toLowerCase()))
    );
  }, [comparison, cls, onlyChanged, query]);

  if (!comparison) {
    return <div className="printing-empty">Mở dự án và bấm “Phân tích chuyển đổi” để so sánh thiết lập.</div>;
  }

  return (
    <section className="surface-panel">
      <header className="surface-header">
        <div>
          <h2 className="surface-title">So sánh thiết lập</h2>
          <p className="surface-subtitle">
            A {comparison.counts.A_portable} · B {comparison.counts.B_calibrated} · C {comparison.counts.C_machine} · D{' '}
            {comparison.counts.D_unsupported} khoá. Mọi giá trị luôn bị kẹp theo giới hạn có nguồn của máy đích.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={onRecompute}>
          Áp dụng lựa chọn ({Object.keys(decisions).length})
        </button>
      </header>
      <div className="printing-actionbar">
        <div className="chip-row">
          {(['all', 'A_portable', 'B_calibrated', 'C_machine', 'D_unsupported'] as const).map((c) => (
            <button key={c} type="button" className={`choice-chip ${cls === c ? 'selected' : ''}`} onClick={() => setCls(c)}>
              {c === 'all' ? 'Tất cả' : CLASS_LABEL[c]}
            </button>
          ))}
        </div>
        <label className="field-hint">
          <input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} /> Chỉ khoá có trong file nguồn
        </label>
        <input className="input-box" placeholder="Tìm khoá…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {comparison.warnings.length > 0 && (
        <ul className="printing-issue-list">
          {comparison.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      <div className="printing-table-scroll">
        <table className="clean-table">
          <thead>
            <tr>
              <th>Khoá</th>
              <th>Gốc Bambu</th>
              <th>Đích Flashforge</th>
              <th>Trạng thái</th>
              <th>Cảnh báo</th>
              <th>Hành động</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const decision = decisions[r.key];
              const active = decision?.action ?? r.action;
              return (
                <tr key={r.key}>
                  <td>
                    <span className="mono">{r.key}</span>
                    <div className="field-hint">{CLASS_LABEL[r.settingClass]}</div>
                  </td>
                  <td className="printing-value">{formatSetting(r.original)}</td>
                  <td className="printing-value">
                    {formatSetting(r.target)}
                    {r.targetDefaultSource && <div className="printing-source">{sourceText(r.targetDefaultSource)}</div>}
                  </td>
                  <td>
                    <span className={STATUS_BADGE[r.status]}>{STATUS_LABEL[r.status]}</span>
                  </td>
                  <td className="field-hint">{r.warning ?? ''}</td>
                  <td>
                    <div className="printing-row-actions">
                      {ACTIONS.map((a) => (
                        <button
                          key={a.action}
                          type="button"
                          className={`choice-chip ${active === a.action ? 'selected-accent' : ''}`}
                          disabled={busy || (a.action === 'keep' && r.settingClass === 'D_unsupported')}
                          onClick={() => {
                            if (a.action === 'override') {
                              const raw = overrideDraft[r.key] ?? formatSetting(r.target ?? r.original);
                              const value = Array.isArray(r.target ?? r.original) ? raw.split(',').map((s) => s.trim()) : raw;
                              onDecision({ key: r.key, action: 'override', value }, r.key);
                            } else {
                              onDecision({ key: r.key, action: a.action }, r.key);
                            }
                          }}
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                    {active === 'override' && (
                      <input
                        className="input-box mono"
                        placeholder="Giá trị (mảng: phân tách bằng dấu phẩy)"
                        value={overrideDraft[r.key] ?? (decision?.value !== undefined ? formatSetting(decision.value) : '')}
                        onChange={(e) => setOverrideDraft((d) => ({ ...d, [r.key]: e.target.value }))}
                        onBlur={(e) => {
                          const raw = e.target.value;
                          const value = Array.isArray(r.target ?? r.original) ? raw.split(',').map((s) => s.trim()) : raw;
                          onDecision({ key: r.key, action: 'override', value }, r.key);
                        }}
                      />
                    )}
                    {decision && (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => onDecision(null, r.key)}>
                        Bỏ chọn
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="field-hint">{rows.length} dòng đang hiển thị.</p>
    </section>
  );
}
