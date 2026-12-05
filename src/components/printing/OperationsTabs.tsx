import { useState } from 'react';
import type {
  DeviceAdapterInfo,
  GcodeValidationReport,
  PrinterTargetId,
  PrintingProjectSummary,
  SliceJobInfo,
  SlicerStatus,
} from '../../../shared/printing/types';
import { printingApi } from '../../api/printing';
import { KIND_LABEL, errorText, formatBytes } from './format';

const JOB_LABEL: Record<SliceJobInfo['status'], string> = {
  running: 'Đang chạy',
  succeeded: 'Xong',
  failed: 'Lỗi',
  cancelled: 'Đã huỷ',
  timeout: 'Quá thời gian',
};

export function CalibrationTab() {
  return (
    <section className="surface-panel">
      <header className="surface-header">
        <div>
          <h2 className="surface-title">Hiệu chuẩn</h2>
          <p className="surface-subtitle">Trạng thái: planned — chưa triển khai.</p>
        </div>
        <span className="badge badge-neutral">planned</span>
      </header>
      <p className="field-hint">
        Mọi preset và profile hiện là “chưa hiệu chuẩn” (calibrated: false). Các bài hiệu chuẩn (flow ratio, pressure advance, nhiệt độ,
        bù lệch đầu in T0–T3) cần in mẫu thử trên máy thật và nhập kết quả đo — sẽ được thêm khi có máy để kiểm thử.
      </p>
    </section>
  );
}

interface DeviceTabProps {
  slicer: SlicerStatus | null;
  adapters: DeviceAdapterInfo[];
  outputs: string[];
  projectId: string | null;
  busy: boolean;
  onRefreshSlicer: () => void;
  onSlice: (convertedFile: string) => void;
}

