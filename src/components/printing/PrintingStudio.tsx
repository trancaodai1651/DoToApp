import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileDown, Printer, RefreshCw } from 'lucide-react';
import type {
  CompatibilityReport,
  DeviceAdapterInfo,
  PrinterTarget,
  PrinterTargetId,
  PrinterTargetSummary,
  PrintingProjectSummary,
  PrintPreset,
  SettingDecision,
  SettingsComparison,
  SliceJobInfo,
  SlicerStatus,
  ThreeMfAnalysis,
  ToolMapResult,
} from '../../../shared/printing/types';
import { printingApi, type ConversionInput, type PreviewResponse } from '../../api/printing';
import { errorText } from './format';
import { CostTab, PresetTab } from './LibraryTabs';
import { MeshPreview } from './MeshPreview';
import { CalibrationTab, DeviceTab, HistoryTab, QueueTab } from './OperationsTabs';
import { PrepareTab } from './PrepareTab';
import { ProcessTab } from './ProcessTab';
import { FilamentTab, PrinterTab, ToolMappingTab } from './ToolTabs';
import './printing.css';

type TabId =
  | 'prepare'
  | 'preview'
  | 'printer'
  | 'process'
  | 'filament'
  | 'toolmap'
  | 'calibration'
  | 'device'
  | 'queue'
  | 'history'
  | 'cost'
  | 'presets';

const TABS: { id: TabId; label: string }[] = [
  { id: 'prepare', label: 'Chuẩn bị' },
  { id: 'preview', label: 'Xem trước 3D' },
  { id: 'printer', label: 'Máy in' },
  { id: 'process', label: 'Thiết lập in' },
  { id: 'filament', label: 'Filament' },
  { id: 'toolmap', label: 'Ánh xạ đầu in' },
  { id: 'calibration', label: 'Hiệu chuẩn' },
  { id: 'device', label: 'Thiết bị' },
  { id: 'queue', label: 'Hàng đợi in' },
  { id: 'history', label: 'Lịch sử' },
  { id: 'cost', label: 'Tính giá' },
  { id: 'presets', label: 'Thư viện preset' },
];

type Backend = 'checking' | 'online' | 'offline';

