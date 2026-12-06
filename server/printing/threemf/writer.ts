import { createHash } from 'node:crypto';
import type {
  CompatibilityReport,
  PrinterTargetId,
  SettingDecision,
  SettingsComparison,
  ThreeMfAnalysis,
  ToolAssignmentInput,
  ToolMapResult,
} from '../../../shared/printing/types';
import { getPrinterTarget, resolvedMachine, resolvedProcess, targetProfileSource, type NozzleVariant } from '../profiles/targets';
import { BAMBU_STUDIO_PIN } from '../profiles/sources';
import { buildTargetProjectSettings, compareSettings } from '../settings/converter';
import { buildToolMap, filamentProfilesFromToolMap } from '../toolmap';
import { writeZip } from '../zip';
import { PATHS } from './layout';
import { read3mf, type ThreeMfReadResult } from './reader';
import { parseXmlTree, childElements, encodeXmlAttr } from '../xml';

export interface ConvertOptions {
  targetId: PrinterTargetId;
  nozzle?: NozzleVariant;
  sourceFileName: string;
  outputFileName?: string;
  assignments?: ToolAssignmentInput[];
  toolProfiles?: Record<number, string>;
  decisions?: SettingDecision[];
  now?: Date;
}

export interface ConvertResult {
  output: Uint8Array | null;
  report: CompatibilityReport;
  comparison: SettingsComparison | null;
  toolMap: ToolMapResult;
  before: ThreeMfAnalysis;
  after: ThreeMfAnalysis | null;
}

const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

function isRemovedEntry(name: string): string | null {
  if (PATHS.plateGcode.test(name) || PATHS.plateGcodeMd5.test(name)) return 'G-code đã slice cho máy nguồn — không dùng cho máy đích';
  if (name === PATHS.sliceInfo) return 'Kết quả slice của máy nguồn';
  if (/^Metadata\/plate_\d+\.json$/.test(name)) return 'Kết quả slice theo plate của máy nguồn';
  if (name === PATHS.printProfile) return 'Profile in cũ của máy nguồn';
  if (PATHS.embeddedMachinePreset.test(name)) return 'Preset máy Bambu nhúng';
  if (PATHS.embeddedProcessPreset.test(name)) return 'Preset process Bambu nhúng';
  if (PATHS.embeddedFilamentPreset.test(name)) return 'Preset filament Bambu nhúng';
  if (name === PATHS.conversionInfo) return 'Thông tin chuyển đổi cũ (ghi lại mới)';
  return null;
}

/** Xoá tham chiếu gcode_file trong model_settings.config (G-code cũ bị loại). */
export function blankGcodeReferences(xml: string): { text: string; changed: boolean } {
  let changed = false;
  const text = xml.replace(/(<metadata\s+key="gcode_file"\s+value=")([^"]*)(")/g, (_m, a: string, v: string, b: string) => {
    if (v !== '') changed = true;
    return `${a}${b}`;
  });
  return { text, changed };
}

