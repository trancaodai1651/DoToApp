import { useRef, type ChangeEvent } from 'react';
import { Upload } from 'lucide-react';
import type { PrintingProjectSummary, ThreeMfAnalysis } from '../../../shared/printing/types';
import { KIND_LABEL, formatBytes } from './format';

interface PrepareTabProps {
  live: boolean;
  busy: boolean;
  projects: PrintingProjectSummary[];
  projectId: string | null;
  analysis: ThreeMfAnalysis | null;
  onUpload: (file: File) => void;
  onSelect: (projectId: string) => void;
}

const yes = (b: boolean) => (b ? 'Có' : 'Không');

export function PrepareTab({ live, busy, projects, projectId, analysis, onUpload, onSelect }: PrepareTabProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUpload(file);
    e.target.value = '';
  };

  return (
    <div className="page-stack">
      <section className="surface-panel">
        <header className="surface-header">
          <div>
            <h2 className="surface-title">Mở file</h2>
            <p className="surface-subtitle">
              Hỗ trợ .3mf (Bambu Studio, OrcaSlicer, 3MF chuẩn, 3MF đã slice), .stl, .obj — tối đa 200 MB. File gốc không bao giờ bị ghi đè.
            </p>
          </div>
        </header>
        <div className="printing-actionbar">
          <input ref={inputRef} type="file" accept=".3mf,.stl,.obj" hidden onChange={handleFile} />
          <button type="button" className="btn btn-primary" disabled={!live || busy} onClick={() => inputRef.current?.click()}>
            <Upload size={14} /> Chọn file
          </button>
          <label className="field-group">
            <span className="field-label">Hoặc mở dự án đã tải</span>
            <select className="select-box" value={projectId ?? ''} disabled={!live || busy || projects.length === 0} onChange={(e) => e.target.value && onSelect(e.target.value)}>
              <option value="">— Chọn dự án —</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fileName} · {new Date(p.createdAt).toLocaleString('vi-VN')}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {analysis && (
        <>
          <section className="surface-panel">
            <header className="surface-header">
              <div>
                <h2 className="surface-title">Phân loại: {KIND_LABEL[analysis.kind]}</h2>
                <p className="surface-subtitle">{analysis.kindReasons.join(' · ')}</p>
              </div>
              {analysis.kind === 'sliced_gcode_3mf' && <span className="badge badge-amber">Phải slice lại cho máy đích</span>}
            </header>
            <div className="printing-grid-2">
              <dl className="printing-kv">
                <dt>Ứng dụng tạo file</dt>
                <dd>{analysis.application ?? 'không có'}</dd>
                <dt>Máy nguồn</dt>
                <dd>{analysis.sourceMachine.printerModel ?? 'không khai báo'}</dd>
                <dt>Vùng in máy nguồn</dt>
                <dd className="mono">
                  {analysis.sourceMachine.printableArea?.join(' ') ?? '—'} · cao {analysis.sourceMachine.printableHeight ?? '—'}
                </dd>
                <dt>Object / volume / modifier</dt>
                <dd>
                  {analysis.totals.objects} / {analysis.totals.volumes} / {analysis.totals.modifiers}
                </dd>
                <dt>Đỉnh / tam giác</dt>
                <dd className="mono">
                  {analysis.totals.vertices.toLocaleString('vi-VN')} / {analysis.totals.triangles.toLocaleString('vi-VN')}
                </dd>
                <dt>Hash hình học</dt>
                <dd className="printing-source">{analysis.geometryHash}</dd>
              </dl>
              <dl className="printing-kv">
                <dt>Plate</dt>
                <dd>{analysis.plates.length}</dd>
                <dt>Sơn màu / support / seam</dt>
                <dd>
                  {yes(analysis.paint.color)} / {yes(analysis.paint.support)} / {yes(analysis.paint.seam)}
                </dd>
                <dt>Layer range / layer biến thiên</dt>
                <dd>
                  {yes(analysis.layerConfigRangesPresent)} / {yes(analysis.layerHeightProfilePresent)}
                </dd>
                <dt>Ảnh thu nhỏ</dt>
                <dd>{analysis.thumbnails.length}</dd>
                <dt>G-code trong gói</dt>
                <dd>{analysis.gcodeEntries.length > 0 ? analysis.gcodeEntries.join(', ') : 'Không'}</dd>
                <dt>Entry lạ (được giữ nguyên)</dt>
                <dd>{analysis.unknownEntries.length > 0 ? analysis.unknownEntries.join(', ') : 'Không'}</dd>
              </dl>
            </div>
            {analysis.warnings.length > 0 && (
              <ul className="printing-issue-list">
                {analysis.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
          </section>

          <section className="surface-panel">
            <header className="surface-header">
              <h2 className="surface-title">Object</h2>
            </header>
            <div className="clean-table-wrap">
              <table className="clean-table">
                <thead>
                  <tr>
                    <th>Tên</th>
                    <th>Vị trí (mm)</th>
                    <th>Xoay (°)</th>
                    <th>Tỉ lệ</th>
                    <th>Volume</th>
                    <th>Tam giác</th>
                    <th>Filament</th>
                    <th>Thiết lập riêng</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.objects.map((o) => {
                    const t = o.buildTransforms[0];
                    return (
                      <tr key={o.id}>
                        <td>
                          <strong>{o.name ?? `#${o.id}`}</strong>
                          {o.paint.color && <span className="badge badge-info">sơn màu</span>}
                        </td>
                        <td className="mono">{t ? t.translation.join(', ') : '—'}</td>
                        <td className="mono">{t ? t.rotationDeg.join(', ') : '—'}</td>
                        <td className="mono">{t ? t.scale.join(', ') : '—'}</td>
                        <td>{o.volumes.map((v) => v.subtype).join(', ')}</td>
                        <td className="mono">{o.mesh.triangleCount.toLocaleString('vi-VN')}</td>
                        <td className="mono">{o.extruder ?? '—'}</td>
                        <td className="mono">{Object.keys(o.settings).length > 0 ? Object.entries(o.settings).map(([k, v]) => `${k}=${v}`).join('; ') : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="surface-panel">
            <header className="surface-header">
              <h2 className="surface-title">Plate & filament</h2>
            </header>
            <div className="printing-grid-2">
              <ul className="event-list">
                {analysis.plates.map((p) => (
                  <li key={p.index}>
                    <strong>Plate {p.index}</strong> {p.name ? `· ${p.name}` : ''} · {p.objectIds.length} object · {p.instanceCount} instance
                    {p.gcodeFile && <span className="badge badge-amber">G-code máy nguồn</span>}
                  </li>
                ))}
              </ul>
              <ul className="event-list">
                {analysis.filaments.length === 0 && <li>File không khai báo filament.</li>}
                {analysis.filaments.map((f) => (
                  <li key={f.index}>
                    <span className="printing-swatch" style={{ background: f.color ?? 'transparent' }} />
                    <strong>Filament {f.index}</strong> · {f.type ?? '?'} · {f.color ?? '?'}
                    {f.usedGrams !== null && <span className="field-hint"> · {f.usedGrams} g (theo slice_info của máy nguồn)</span>}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </>
      )}
      {!analysis && <div className="printing-empty">Chưa mở dự án nào.</div>}
      {projects.length > 0 && !analysis && <p className="field-hint">Có {projects.length} dự án trong lịch sử ({formatBytes(projects.reduce((s, p) => s + p.sizeBytes, 0))}).</p>}
    </div>
  );
}