export function DeviceTab({ slicer, adapters, outputs, projectId, busy, onRefreshSlicer, onSlice }: DeviceTabProps) {
  const converted = outputs.filter((o) => o.startsWith('converted-') && o.endsWith('.3mf'));
  const [file, setFile] = useState('');
  const canSlice = slicer?.status === 'available' && projectId && (file || converted[converted.length - 1]);
  return (
    <div className="page-stack">
      <section className="surface-panel">
        <header className="surface-header">
          <div>
            <h2 className="surface-title">Slicer sidecar (BambuStudio {slicer?.upstream.tag ?? ''})</h2>
            <p className="surface-subtitle">{slicer ? slicer.executablePath ?? 'Chưa tìm thấy executable' : 'Đang kiểm tra…'}</p>
          </div>
          {slicer && (
            <span className={slicer.status === 'available' ? 'badge badge-profit' : slicer.status === 'unavailable' ? 'badge badge-terracotta' : 'badge badge-amber'}>
              {slicer.status}
            </span>
          )}
        </header>
        {slicer && (
          <ul className="printing-issue-list">
            {slicer.guidance.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        )}
        <div className="printing-actionbar">
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={onRefreshSlicer}>
            Kiểm tra lại
          </button>
          <select className="select-box" value={file} onChange={(e) => setFile(e.target.value)} disabled={converted.length === 0}>
            <option value="">{converted.length ? `Mới nhất: ${converted[converted.length - 1]}` : 'Chưa có file đã chuyển đổi'}</option>
            {converted.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-primary btn-sm" disabled={busy || !canSlice} onClick={() => onSlice(file || converted[converted.length - 1])}>
            Slice cho máy đích
          </button>
        </div>
        {slicer && slicer.searched.length > 0 && <p className="printing-source">Đã tìm: {slicer.searched.join(' · ')}</p>}
      </section>

      {adapters.map((a) => (
        <section key={a.id} className="surface-panel">
          <header className="surface-header">
            <div>
              <h2 className="surface-title">{a.displayName}</h2>
              <p className="surface-subtitle">Chưa kết nối — không có thao tác thật nào được gửi tới máy.</p>
            </div>
            <span className="badge badge-neutral">not_connected</span>
          </header>
          <div className="clean-table-wrap">
            <table className="clean-table">
              <thead>
                <tr>
                  <th>Thao tác</th>
                  <th>Trạng thái</th>
                  <th>Cần phê duyệt</th>
                  <th>Lý do</th>
                </tr>
              </thead>
              <tbody>
                {a.capabilities.map((c) => (
                  <tr key={c.action}>
                    <td className="mono">{c.action}</td>
                    <td>
                      <span className="badge badge-neutral">{c.status}</span>
                    </td>
                    <td>{c.requiresApproval ? 'Có' : 'Không'}</td>
                    <td className="field-hint">{c.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {a.documentation.map((d) => (
            <p key={d} className="field-hint">
              {d}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}

interface QueueTabProps {
  jobs: SliceJobInfo[];
  targetId: PrinterTargetId;
  busy: boolean;
  onCancel: (jobId: string) => void;
  onRefresh: () => void;
}

export function QueueTab({ jobs, targetId, busy, onCancel, onRefresh }: QueueTabProps) {
  const [gcode, setGcode] = useState('');
  const [maxNozzle, setMaxNozzle] = useState('');
  const [report, setReport] = useState<GcodeValidationReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const validate = async () => {
    setError(null);
    try {
      setReport(await printingApi.validateGcode(gcode, targetId, { maxNozzleTemp: maxNozzle ? Number(maxNozzle) : undefined }));
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <div className="page-stack">
      <section className="surface-panel">
        <header className="surface-header">
          <div>
            <h2 className="surface-title">Hàng đợi in</h2>
            <p className="surface-subtitle">Gửi lệnh in tới máy: planned (chưa có giao thức được xác minh). Bên dưới là các job slice thật trên máy này.</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={onRefresh}>
            Làm mới
          </button>
        </header>
        {jobs.length === 0 ? (
          <p className="field-hint">Chưa có job slice nào.</p>
        ) : (
          <ul className="event-list">
            {jobs.map((j) => (
              <li key={j.jobId}>
                <strong>{JOB_LABEL[j.status]}</strong> · bắt đầu {new Date(j.startedAt).toLocaleString('vi-VN')}
                {j.exitMeaning && ` · ${j.exitMeaning}`}
                {j.outputFiles.length > 0 && ` · ${j.outputFiles.join(', ')}`}
                {j.status === 'running' && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onCancel(j.jobId)}>
                    Huỷ
                  </button>
                )}
                {j.logTail && <pre className="printing-value">{j.logTail.slice(-600)}</pre>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="surface-panel">
        <header className="surface-header">
          <div>
            <h2 className="surface-title">Kiểm tra G-code trước khi in</h2>
            <p className="surface-subtitle">Kiểm tra tĩnh: vùng in, nhiệt độ, chuỗi đổi đầu in T0–T3, lệnh nguy hiểm/lạ. Không gửi gì tới máy.</p>
          </div>
        </header>
        <textarea className="textarea-box printing-textarea" placeholder="Dán G-code…" value={gcode} onChange={(e) => setGcode(e.target.value)} />
        <div className="printing-actionbar">
          <label className="field-group">
            <span className="field-label">Giới hạn nhiệt đầu phun do bạn nhập (°C, tuỳ chọn)</span>
            <input className="input-box mono" type="number" min={0} value={maxNozzle} onChange={(e) => setMaxNozzle(e.target.value)} />
          </label>
          <button type="button" className="btn btn-primary btn-sm" disabled={!gcode.trim()} onClick={() => void validate()}>
            Kiểm tra
          </button>
        </div>
        {error && <p className="field-hint">{error}</p>}
        {report && (
          <div>
            <p>
              Kết quả:{' '}
              <span className={report.status === 'pass' ? 'badge badge-profit' : report.status === 'warning' ? 'badge badge-amber' : 'badge badge-terracotta'}>
                {report.status}
              </span>{' '}
              · {report.lineCount} dòng · đổi đầu in: {report.toolSequence.map((t) => `T${t}`).join(' → ') || 'không có'} · nhiệt tối đa{' '}
              {report.maxNozzleTempSeen ?? '—'} °C
            </p>
            <ul className="printing-issue-list">
              {report.issues.map((i, idx) => (
                <li key={`${i.code}-${idx}`}>
                  [{i.severity}] {i.line > 0 ? `dòng ${i.line}: ` : ''}
                  {i.message}
                </li>
              ))}
            </ul>
            <p className="field-hint">{report.note}</p>
          </div>
        )}
      </section>
    </div>
  );
}

interface HistoryTabProps {
  projects: PrintingProjectSummary[];
  onOpen: (projectId: string) => void;
}

export function HistoryTab({ projects, onOpen }: HistoryTabProps) {
  if (projects.length === 0) return <div className="printing-empty">Chưa có dự án nào.</div>;
  return (
    <section className="surface-panel">
      <header className="surface-header">
        <h2 className="surface-title">Lịch sử dự án</h2>
      </header>
      <div className="clean-table-wrap">
        <table className="clean-table">
          <thead>
            <tr>
              <th>File</th>
              <th>Loại</th>
              <th>Thời điểm</th>
              <th>Kích thước</th>
              <th>Kết quả</th>
            </tr>
          </thead>
          <tbody>
            {projects.map((p) => (
              <tr key={p.id}>
                <td>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpen(p.id)}>
                    {p.fileName}
                  </button>
                  <div className="printing-source">SHA-256 {p.sha256.slice(0, 16)}…</div>
                </td>
                <td>{KIND_LABEL[p.kind]}</td>
                <td>{new Date(p.createdAt).toLocaleString('vi-VN')}</td>
                <td className="mono">{formatBytes(p.sizeBytes)}</td>
                <td>
                  {p.outputs.length === 0
                    ? '—'
                    : p.outputs.map((o) => (
                        <div key={o}>
                          <a href={printingApi.outputUrl(p.id, o)} download={o}>
                            {o}
                          </a>
                        </div>
                      ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