function filterRels(xml: string, removed: Set<string>): { text: string; changed: boolean; empty: boolean } {
  const tree = parseXmlTree(xml);
  const relsNode = tree.children.find((c) => c.name === 'Relationships');
  if (!relsNode) return { text: xml, changed: false, empty: false };
  const all = childElements(relsNode, 'Relationship');
  const keep = all.filter((r) => !removed.has((r.attrs.Target ?? '').replace(/^\//, '')));
  if (keep.length === all.length) return { text: xml, changed: false, empty: false };
  const xmlns = relsNode.attrs.xmlns ?? 'http://schemas.openxmlformats.org/package/2006/relationships';
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<Relationships xmlns="${encodeXmlAttr(xmlns)}">`,
    ...keep.map(
      (r) =>
        ` <Relationship ${Object.entries(r.attrs)
          .map(([k, v]) => `${k}="${encodeXmlAttr(v)}"`)
          .join(' ')}/>`
    ),
    '</Relationships>',
    '',
  ];
  return { text: lines.join('\n'), changed: true, empty: keep.length === 0 };
}

function transformsSignature(a: ThreeMfAnalysis): string {
  return JSON.stringify(
    a.objects.map((o) => ({
      id: o.id,
      build: o.buildTransforms.map((t) => t.matrix),
      volumes: o.volumes.map((v) => v.componentTransform?.matrix ?? null),
    }))
  );
}

function paintSignature(a: ThreeMfAnalysis): string {
  return JSON.stringify(a.objects.map((o) => [o.id, o.paint]));
}

function arrOf(v: string | string[] | undefined): string[] {
  if (v === undefined) return [];
  return Array.isArray(v) ? v : [v];
}

export function checkBounds(analysis: ThreeMfAnalysis, targetId: PrinterTargetId, nozzle: NozzleVariant = 0.4): CompatibilityReport['bounds'] {
  const t = getPrinterTarget(targetId, nozzle);
  const area = t.printableArea.value;
  const height = t.printableHeight.value;
  if (!area || height === null) {
    return { status: 'unknown', targetVolume: 'không có nguồn', oversizeObjects: [], note: 'Thiếu printable_area/printable_height trong profile đích.' };
  }
  const w = area.maxX - area.minX;
  const d = area.maxY - area.minY;
  const oversize: CompatibilityReport['bounds']['oversizeObjects'] = [];
  const plate1 = new Set(analysis.plates.find((p) => p.index === 1)?.objectIds ?? analysis.objects.map((o) => o.id));
  const outOfBed: string[] = [];
  const eps = 1e-6;
  for (const o of analysis.objects) {
    if (!o.worldBBox) continue;
    const size: [number, number, number] = [
      o.worldBBox.max[0] - o.worldBBox.min[0],
      o.worldBBox.max[1] - o.worldBBox.min[1],
      o.worldBBox.max[2] - o.worldBBox.min[2],
    ];
    const fitsDirect = size[0] <= w + eps && size[1] <= d + eps;
    const fitsRotated = size[0] <= d + eps && size[1] <= w + eps;
    if ((!fitsDirect && !fitsRotated) || size[2] > height + eps) {
      oversize.push({ id: o.id, name: o.name, size: size.map((v) => Math.round(v * 1000) / 1000) as [number, number, number] });
    } else if (
      plate1.has(o.id) &&
      (o.worldBBox.min[0] < area.minX - eps ||
        o.worldBBox.min[1] < area.minY - eps ||
        o.worldBBox.max[0] > area.maxX + eps ||
        o.worldBBox.max[1] > area.maxY + eps)
    ) {
      outOfBed.push(o.name ?? o.id);
    }
  }
  const note =
    outOfBed.length > 0
      ? `Object nằm ngoài vùng in trên plate 1 (${outOfBed.join(', ')}) — cần sắp xếp lại khi slice.`
      : 'Kiểm tra kích thước từng object so với vùng in; vị trí ở plate ≥ 2 do slicer sắp xếp lại (chưa xác minh).';
  return {
    status: oversize.length > 0 ? 'exceeds' : 'ok',
    targetVolume: `${w} × ${d} × ${height} mm`,
    oversizeObjects: oversize,
    note,
  };
}

export function convert3mf(source: Uint8Array | ThreeMfReadResult, sourceBytes: Uint8Array | null, options: ConvertOptions): ConvertResult {
  const read = source instanceof Uint8Array ? read3mf(source) : source;
  const bytes = source instanceof Uint8Array ? source : sourceBytes;
  if (!bytes) throw new Error('Thiếu dữ liệu file nguồn');
  const before = read.analysis;
  const nozzle = options.nozzle ?? 0.4;
  const target = getPrinterTarget(options.targetId, nozzle);
  const now = options.now ?? new Date();
  const blockers: string[] = [];
  const warnings: string[] = [...before.warnings];

  if (before.objects.length === 0) blockers.push('Không có mesh để chuyển đổi/slice lại.');
  // 3MF chuẩn / STL / OBJ không khai báo filament: coi như 1 filament chưa rõ vật liệu (người dùng chọn profile cho T0).
  const sourceFilaments =
    before.filaments.length > 0
      ? before.filaments
      : [{ index: 1, color: null, type: null, settingsId: null, vendor: null, usedGrams: null, usedMeters: null }];
  if (before.filaments.length === 0) warnings.push('File không khai báo filament — giả định 1 filament, cần chọn profile vật liệu cho T0.');
  const toolMap = buildToolMap(sourceFilaments, {
    targetId: options.targetId,
    nozzle,
    assignments: options.assignments,
    toolProfiles: options.toolProfiles,
  });
  if (toolMap.status !== 'ok') blockers.push(...toolMap.errors);
  warnings.push(...toolMap.warnings);

  const bounds = checkBounds(before, options.targetId, nozzle);
  if (bounds.status === 'exceeds') {
    blockers.push(
      `Object vượt quá vùng in ${bounds.targetVolume}: ${bounds.oversizeObjects.map((o) => o.name ?? o.id).join(', ')}`
    );
  }

  const machine = resolvedMachine(options.targetId, nozzle);
  const process = resolvedProcess(options.targetId, nozzle);
  const profileSources = [...machine.chain, ...process.chain];

  const baseReport = (): CompatibilityReport => ({
    schema: 'doto.printing.compat-report/1',
    generatedAt: now.toISOString(),
    source: { fileName: options.sourceFileName, sha256: sha256(bytes), kind: before.kind },
    output: null,
    target: {
      id: options.targetId,
      displayName: target.displayName,
      machineProfile: target.machineProfileName,
      processProfile: target.processProfileName,
      profileSources,
    },
    verdict: 'blocked',
    blockers,
    counts: {
      objectsBefore: before.totals.objects,
      objectsAfter: null,
      volumesBefore: before.totals.volumes,
      volumesAfter: null,
      platesBefore: before.plates.length,
      platesAfter: null,
      verticesBefore: before.totals.vertices,
      verticesAfter: null,
      trianglesBefore: before.totals.triangles,
      trianglesAfter: null,
      filamentsBefore: before.filaments.length,
      filamentsAfter: null,
    },
    geometryHashBefore: before.geometryHash,
    geometryHashAfter: null,
    geometryHashEqual: null,
    transformsEqual: null,
    paintPreserved: null,
    colorsBefore: before.filaments.map((f) => f.color ?? '?'),
    colorsAfter: null,
    bounds,
    settings: { counts: { A_portable: 0, B_calibrated: 0, C_machine: 0, D_unsupported: 0 }, statusCounts: {}, rows: [] },
    unsupported: [],
    toolMap,
    removedEntries: [],
    modifiedEntries: [],
    addedEntries: [],
    slicing: {
      status: 'not_run',
      note: 'Chưa slice. Phải slice lại từ mesh cho máy đích bằng slicer sidecar; không dùng G-code của máy nguồn.',
    },
    warnings,
  });

  if (blockers.length > 0) {
    return { output: null, report: baseReport(), comparison: null, toolMap, before, after: null };
  }

  const filamentProfiles = filamentProfilesFromToolMap(toolMap);
  const comparison = compareSettings(read.projectSettings, {
    targetId: options.targetId,
    nozzle,
    filamentProfiles,
    decisions: options.decisions,
  });
  warnings.push(...comparison.warnings);
  const projectSettings = buildTargetProjectSettings(comparison, {
    // Gán filament → đầu in (1-based) theo khoá thật của BambuStudio `filament_map` (PrintConfig.cpp).
    // Hành vi khi slice với 4 đầu in độc lập: CHƯA XÁC MINH.
    filament_map: toolMap.assignments.map((a) => String(a.tool + 1)),
    filament_map_mode: 'Manual',
  });
  // Ma trận xả nhựa của dự án nguồn có kích thước theo số đầu in của máy NGUỒN; BambuStudio cắt ma trận theo số đầu
  // của máy đích nên ma trận cũ làm CLI crash với máy 4 đầu (FilamentGroup::calc_one_change_budget, CI run 47556696820).
  // Bỏ để BambuStudio tự tính lại theo filament_colour + số đầu in của máy đích (BambuStudio.cpp: khi thiếu ma trận).
  for (const key of ['flush_volumes_matrix', 'flush_multiplier', 'flush_multiplier_fast']) {
    if (key in projectSettings) {
      delete projectSettings[key];
      warnings.push(`Bỏ ${key} của dự án nguồn — DoTo Slicer tự tính lại cho ${target.displayName}.`);
    }
  }

  const removed: string[] = [];
  const removedSet = new Set<string>();
  const modified: string[] = [];
  const files: { name: string; data: Uint8Array }[] = [];
  const enc = new TextEncoder();
  for (const entry of read.archive.entries) {
    const reason = isRemovedEntry(entry.name);
    if (reason) {
      removed.push(`${entry.name} — ${reason}`);
      removedSet.add(entry.name);
    }
  }
  for (const entry of read.archive.entries) {
    const name = entry.name;
    if (removedSet.has(name)) continue;
    if (name === PATHS.projectSettings) continue; // ghi mới bên dưới
    if (name === PATHS.modelSettings) {
      const { text, changed } = blankGcodeReferences(read.archive.readText(name));
      if (changed) modified.push(`${name} — xoá tham chiếu gcode_file của G-code máy nguồn`);
      files.push({ name, data: changed ? enc.encode(text) : read.archive.read(name) });
      continue;
    }
    if (name.endsWith('.rels')) {
      const { text, changed, empty } = filterRels(read.archive.readText(name), removedSet);
      if (changed) {
        if (empty) {
          removed.push(`${name} — chỉ tham chiếu tới file đã loại`);
          continue;
        }
        modified.push(`${name} — bỏ quan hệ tới file đã loại`);
        files.push({ name, data: enc.encode(text) });
        continue;
      }
    }
    files.push({ name, data: read.archive.read(name) });
  }
  const added: string[] = [];
  files.push({ name: PATHS.projectSettings, data: enc.encode(`${JSON.stringify(projectSettings, null, 4)}\n`) });
  if (read.projectSettings) modified.push(`${PATHS.projectSettings} — thay thiết lập máy/process/filament cho ${target.displayName}`);
  else added.push(`${PATHS.projectSettings} — thiết lập cho ${target.displayName}`);

  const conversionInfo = {
    schema: 'doto.printing.conversion/1',
    convertedAt: now.toISOString(),
    sourceFile: options.sourceFileName,
    sourceSha256: sha256(bytes),
    sourceKind: before.kind,
    target: options.targetId,
    machineProfile: target.machineProfileName,
    processProfile: target.processProfileName,
    profileOrigin: { ...targetProfileSource(options.targetId) },
    slicerPin: { ...BAMBU_STUDIO_PIN },
    toolMap: toolMap.assignments,
    calibrated: false,
    sliced: false,
  };
  files.push({ name: PATHS.conversionInfo, data: enc.encode(`${JSON.stringify(conversionInfo, null, 2)}\n`) });
  added.push(`${PATHS.conversionInfo} — nguồn gốc chuyển đổi (ứng dụng khác bỏ qua file này)`);

  const output = writeZip(files);
  const after = read3mf(output).analysis;

  const statusCounts: Record<string, number> = {};
  for (const r of comparison.rows) statusCounts[r.status] = (statusCounts[r.status] ?? 0) + 1;
  const unsupported = comparison.rows
    .filter((r) => r.settingClass === 'D_unsupported' && r.original !== null)
    .map((r) => `${r.key}: ${r.warning ?? 'không hỗ trợ'}`);
  if (before.paint.fuzzySkin) unsupported.push('paint_fuzzy_skin: dữ liệu được giữ nguyên; hỗ trợ trên slicer đích chưa xác minh');
  if (before.kind === 'sliced_gcode_3mf') {
    unsupported.push(`G-code đã slice (${before.gcodeEntries.join(', ')}): đã loại, bắt buộc slice lại`);
  }

  const report = baseReport();
  report.verdict = 'converted_requires_slicing';
  report.output = { fileName: options.outputFileName ?? 'converted.3mf', sha256: sha256(output) };
  report.counts = {
    ...report.counts,
    objectsAfter: after.totals.objects,
    volumesAfter: after.totals.volumes,
    platesAfter: after.plates.length,
    verticesAfter: after.totals.vertices,
    trianglesAfter: after.totals.triangles,
    filamentsAfter: after.filaments.length,
  };
  report.geometryHashAfter = after.geometryHash;
  report.geometryHashEqual = after.geometryHash === before.geometryHash;
  report.transformsEqual = transformsSignature(after) === transformsSignature(before);
  report.paintPreserved = paintSignature(after) === paintSignature(before);
  report.colorsAfter = arrOf(projectSettings.filament_colour);
  report.settings = { counts: comparison.counts, statusCounts, rows: comparison.rows };
  report.unsupported = unsupported;
  report.removedEntries = removed;
  report.modifiedEntries = modified;
  report.addedEntries = added;
  if (!report.geometryHashEqual) report.warnings.push('Hash hình học thay đổi sau chuyển đổi — KHÔNG mong đợi, cần kiểm tra.');
  if (!report.transformsEqual) report.warnings.push('Transform object thay đổi sau chuyển đổi — KHÔNG mong đợi, cần kiểm tra.');
  return { output, report, comparison, toolMap, before, after };
}
