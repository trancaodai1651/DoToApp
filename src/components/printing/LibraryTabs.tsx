import { useState, type FormEvent } from 'react';
import type { CostBreakdown, PrinterTargetId, PrintPreset } from '../../../shared/printing/types';
import { printingApi } from '../../api/printing';
import { errorText } from './format';

const COST_FIELDS: { key: string; label: string; step?: string }[] = [
  { key: 'printHours', label: 'Thời gian in (giờ)', step: '0.1' },
  { key: 'powerWatts', label: 'Công suất trung bình (W)' },
  { key: 'electricityPricePerKwh', label: 'Giá điện (đ/kWh)' },
  { key: 'machinePrice', label: 'Giá máy (đ)' },
  { key: 'machineLifetimeHours', label: 'Tuổi thọ máy (giờ)' },
  { key: 'maintenancePerHour', label: 'Bảo trì (đ/giờ)' },
  { key: 'laborHours', label: 'Giờ công', step: '0.1' },
  { key: 'laborRatePerHour', label: 'Đơn giá nhân công (đ/giờ)' },
  { key: 'failureRatePercent', label: 'Dự phòng in hỏng (%)' },
  { key: 'marginPercent', label: 'Biên lợi nhuận (%)' },
];

const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

export function CostTab() {
  const [values, setValues] = useState<Record<string, string>>({});
  const [filaments, setFilaments] = useState([{ label: 'Filament 1', grams: '', pricePerKg: '' }]);
  const [result, setResult] = useState<CostBreakdown | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const num = (v: string | undefined) => (v === undefined || v === '' ? 0 : Number(v));
      setResult(
        await printingApi.cost({
          currency: 'VND',
          filaments: filaments.map((f) => ({ label: f.label, grams: num(f.grams), pricePerKg: num(f.pricePerKg) })),
          printHours: num(values.printHours),
          powerWatts: num(values.powerWatts),
          electricityPricePerKwh: num(values.electricityPricePerKwh),
          machinePrice: num(values.machinePrice),
          machineLifetimeHours: num(values.machineLifetimeHours),
          maintenancePerHour: num(values.maintenancePerHour),
          laborHours: num(values.laborHours),
          laborRatePerHour: num(values.laborRatePerHour),
          failureRatePercent: num(values.failureRatePercent),
          marginPercent: num(values.marginPercent),
        })
      );
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <section className="surface-panel">
      <header className="surface-header">
        <div>
          <h2 className="surface-title">Tính giá thành in</h2>
          <p className="surface-subtitle">Công thức tất định: filament + điện + hao mòn máy + bảo trì + nhân công + dự phòng hỏng, cộng biên lợi nhuận. Tự nhập số liệu thực tế.</p>
        </div>
      </header>
      <form className="form-grid" onSubmit={(e) => void submit(e)}>
        {filaments.map((f, i) => (
          <div key={i} className="inline-row" style={{ gridColumn: '1 / -1' }}>
            <input className="input-box" value={f.label} onChange={(e) => setFilaments((l) => l.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} />
            <input className="input-box mono" type="number" min={0} step="0.1" placeholder="gram" value={f.grams} onChange={(e) => setFilaments((l) => l.map((x, k) => (k === i ? { ...x, grams: e.target.value } : x)))} />
            <input className="input-box mono" type="number" min={0} placeholder="đ/kg" value={f.pricePerKg} onChange={(e) => setFilaments((l) => l.map((x, k) => (k === i ? { ...x, pricePerKg: e.target.value } : x)))} />
          </div>
        ))}
        <div className="inline-row" style={{ gridColumn: '1 / -1' }}>
          <button type="button" className="btn btn-secondary btn-sm" disabled={filaments.length >= 4} onClick={() => setFilaments((l) => [...l, { label: `Filament ${l.length + 1}`, grams: '', pricePerKg: '' }])}>
            Thêm filament
          </button>
        </div>
        {COST_FIELDS.map((f) => (
          <label key={f.key} className="field-group">
            <span className="field-label">{f.label}</span>
            <input className="input-box mono" type="number" min={0} step={f.step ?? '1'} value={values[f.key] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} />
          </label>
        ))}
        <div className="inline-row" style={{ gridColumn: '1 / -1' }}>
          <button type="submit" className="btn btn-primary">
            Tính
          </button>
        </div>
      </form>
      {error && <p className="field-hint">{error}</p>}
      {result && (
        <dl className="printing-kv">
          <dt>Filament</dt>
          <dd>{money(result.filamentCost)}</dd>
          <dt>Điện ({result.energyKwh} kWh)</dt>
          <dd>{money(result.energyCost)}</dd>
          <dt>Hao mòn máy</dt>
          <dd>{money(result.machineWearCost)}</dd>
          <dt>Bảo trì</dt>
          <dd>{money(result.maintenanceCost)}</dd>
          <dt>Nhân công</dt>
          <dd>{money(result.laborCost)}</dd>
          <dt>Dự phòng hỏng</dt>
          <dd>{money(result.failureAllowance)}</dd>
          <dt>Giá vốn</dt>
          <dd>{money(result.subtotal)}</dd>
          <dt>Lợi nhuận</dt>
          <dd>{money(result.margin)}</dd>
          <dt>
            <strong>Giá bán đề xuất</strong>
          </dt>
          <dd>
            <strong>{money(result.price)}</strong>
          </dd>
        </dl>
      )}
    </section>
  );
}