export default function PrintingStudio() {
  const [backend, setBackend] = useState<Backend>('checking');
  const [tab, setTab] = useState<TabId>('prepare');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [targets, setTargets] = useState<PrinterTargetSummary[]>([]);
  const [targetId, setTargetId] = useState<PrinterTargetId>('flashforge_creator_5_pro');
  const [nozzle, setNozzle] = useState(0.4);
  const [target, setTarget] = useState<PrinterTarget | null>(null);
  const [projects, setProjects] = useState<PrintingProjectSummary[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<ThreeMfAnalysis | null>(null);
  const [outputs, setOutputs] = useState<string[]>([]);
  const [assignments, setAssignments] = useState<Record<number, number>>({});
  const [toolProfiles, setToolProfiles] = useState<Record<number, string>>({});
  const [decisions, setDecisions] = useState<Record<string, SettingDecision>>({});
  const [toolMap, setToolMap] = useState<ToolMapResult | null>(null);
  const [comparison, setComparison] = useState<SettingsComparison | null>(null);
  const [report, setReport] = useState<CompatibilityReport | null>(null);
  const [reportFiles, setReportFiles] = useState<string[]>([]);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [slicer, setSlicer] = useState<SlicerStatus | null>(null);
  const [adapters, setAdapters] = useState<DeviceAdapterInfo[]>([]);
  const [jobs, setJobs] = useState<SliceJobInfo[]>([]);
  const [presets, setPresets] = useState<PrintPreset[]>([]);

  const live = backend === 'online';

  const loadTarget = useCallback((id: PrinterTargetId, nz: number) => {
    printingApi
      .target(id, nz)
      .then((r) => setTarget(r.target))
      .catch((e: unknown) => setNotice(errorText(e)));
  }, []);

  const reloadProjects = useCallback(() => {
    printingApi
      .projects()
      .then((r) => setProjects(r.projects))
      .catch(() => undefined);
  }, []);

  const reloadPresets = useCallback(() => {
    printingApi
      .presets()
      .then((r) => setPresets(r.presets))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    printingApi
      .targets()
      .then((r) => {
        if (cancelled) return;
        setTargets(r.targets);
        setBackend('online');
        loadTarget('flashforge_creator_5_pro', 0.4);
        reloadProjects();
        reloadPresets();
        printingApi.slicerStatus().then(setSlicer).catch(() => undefined);
        printingApi.devices().then((d) => setAdapters(d.adapters)).catch(() => undefined);
      })
      .catch(() => {
        if (!cancelled) setBackend('offline');
      });
    return () => {
      cancelled = true;
    };
  }, [loadTarget, reloadProjects, reloadPresets]);

  const conversionInput = (): ConversionInput => {
    const list = Object.entries(assignments).map(([s, t]) => ({ sourceFilament: Number(s), tool: t }));
    return {
      targetId,
      nozzle,
      assignments: list.length > 0 && analysis && list.length === Math.max(1, analysis.filaments.length) ? list : undefined,
      toolProfiles: Object.keys(toolProfiles).length > 0 ? toolProfiles : undefined,
      decisions: Object.values(decisions),
    };
  };

  const run = async (fn: () => Promise<void>, success?: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      if (success) setNotice(success);
    } catch (e) {
      setNotice(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const resetProjectState = () => {
    setAssignments({});
    setToolProfiles({});
    setDecisions({});
    setToolMap(null);
    setComparison(null);
    setReport(null);
    setReportFiles([]);
    setPreview(null);
  };

  const openProject = (id: string) =>
    void run(async () => {
      const r = await printingApi.analysis(id);
      resetProjectState();
      setProjectId(id);
      setAnalysis(r.analysis);
      setOutputs(r.outputs);
      setTab('prepare');
    });

  const upload = (file: File) =>
    void run(async () => {
      const r = await printingApi.upload(file);
      resetProjectState();
      setProjectId(r.project.id);
      setAnalysis(r.analysis);
      setOutputs([]);
      reloadProjects();
    }, `Đã tải lên và phân tích ${file.name}`);

  const analyzeConversion = () =>
    void run(async () => {
      if (!projectId) throw new Error('Chưa mở dự án');
      const r = await printingApi.compare(projectId, conversionInput());
      setComparison(r.comparison);
      setToolMap(r.toolMap);
    });

  const convert = () =>
    void run(async () => {
      if (!projectId) throw new Error('Chưa mở dự án');
      const r = await printingApi.convert(projectId, conversionInput());
      setReport(r.report);
      setReportFiles(r.outputs);
      setToolMap(r.report.toolMap);
      const a = await printingApi.analysis(projectId);
      setOutputs(a.outputs);
      reloadProjects();
      setNotice(
        r.report.verdict === 'blocked'
          ? `Bị chặn: ${r.report.blockers.join(' ')}`
          : 'Đã tạo file 3MF mới cho máy đích (chưa slice) và báo cáo tương thích.'
      );
    });

  const selectTab = (id: TabId) => {
    setTab(id);
    if (id === 'preview' && projectId && !preview) {
      printingApi
        .preview(projectId)
        .then(setPreview)
        .catch((e: unknown) => setPreview({ available: false, reason: errorText(e) }));
    }
    if (id === 'queue') {
      printingApi
        .sliceJobs(projectId ?? undefined)
        .then((r) => setJobs(r.jobs))
        .catch(() => undefined);
    }
  };

  const bed = useMemo(() => {
    if (!target?.printableArea.value) return null;
    const a = target.printableArea.value;
    return { width: a.maxX - a.minX, depth: a.maxY - a.minY };
  }, [target]);

  if (backend === 'offline') {
    return (
      <div className="page-stack">
        <header className="page-header-row">
          <div>
            <h1 className="page-h1">3D Printing Studio</h1>
            <p className="page-lead">Không kết nối được worker (API /api/printing). Phân hệ này cần backend để đọc file và chuyển đổi — không có chế độ giả lập.</p>
          </div>
        </header>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <header className="page-header-row">
        <div>
          <h1 className="page-h1">3D Printing Studio</h1>
          <p className="page-lead">
            Mở dự án Bambu Studio (.3mf) và chuyển cho Flashforge Creator 5 / 5 Pro hoặc Snapmaker U1 (4 đầu in T0–T3). Thông số máy lấy từ
            profile chính thức của hãng; mọi phần chưa triển khai/chưa xác minh được ghi rõ.
          </p>
        </div>
        <span className={live ? 'badge badge-profit' : 'badge badge-neutral'}>{live ? 'Worker đã kết nối' : 'Đang kiểm tra…'}</span>
      </header>

      {notice && (
        <div className="toast-banner" role="status">
          {notice}
        </div>
      )}

      <section className="surface-panel">
        <div className="printing-actionbar">
          <label className="field-group">
            <span className="field-label">Máy đích</span>
            <select
              className="select-box"
              value={targetId}
              disabled={!live || busy}
              onChange={(e) => {
                const id = e.target.value as PrinterTargetId;
                const supported = targets.find((t) => t.id === id)?.nozzles ?? [0.4];
                const nz = supported.includes(nozzle) ? nozzle : supported.includes(0.4) ? 0.4 : supported[0];
                setTargetId(id);
                setNozzle(nz);
                setToolProfiles({});
                setComparison(null);
                setToolMap(null);
                loadTarget(id, nz);
              }}
            >
              {targets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.displayName} · {t.toolheadCount ?? '?'} đầu · {t.printableArea}
                </option>
              ))}
            </select>
          </label>
          <label className="field-group">
            <span className="field-label">Đầu phun</span>
            <select
              className="select-box"
              value={nozzle}
              disabled={!live || busy}
              onChange={(e) => {
                const nz = Number(e.target.value);
                setNozzle(nz);
                setComparison(null);
                loadTarget(targetId, nz);
              }}
            >
              {(targets.find((t) => t.id === targetId)?.nozzles ?? [0.4]).map((n) => (
                <option key={n} value={n}>
                  {n} mm
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn btn-secondary" disabled={!live || busy || !projectId} onClick={analyzeConversion}>
            <RefreshCw size={14} /> Phân tích chuyển đổi
          </button>
          <button type="button" className="btn btn-primary" disabled={!live || busy || !projectId} onClick={convert}>
            <Printer size={14} /> Chuyển đổi & tạo báo cáo
          </button>
          {busy && <span className="field-hint">Đang xử lý…</span>}
        </div>
        {report && (
          <div>
            <p>
              <span className={report.verdict === 'blocked' ? 'badge badge-terracotta' : 'badge badge-amber'}>
                {report.verdict === 'blocked' ? 'Bị chặn' : 'Đã chuyển đổi — cần slice lại'}
              </span>{' '}
              Object {report.counts.objectsBefore}→{report.counts.objectsAfter ?? '—'} · Plate {report.counts.platesBefore}→{report.counts.platesAfter ?? '—'} · Hash hình học{' '}
              {report.geometryHashEqual === null ? 'chưa kiểm tra' : report.geometryHashEqual ? 'giống' : 'KHÁC'} · Transform{' '}
              {report.transformsEqual === null ? 'chưa kiểm tra' : report.transformsEqual ? 'giống' : 'KHÁC'} · Vùng in {report.bounds.status}
            </p>
            {projectId && reportFiles.length > 0 && (
              <div className="chip-row">
                {reportFiles.map((o) => (
                  <a key={o} className="choice-chip" href={printingApi.outputUrl(projectId, o)} download={o}>
                    <FileDown size={13} /> {o}
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <nav className="printing-tabs" aria-label="Các bước in 3D">
        {TABS.map((t) => (
          <button key={t.id} type="button" className={`choice-chip ${tab === t.id ? 'selected' : ''}`} onClick={() => selectTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'prepare' && (
        <PrepareTab live={live} busy={busy} projects={projects} projectId={projectId} analysis={analysis} onUpload={upload} onSelect={openProject} />
      )}
      {tab === 'preview' &&
        (!projectId ? (
          <div className="printing-empty">Chưa mở dự án.</div>
        ) : !preview ? (
          <div className="printing-empty">Đang tải hình học…</div>
        ) : preview.available ? (
          <section className="surface-panel">
            <header className="surface-header">
              <div>
                <h2 className="surface-title">Xem trước 3D</h2>
                <p className="surface-subtitle">
                  {preview.triangleCount.toLocaleString('vi-VN')} tam giác · hình học thật từ file · bàn in {bed ? `${bed.width}×${bed.depth} mm` : 'không rõ'} ·
                  kéo để xoay, cuộn để phóng to
                </p>
              </div>
            </header>
            <MeshPreview objects={preview.objects} bed={bed} />
          </section>
        ) : (
          <div className="printing-empty">Không khả dụng: {preview.reason}</div>
        ))}
      {tab === 'printer' && <PrinterTab target={target} />}
      {tab === 'process' && (
        <ProcessTab
          comparison={comparison}
          decisions={decisions}
          busy={busy}
          onDecision={(d, key) =>
            setDecisions((prev) => {
              const next = { ...prev };
              if (d) next[key] = d;
              else delete next[key];
              return next;
            })
          }
          onRecompute={analyzeConversion}
        />
      )}
      {tab === 'filament' && (
        <FilamentTab
          target={target}
          toolMap={toolMap}
          toolProfiles={toolProfiles}
          busy={busy}
          onToolProfile={(tool, profile) =>
            setToolProfiles((prev) => {
              const next = { ...prev };
              if (profile) next[tool] = profile;
              else delete next[tool];
              return next;
            })
          }
        />
      )}
      {tab === 'toolmap' && (
        <ToolMappingTab
          analysis={analysis}
          toolMap={toolMap}
          assignments={assignments}
          busy={busy}
          onAssign={(source, tool) =>
            setAssignments((prev) => {
              const next = { ...prev };
              if (tool === null) delete next[source];
              else next[source] = tool;
              return next;
            })
          }
          onRecompute={analyzeConversion}
        />
      )}
      {tab === 'calibration' && <CalibrationTab />}
      {tab === 'device' && (
        <DeviceTab
          slicer={slicer}
          adapters={adapters}
          outputs={outputs}
          projectId={projectId}
          busy={busy}
          onRefreshSlicer={() =>
            void run(async () => {
              setSlicer(await printingApi.slicerStatus(true));
            })
          }
          onSlice={(file) =>
            void run(async () => {
              if (!projectId) return;
              const r = await printingApi.slice(projectId, { ...conversionInput(), convertedFile: file });
              setJobs((j) => [r.job, ...j]);
              setNotice(r.note);
            })
          }
        />
      )}
      {tab === 'queue' && (
        <QueueTab
          jobs={jobs}
          targetId={targetId}
          busy={busy}
          onCancel={(id) =>
            void run(async () => {
              await printingApi.cancelSlice(id);
              setJobs((await printingApi.sliceJobs(projectId ?? undefined)).jobs);
            })
          }
          onRefresh={() =>
            void run(async () => {
              setJobs((await printingApi.sliceJobs(projectId ?? undefined)).jobs);
            })
          }
        />
      )}
      {tab === 'history' && <HistoryTab projects={projects} onOpen={openProject} />}
      {tab === 'cost' && <CostTab />}
      {tab === 'presets' && <PresetTab presets={presets} targetId={targetId} live={live} onChanged={reloadPresets} />}
    </div>
  );
}
