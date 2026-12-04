import type {
  FilamentInfo,
  LayerRangeInfo,
  ObjectInfo,
  PlateInfo,
  SettingValue,
  SourceMachineInfo,
  ThreeMfAnalysis,
  ThreeMfKind,
  VolumeInfo,
  VolumeSubtype,
} from '../../../shared/printing/types';
import { DEFAULT_ZIP_LIMITS, openZip, type ZipArchive, type ZipLimits } from '../zip';
import { childElements, metadataMap, parseXmlTree, type XmlNode } from '../xml';
import { combineHashes, emptyPaint, mergePaint, parseModelFile, type ParsedModelFile } from './mesh';
import { compose3mf, describeTransform, parse3mfTransform, transformBBox, unionBBox } from './transform';
import { KNOWN_ENTRY_PATTERNS, PATHS } from './layout';

export class ThreeMfError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'ThreeMfError';
    this.code = code;
  }
}

export type ProjectSettings = Record<string, SettingValue>;

export interface ThreeMfReadResult {
  analysis: ThreeMfAnalysis;
  projectSettings: ProjectSettings | null;
  archive: ZipArchive;
  /** Các file .model đã phân tích (path → kết quả) */
  modelFiles: Map<string, ParsedModelFile>;
}

const VOLUME_SUBTYPES: VolumeSubtype[] = [
  'normal_part',
  'modifier_part',
  'negative_part',
  'support_enforcer',
  'support_blocker',
];

function normalizePartPath(path: string): string {
  return path.startsWith('/') ? path.slice(1) : path;
}

function findRootModelPath(archive: ZipArchive): string {
  if (archive.byName.has(PATHS.rootRels)) {
    try {
      const rels = parseXmlTree(archive.readText(PATHS.rootRels));
      for (const rel of rels.children.flatMap((c) => childElements(c, 'Relationship'))) {
        const type = rel.attrs.Type ?? '';
        const target = rel.attrs.Target ?? '';
        if (type.endsWith('/3dmodel') && target) {
          const p = normalizePartPath(target);
          if (archive.byName.has(p)) return p;
        }
      }
    } catch {
      // rơi về đường dẫn mặc định
    }
  }
  if (archive.byName.has(PATHS.model)) return PATHS.model;
  throw new ThreeMfError('missing_model', 'Không tìm thấy 3D/3dmodel.model — không phải file 3MF hợp lệ');
}