interface PresetTabProps {
  presets: PrintPreset[];
  targetId: PrinterTargetId;
  live: boolean;
  onChanged: () => void;
}

export function PresetTab({ presets, targetId, live, onChanged }: PresetTabProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const list = presets.filter((p) => p.targetId === targetId);

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      setEditing(null);
      onChanged();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const parsed = (p: PrintPreset) =>
    Object.fromEntries(
      Object.entries(p.values).map(([k, v]) => {
        const raw = draft[k] ?? String(v);
        return [k, typeof v === 'number' ? Number(raw) : raw];
      })
    );

  return (
    <div className="page-stack">
      {error && (
        <div className="toast-banner" role="alert">
          {error}
        </div>
      )}
      {list.map((p) => (
        <section key={p.id} className="surface-panel">
          <header className="surface-header">
            <div>
              <h2 className="surface-title">{p.name}</h2>
              <p className="surface-subtitle">
                {p.description} · {p.baseFilamentProfile} · {p.baseProcessProfile}
              </p>
            </div>
            <span className="badge badge-amber">Chưa hiệu chuẩn</span>
          </header>
          <div className="clean-table-wrap">
            <table className="clean-table">
              <thead>
                <tr>
                  <th>Khoá</th>
                  <th>Giá trị</th>
                  <th>Giới hạn có nguồn</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(p.values).map(([k, v]) => {
                  const lim = p.limits[k];
                  return (
                    <tr key={k}>
                      <td className="mono">{k}</td>
                      <td>
                        {editing === p.id ? (
                          <input className="input-box mono" value={draft[k] ?? String(v)} onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))} />
                        ) : (
                          <span className="mono">{String(v)}</span>
                        )}
                      </td>
                      <td className="printing-source">
                        {lim ? `${lim.min ?? '—'} … ${lim.max ?? '—'}${lim.source ? ` · ${lim.source.file.replace('resources/profiles/', '')}` : ''}` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {p.notes.map((n) => (
            <p key={n} className="field-hint">
              {n}
            </p>
          ))}
          <div className="inline-row">
            {editing === p.id ? (
              <>
                <button type="button" className="btn btn-primary btn-sm" disabled={!live} onClick={() => void run(() => printingApi.updatePreset(p.id, { values: parsed(p) }))}>
                  Lưu
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(null)}>
                  Huỷ
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={!live}
                onClick={() => {
                  setDraft({});
                  setEditing(p.id);
                }}
              >
                Sửa
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!live}
              onClick={() =>
                void run(() =>
                  printingApi.createPreset({
                    name: `${p.name} (bản sao)`,
                    material: p.material,
                    description: p.description,
                    targetId: p.targetId,
                    baseFilamentProfile: p.baseFilamentProfile,
                    baseProcessProfile: p.baseProcessProfile,
                    values: p.values,
                  })
                )
              }
            >
              Nhân bản
            </button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={!live} onClick={() => void run(() => printingApi.deletePreset(p.id))}>
              {p.builtIn ? 'Khôi phục mặc định' : 'Xoá'}
            </button>
          </div>
        </section>
      ))}
    </div>
  );
}
