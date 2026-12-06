import type { PrinterTarget, ThreeMfAnalysis, ToolMapResult } from '../../../shared/printing/types';
import { sourceText } from './format';

interface ToolMappingTabProps {
  analysis: ThreeMfAnalysis | null;
  toolMap: ToolMapResult | null;
  assignments: Record<number, number>;
  busy: boolean;
  onAssign: (sourceFilament: number, tool: number | null) => void;
  onRecompute: () => void;
}

export function ToolMappingTab({ analysis, toolMap, assignments, busy, onAssign, onRecompute }: ToolMappingTabProps) {
  if (!analysis || !toolMap) {
    return <div className="printing-empty">Mở dự án và bấm “Phân tích chuyển đổi” để ánh xạ đầu in.</div>;
  }
  const tools = Array.from({ length: toolMap.toolheadCount }, (_, i) => i);
  return (
    <div className="page-stack">
      <section className="surface-panel">
        <header className="surface-header">
          <div>
            <h2 className="surface-title">Ánh xạ filament → đầu in T0–T{toolMap.toolheadCount - 1}</h2>
            <p className="surface-subtitle">
              {toolMap.sourceFilamentCount} filament nguồn · {toolMap.toolheadCount} đầu in độc lập. Nhiều hơn {toolMap.toolheadCount} filament: bắt
              buộc gán lại (gộp màu có chủ đích) — hệ thống không tự bỏ màu.
            </p>
          </div>
          <span className={toolMap.status === 'ok' ? 'badge badge-profit' : 'badge badge-terracotta'}>
            {toolMap.status === 'ok' ? 'Hợp lệ' : toolMap.status === 'needs_remap' ? 'Cần gán lại' : 'Lỗi'}
          </span>
        </header>
        <div className="clean-table-wrap">
          <table className="clean-table">
            <thead>
              <tr>
                <th>Filament nguồn</th>
                <th>Màu</th>
                <th>Vật liệu</th>
                <th>Đầu in</th>
              </tr>
            </thead>
            <tbody>
              {toolMap.assignments.map((a) => (
                <tr key={a.sourceFilament}>
                  <td>Filament {a.sourceFilament}</td>
                  <td>
                    <span className="printing-swatch" style={{ background: a.color ?? 'transparent' }} />
                    <span className="mono">{a.color ?? '?'}</span>
                  </td>
                  <td>{a.type ?? '?'}</td>
                  <td>
                    <select
                      className="select-box"
                      value={assignments[a.sourceFilament] ?? (a.tool >= 0 ? a.tool : '')}
                      disabled={busy}
                      onChange={(e) => onAssign(a.sourceFilament, e.target.value === '' ? null : Number(e.target.value))}
                    >
                      <option value="">— Chưa gán —</option>
                      {tools.map((t) => (
                        <option key={t} value={t}>
                          T{t}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="inline-row">
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={onRecompute}>
            Kiểm tra lại ánh xạ
          </button>
        </div>
        {(toolMap.errors.length > 0 || toolMap.warnings.length > 0) && (
          <ul className="printing-issue-list">
            {toolMap.errors.map((e) => (
              <li key={e}>
                <strong>Lỗi:</strong> {e}
              </li>
            ))}
            {toolMap.warnings.map((w) => (
              <li key={w}>Cảnh báo: {w}</li>
            ))}
          </ul>
        )}
        {toolMap.mergedColors.length > 0 && (
          <p className="field-hint">
            Màu bị gộp: {toolMap.mergedColors.map((m) => `T${m.tool}: ${m.colors.join(' + ')}`).join(' · ')}
          </p>
        )}
      </section>
    </div>
  );
}

interface FilamentTabProps {
  target: PrinterTarget | null;
  toolMap: ToolMapResult | null;
  toolProfiles: Record<number, string>;
  busy: boolean;
  onToolProfile: (tool: number, profile: string | null) => void;
}

export function FilamentTab({ target, toolMap, toolProfiles, busy, onToolProfile }: FilamentTabProps) {
  if (!target) return <div className="printing-empty">Chưa tải thông tin máy đích.</div>;
  return (
    <div className="page-stack">
      {toolMap && (
        <section className="surface-panel">
          <header className="surface-header">
            <div>
              <h2 className="surface-title">Profile filament theo đầu in</h2>
              <p className="surface-subtitle">Chọn tự động theo loại vật liệu nguồn (chưa hiệu chuẩn). Có thể đổi thủ công.</p>
            </div>
          </header>
          <div className="clean-table-wrap">
            <table className="clean-table">
              <thead>
                <tr>
                  <th>Đầu in</th>
                  <th>Filament nguồn</th>
                  <th>Profile máy đích</th>
                  <th>Nhiệt in</th>
                  <th>Nhiệt chờ</th>
                </tr>
              </thead>
              <tbody>
                {toolMap.tools.map((t) => (
                  <tr key={t.tool}>
                    <td>
                      <strong>{t.label}</strong>
                    </td>
                    <td>{t.sourceFilaments.length > 0 ? t.sourceFilaments.map((f) => `#${f}`).join(', ') : 'Không dùng'}</td>
                    <td>
                      <select
                        className="select-box"
                        disabled={busy || t.sourceFilaments.length === 0}
                        value={toolProfiles[t.tool] ?? t.targetFilamentProfile ?? ''}
                        onChange={(e) => onToolProfile(t.tool, e.target.value || null)}
                      >
                        <option value="">— Tự động theo vật liệu —</option>
                        {target.filamentProfiles.map((f) => (
                          <option key={f.name} value={f.name}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                      {t.warnings.map((w) => (
                        <div key={w} className="field-hint">
                          {w}
                        </div>
                      ))}
                    </td>
                    <td className="mono">
                      {t.nozzleTemperature.value ?? '—'}
                      <div className="printing-source">{t.nozzleTemperature.value !== null ? sourceText(t.nozzleTemperature.source) : t.nozzleTemperature.warning}</div>
                    </td>
                    <td className="mono">
                      {t.standbyTemperature.value ?? '—'}
                      <div className="printing-source">{t.standbyTemperature.warning}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="surface-panel">
        <header className="surface-header">
          <h2 className="surface-title">Profile filament có nguồn cho {target.displayName}</h2>
        </header>
        <div className="clean-table-wrap">
          <table className="clean-table">
            <thead>
              <tr>
                <th>Profile</th>
                <th>Vật liệu</th>
                <th>Nhiệt in (dải)</th>
                <th>Lưu lượng tối đa</th>
                <th>Nhiệt bàn</th>
                <th>Nguồn</th>
              </tr>
            </thead>
            <tbody>
              {target.filamentProfiles.map((f) => (
                <tr key={f.name}>
                  <td>{f.name}</td>
                  <td>{f.materialType ?? '—'}</td>
                  <td className="mono">
                    {f.nozzleTemperature.value ?? '—'} ({f.nozzleTemperatureRangeLow.value ?? '?'}–{f.nozzleTemperatureRangeHigh.value ?? '?'}) °C
                  </td>
                  <td className="mono">{f.maxVolumetricSpeed.value ?? '—'} mm³/s</td>
                  <td className="mono">{f.texturedPlateTemp.value ?? '—'} °C</td>
                  <td className="printing-source">{f.sourceChain.map((s) => s.file.replace('resources/profiles/', '')).join(' → ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

interface PrinterTabProps {
  target: PrinterTarget | null;
}

export function PrinterTab({ target }: PrinterTabProps) {
  if (!target) return <div className="printing-empty">Chưa tải thông tin máy đích.</div>;
  const a = target.printableArea.value;
  const rows: [string, string, typeof target.printableHeight.source, string | null][] = [
    ['Profile máy', target.machineProfileName, null, null],
    ['Profile process', target.processProfileName, null, null],
    ['Số đầu in độc lập', String(target.toolheadCount.value ?? '—'), target.toolheadCount.source, target.toolheadCount.warning],
    ['Vùng in', a ? `${a.minX},${a.minY} → ${a.maxX},${a.maxY} mm` : '—', target.printableArea.source, target.printableArea.warning],
    ['Chiều cao in', `${target.printableHeight.value ?? '—'} mm`, target.printableHeight.source, target.printableHeight.warning],
    ['Đầu phun', `${target.nozzleDiameter.value ?? '—'} mm · ${target.nozzleType.value ?? '—'}`, target.nozzleDiameter.source, null],
    ['Tốc độ tối đa X / Y / Z', `${target.maxSpeedX.value ?? '—'} / ${target.maxSpeedY.value ?? '—'} / ${target.maxSpeedZ.value ?? '—'} mm/s`, target.maxSpeedX.source, null],
    ['Gia tốc tối đa (đùn / di chuyển)', `${target.maxAccelExtruding.value ?? '—'} / ${target.maxAccelTravel.value ?? '—'} mm/s²`, target.maxAccelExtruding.source, null],
    ['Layer height', `${target.minLayerHeight.value ?? '—'} – ${target.maxLayerHeight.value ?? '—'} mm`, target.minLayerHeight.source, null],
    ['G-code flavor', target.gcodeFlavor.value ?? '—', target.gcodeFlavor.source, null],
    ['Điều khiển nhiệt buồng in', target.chamberTemperatureControl.value === null ? '—' : target.chamberTemperatureControl.value ? 'Có' : 'Không', target.chamberTemperatureControl.source, null],
    ['Lọc khí', target.airFiltration.value === null ? '—' : target.airFiltration.value ? 'Có' : 'Không', target.airFiltration.source, null],
    ['Chênh nhiệt chờ (ooze prevention)', `${target.standbyTemperatureDelta.value ?? '—'} °C`, target.standbyTemperatureDelta.source, null],
    ['Nhiệt đầu phun tối đa (phần cứng)', '—', null, target.maxNozzleTemperature.warning],
    ['Nhiệt bàn tối đa', '—', null, target.maxBedTemperature.warning],
  ];
  return (
    <section className="surface-panel">
      <header className="surface-header">
        <div>
          <h2 className="surface-title">{target.displayName}</h2>
          <p className="surface-subtitle">
            Thông số lấy nguyên từ profile chính thức của hãng ({target.printableArea.source ? `${target.printableArea.source.project} @ ${target.printableArea.source.commit.slice(0, 7)}` : 'không có nguồn'}). Không có nguồn → để trống.
          </p>
        </div>
      </header>
      <div className="clean-table-wrap">
        <table className="clean-table">
          <thead>
            <tr>
              <th>Thông số</th>
              <th>Giá trị</th>
              <th>Nguồn / ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, value, source, warning]) => (
              <tr key={label}>
                <td>{label}</td>
                <td className="mono">{value}</td>
                <td className="printing-source">{warning ?? (source ? sourceText(source) : '')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