function parseProjectSettings(text: string, warnings: string[]): ProjectSettings | null {
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      warnings.push('project_settings.config không phải object JSON — bỏ qua');
      return null;
    }
    const out: ProjectSettings = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'string') out[key] = value;
      else if (Array.isArray(value)) out[key] = value.map((v) => (typeof v === 'string' ? v : JSON.stringify(v)));
      else if (value === null || value === undefined) out[key] = '';
      else out[key] = typeof value === 'object' ? JSON.stringify(value) : String(value);
    }
    return out;
  } catch (error) {
    warnings.push(`Không đọc được project_settings.config: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

function arr(settings: ProjectSettings | null, key: string): string[] {
  const v = settings?.[key];
  if (v === undefined) return [];
  return Array.isArray(v) ? v : v.split(';');
}

function scalar(settings: ProjectSettings | null, key: string): string | null {
  const v = settings?.[key];
  if (v === undefined) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

function numOrNull(v: string | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

interface ModelSettingsObject {
  id: string;
  meta: Record<string, string>;
  parts: { id: string; subtype: VolumeSubtype; meta: Record<string, string> }[];
}

interface ModelSettings {
  objects: Map<string, ModelSettingsObject>;
  plates: PlateInfo[];
}

const OBJECT_META_NON_SETTINGS = new Set(['name', 'module', 'extruder']);
const PART_META_NON_SETTINGS = new Set([
  'name',
  'matrix',
  'source_file',
  'source_object_id',
  'source_volume_id',
  'source_offset_x',
  'source_offset_y',
  'source_offset_z',
  'source_in_inches',
  'source_in_meters',
  'mesh_shared',
  'extruder',
  'volume_type',
  'part_type',
]);

function parseModelSettings(text: string): ModelSettings {
  const root = parseXmlTree(text);
  const config = root.children.find((c) => c.name === 'config');
  const objects = new Map<string, ModelSettingsObject>();
  const plates: PlateInfo[] = [];
  if (!config) return { objects, plates };
  for (const obj of childElements(config, 'object')) {
    const parts = childElements(obj, 'part').map((part) => {
      const raw = part.attrs.subtype ?? 'normal_part';
      const subtype = (VOLUME_SUBTYPES as string[]).includes(raw) ? (raw as VolumeSubtype) : 'normal_part';
      return { id: part.attrs.id ?? '', subtype, meta: metadataMap(part) };
    });
    objects.set(obj.attrs.id ?? '', { id: obj.attrs.id ?? '', meta: metadataMap(obj), parts });
  }
  for (const plate of childElements(config, 'plate')) {
    const meta = metadataMap(plate);
    const instances = childElements(plate, 'model_instance').map((mi) => metadataMap(mi));
    const objectIds = [...new Set(instances.map((m) => m.object_id).filter((v): v is string => Boolean(v)))];
    plates.push({
      index: Number(meta.plater_id ?? plates.length + 1),
      name: meta.plater_name || null,
      objectIds,
      instanceCount: instances.length,
      thumbnail: meta.thumbnail_file || null,
      gcodeFile: meta.gcode_file || null,
      locked: meta.locked === 'true',
    });
  }
  return { objects, plates };
}

function parseLayerConfigRanges(text: string): Map<string, LayerRangeInfo[]> {
  const out = new Map<string, LayerRangeInfo[]>();
  const root = parseXmlTree(text);
  const objectsNode = root.children.find((c) => c.name === 'objects');
  if (!objectsNode) return out;
  for (const obj of childElements(objectsNode, 'object')) {
    const ranges: LayerRangeInfo[] = childElements(obj, 'range').map((range: XmlNode) => {
      const settings: Record<string, string> = {};
      for (const opt of childElements(range, 'option')) {
        if (opt.attrs.opt_key) settings[opt.attrs.opt_key] = opt.text.trim();
      }
      return { minZ: Number(range.attrs.min_z), maxZ: Number(range.attrs.max_z), settings };
    });
    out.set(obj.attrs.id ?? '', ranges);
  }
  return out;
}

function parseSliceInfo(text: string): { filamentUse: Map<number, { g: number | null; m: number | null; type: string | null; color: string | null }> } {
  const filamentUse = new Map<number, { g: number | null; m: number | null; type: string | null; color: string | null }>();
  const root = parseXmlTree(text);
  const config = root.children.find((c) => c.name === 'config');
  if (!config) return { filamentUse };
  for (const plate of childElements(config, 'plate')) {
    for (const fil of childElements(plate, 'filament')) {
      const id = Number(fil.attrs.id);
      if (!Number.isInteger(id)) continue;
      const prev = filamentUse.get(id);
      const g = numOrNull(fil.attrs.used_g);
      const m = numOrNull(fil.attrs.used_m);
      filamentUse.set(id, {
        g: g === null ? (prev?.g ?? null) : (prev?.g ?? 0) + g,
        m: m === null ? (prev?.m ?? null) : (prev?.m ?? 0) + m,
        type: fil.attrs.type ?? prev?.type ?? null,
        color: fil.attrs.color ?? prev?.color ?? null,
      });
    }
  }
  return { filamentUse };
}

function parseLayerHeightProfileIds(text: string): Set<string> {
  // Định dạng BambuStudio: "object_id=<n>|z;h;z;h..." mỗi dòng
  const ids = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const m = /^object_id=(\d+)\|/.exec(line.trim());
    if (m) ids.add(m[1]);
  }
  return ids;
}

export function classify3mf(
  archive: ZipArchive,
  application: string | null
): { kind: ThreeMfKind; reasons: string[] } {
  const reasons: string[] = [];
  const gcode = archive.entries.filter((e) => PATHS.plateGcode.test(e.name));
  if (gcode.length > 0) {
    reasons.push(`Có ${gcode.length} file G-code plate (${gcode.map((g) => g.name).join(', ')})`);
    if (application) reasons.push(`Application = ${application}`);
    return { kind: 'sliced_gcode_3mf', reasons };
  }
  const hasProject = archive.byName.has(PATHS.projectSettings);
  const hasModelSettings = archive.byName.has(PATHS.modelSettings);
  if (application?.startsWith('BambuStudio-')) {
    reasons.push(`Application = ${application}`);
    if (hasProject) reasons.push('Có Metadata/project_settings.config');
    return { kind: 'bambu_project', reasons };
  }
  if (application?.startsWith('OrcaSlicer-')) {
    reasons.push(`Application = ${application}`);
    if (hasProject) reasons.push('Có Metadata/project_settings.config');
    return { kind: 'orca_project', reasons };
  }
  if (hasProject || hasModelSettings) {
    reasons.push(
      `Application = ${application ?? '(không có)'}; nhưng có bố cục dự án BambuStudio (${[
        hasProject ? 'project_settings.config' : null,
        hasModelSettings ? 'model_settings.config' : null,
      ]
        .filter(Boolean)
        .join(', ')})`
    );
    return { kind: 'bambu_project', reasons };
  }
  reasons.push(`Chỉ có mô hình 3MF chuẩn (Application = ${application ?? '(không có)'})`);
  return { kind: 'standard_3mf', reasons };
}

export function read3mf(data: Uint8Array, limits: ZipLimits = DEFAULT_ZIP_LIMITS): ThreeMfReadResult {
  const archive = openZip(data, limits);
  const warnings: string[] = [];
  const rootPath = findRootModelPath(archive);
  const modelFiles = new Map<string, ParsedModelFile>();

  const loadModel = (path: string): ParsedModelFile => {
    const cached = modelFiles.get(path);
    if (cached) return cached;
    if (!archive.byName.has(path)) throw new ThreeMfError('missing_part', `Thiếu file mô hình tham chiếu: ${path}`);
    try {
      const parsed = parseModelFile(archive.readText(path));
      modelFiles.set(path, parsed);
      return parsed;
    } catch (error) {
      if (error instanceof ThreeMfError) throw error;
      throw new ThreeMfError('malformed_model', `File ${path} hỏng: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const root = loadModel(rootPath);
  const application = root.metadata.find((m) => m.name === 'Application')?.value ?? null;
  const { kind, reasons } = classify3mf(archive, application);

  const projectSettings = archive.byName.has(PATHS.projectSettings)
    ? parseProjectSettings(archive.readText(PATHS.projectSettings), warnings)
    : null;

  let modelSettings: ModelSettings = { objects: new Map(), plates: [] };
  if (archive.byName.has(PATHS.modelSettings)) {
    try {
      modelSettings = parseModelSettings(archive.readText(PATHS.modelSettings));
    } catch (error) {
      warnings.push(`model_settings.config hỏng: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  let layerRanges = new Map<string, LayerRangeInfo[]>();
  if (archive.byName.has(PATHS.layerConfigRanges)) {
    try {
      layerRanges = parseLayerConfigRanges(archive.readText(PATHS.layerConfigRanges));
    } catch (error) {
      warnings.push(`layer_config_ranges.xml hỏng: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  const variableLayerIds = archive.byName.has(PATHS.layerHeightsProfile)
    ? parseLayerHeightProfileIds(archive.readText(PATHS.layerHeightsProfile))
    : new Set<string>();

  let sliceInfo: ReturnType<typeof parseSliceInfo> | null = null;
  if (archive.byName.has(PATHS.sliceInfo)) {
    try {
      sliceInfo = parseSliceInfo(archive.readText(PATHS.sliceInfo));
    } catch (error) {
      warnings.push(`slice_info.config hỏng: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  // Build items → object
  const itemsByObject = new Map<string, string[]>();
  const printableByObject = new Map<string, boolean>();
  for (const item of root.buildItems) {
    const list = itemsByObject.get(item.objectId) ?? [];
    list.push(item.transform ?? '');
    itemsByObject.set(item.objectId, list);
    printableByObject.set(item.objectId, (printableByObject.get(item.objectId) ?? false) || item.printable);
  }

  const objects: ObjectInfo[] = [];
  const objectIds = root.buildItems.length > 0 ? [...itemsByObject.keys()] : [...root.objects.keys()];
  for (const objectId of objectIds) {
    const obj = root.objects.get(objectId);
    if (!obj) {
      warnings.push(`Build item tham chiếu object ${objectId} không tồn tại`);
      continue;
    }
    const ms = modelSettings.objects.get(objectId);
    const volumes: VolumeInfo[] = [];
    const refs = obj.components.length > 0
      ? obj.components
      : obj.hasMesh
        ? [{ objectId: obj.id, path: null, transform: undefined }]
        : [];
    refs.forEach((ref, index) => {
      const path = ref.path ? normalizePartPath(ref.path) : rootPath;
      const file = ref.path ? loadModel(path) : root;
      const meshObj = file.objects.get(ref.objectId);
      if (!meshObj || !meshObj.hasMesh) {
        warnings.push(`Component ${ref.objectId} (${path}) không có mesh`);
        return;
      }
      const part = ms?.parts.find((p) => p.id === ref.objectId) ?? ms?.parts[index];
      const settings: Record<string, string> = {};
      for (const [k, v] of Object.entries(part?.meta ?? {})) {
        if (!PART_META_NON_SETTINGS.has(k)) settings[k] = v;
      }
      volumes.push({
        index,
        name: part?.meta.name ?? meshObj.name,
        subtype: part?.subtype ?? 'normal_part',
        extruder: numOrNull(part?.meta.extruder),
        settings,
        meshPath: path,
        meshObjectId: ref.objectId,
        componentTransform: ref.transform ? describeTransform(parse3mfTransform(ref.transform)) : null,
        mesh: meshObj.mesh,
        paint: meshObj.paint,
      });
    });

    const transforms = (itemsByObject.get(objectId) ?? ['']).map((t) => parse3mfTransform(t || undefined));
    let worldBBox = null;
    for (const v of volumes) {
      if (!v.mesh.bbox || v.subtype !== 'normal_part') continue;
      const comp = v.componentTransform ? v.componentTransform.matrix : parse3mfTransform(undefined);
      worldBBox = unionBBox(worldBBox, transformBBox(v.mesh.bbox, compose3mf(comp, transforms[0])));
    }
    const objSettings: Record<string, string> = {};
    for (const [k, v] of Object.entries(ms?.meta ?? {})) {
      if (!OBJECT_META_NON_SETTINGS.has(k)) objSettings[k] = v;
    }
    const normal = volumes.filter((v) => v.subtype === 'normal_part');
    objects.push({
      id: objectId,
      name: ms?.meta.name ?? obj.name,
      buildTransforms: transforms.map(describeTransform),
      printable: printableByObject.get(objectId) ?? true,
      volumes,
      extruder: numOrNull(ms?.meta.extruder),
      settings: objSettings,
      mesh: {
        vertexCount: normal.reduce((s, v) => s + v.mesh.vertexCount, 0),
        triangleCount: normal.reduce((s, v) => s + v.mesh.triangleCount, 0),
        geometryHash: combineHashes(volumes.map((v) => `${v.subtype}:${v.mesh.geometryHash}`)),
        bbox: normal.reduce<ReturnType<typeof unionBBox>>((b, v) => unionBBox(b, v.mesh.bbox), null),
      },
      paint: volumes.reduce((p, v) => mergePaint(p, v.paint), emptyPaint()),
      modifierCount: volumes.filter((v) => v.subtype !== 'normal_part').length,
      layerRanges: layerRanges.get(objectId) ?? [],
      variableLayerHeight: variableLayerIds.has(objectId),
      worldBBox,
    });
  }

  // Plates: nếu không có model_settings thì coi như 1 plate chứa mọi object
  const plates: PlateInfo[] = modelSettings.plates.length > 0
    ? modelSettings.plates
    : objects.length > 0
      ? [
          {
            index: 1,
            name: null,
            objectIds: objects.map((o) => o.id),
            instanceCount: root.buildItems.length,
            thumbnail: archive.byName.has(PATHS.defaultThumbnail) ? PATHS.defaultThumbnail : null,
            gcodeFile: null,
            locked: false,
          },
        ]
      : [];

  // Filaments
  const colors = arr(projectSettings, 'filament_colour');
  const types = arr(projectSettings, 'filament_type');
  const ids = arr(projectSettings, 'filament_settings_id');
  const vendors = arr(projectSettings, 'filament_vendor');
  const filamentCount = Math.max(colors.length, types.length, ids.length);
  const filaments: FilamentInfo[] = [];
  for (let i = 0; i < filamentCount; i += 1) {
    const use = sliceInfo?.filamentUse.get(i + 1);
    filaments.push({
      index: i + 1,
      color: colors[i] ?? use?.color ?? null,
      type: types[i] ?? use?.type ?? null,
      settingsId: ids[i] ?? null,
      vendor: vendors[i] ?? null,
      usedGrams: use?.g ?? null,
      usedMeters: use?.m ?? null,
    });
  }
  if (filamentCount === 0 && sliceInfo && sliceInfo.filamentUse.size > 0) {
    for (const [id, use] of [...sliceInfo.filamentUse.entries()].sort((a, b) => a[0] - b[0])) {
      filaments.push({ index: id, color: use.color, type: use.type, settingsId: null, vendor: null, usedGrams: use.g, usedMeters: use.m });
    }
  }
  const maxExtruderRef = Math.max(
    0,
    ...objects.flatMap((o) => [o.extruder ?? 0, ...o.volumes.map((v) => v.extruder ?? 0)])
  );
  if (filaments.length > 0 && maxExtruderRef > filaments.length) {
    warnings.push(`Object tham chiếu filament ${maxExtruderRef} nhưng dự án chỉ khai báo ${filaments.length} filament`);
  }

  const sourceMachine: SourceMachineInfo = {
    printerModel: scalar(projectSettings, 'printer_model'),
    printerSettingsId: scalar(projectSettings, 'printer_settings_id'),
    printSettingsId: scalar(projectSettings, 'print_settings_id'),
    nozzleDiameters: arr(projectSettings, 'nozzle_diameter').map(Number).filter(Number.isFinite),
    printableArea: projectSettings?.printable_area !== undefined ? arr(projectSettings, 'printable_area') : null,
    printableHeight: numOrNull(scalar(projectSettings, 'printable_height')),
  };

  const allNames = archive.entries.map((e) => e.name);
  const thumbnails = allNames.filter((n) => /\.(png|jpe?g)$/i.test(n));
  const gcodeEntries = allNames.filter((n) => PATHS.plateGcode.test(n));
  const referencedModels = new Set(modelFiles.keys());
  const unknownEntries = allNames.filter(
    (n) => !referencedModels.has(n) && !KNOWN_ENTRY_PATTERNS.some((re) => re.test(n))
  );

  if (kind === 'sliced_gcode_3mf') {
    warnings.push(
      'File chứa G-code đã slice cho máy nguồn. G-code này KHÔNG được dùng cho máy đích; cần slice lại từ mesh.'
    );
  }
  if (objects.length === 0) warnings.push('Không tìm thấy object nào có mesh trong gói.');

  const paint = objects.reduce((p, o) => mergePaint(p, o.paint), emptyPaint());
  const analysis: ThreeMfAnalysis = {
    kind,
    kindReasons: reasons,
    application,
    entries: archive.entries.map((e) => ({ path: e.name, compressedSize: e.compressedSize, uncompressedSize: e.uncompressedSize })),
    objects,
    plates,
    filaments,
    sourceMachine,
    projectSettingsPresent: projectSettings !== null,
    projectSettingsKeyCount: projectSettings ? Object.keys(projectSettings).length : 0,
    thumbnails,
    gcodeEntries,
    unknownEntries,
    modelMetadata: root.metadata,
    layerHeightProfilePresent: archive.byName.has(PATHS.layerHeightsProfile),
    layerConfigRangesPresent: archive.byName.has(PATHS.layerConfigRanges),
    customGcodePerLayerPresent: archive.byName.has(PATHS.customGcodePerLayer),
    totals: {
      objects: objects.length,
      volumes: objects.reduce((s, o) => s + o.volumes.length, 0),
      modifiers: objects.reduce((s, o) => s + o.modifierCount, 0),
      vertices: objects.reduce((s, o) => s + o.volumes.reduce((t, v) => t + v.mesh.vertexCount, 0), 0),
      triangles: objects.reduce((s, o) => s + o.volumes.reduce((t, v) => t + v.mesh.triangleCount, 0), 0),
      buildItems: root.buildItems.length,
    },
    paint,
    geometryHash: combineHashes(objects.map((o) => `${o.id}:${o.mesh.geometryHash}`)),
    warnings,
  };
  return { analysis, projectSettings, archive, modelFiles };
}
