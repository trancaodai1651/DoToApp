/**
 * Kiểu dữ liệu dùng chung cho phân hệ 3D Printing Studio (server + UI).
 * File này không được import thư viện Node để dùng được ở cả trình duyệt.
 */

/** Trạng thái trung thực của một khả năng / kết quả. Không bao giờ giả lập "thành công". */
export type CapabilityStatus =
  | 'available'
  | 'unavailable'
  | 'unsupported'
  | 'planned'
  | 'not_verified';

/** Nguồn gốc của một giá trị lấy từ profile chính thức (repo + commit + file). */
export interface ProfileSource {
  project: string;
  /** Tham chiếu (PR / tag) dùng để lấy file. */
  ref: string;
  commit: string;
  /** Đường dẫn file trong repo upstream. */
  file: string;
}

export interface SourcedValue<T> {
  value: T | null;
  source: ProfileSource | null;
  /** Lý do khi value = null (không có nguồn) hoặc cảnh báo kèm giá trị. */
  warning: string | null;
}

// ---------------------------------------------------------------------------
// 3MF analysis
// ---------------------------------------------------------------------------

export type ThreeMfKind =
  | 'standard_3mf'
  | 'bambu_project'
  | 'orca_project'
  | 'sliced_gcode_3mf'
  | 'unknown_3mf';

export type VolumeSubtype =
  | 'normal_part'
  | 'modifier_part'
  | 'negative_part'
  | 'support_enforcer'
  | 'support_blocker';

export interface TransformInfo {
  /** 12 số theo thứ tự thuộc tính `transform` của 3MF (m00 m01 m02 m10 ... m22 tx ty tz). */
  matrix: number[];
  translation: [number, number, number];
  scale: [number, number, number];
  /** Góc Euler XYZ (độ), suy ra từ ma trận sau khi chia tỉ lệ. */
  rotationDeg: [number, number, number];
}

export interface BoundingBox {
  min: [number, number, number];
  max: [number, number, number];
}

export interface PaintFlags {
  color: boolean;
  support: boolean;
  seam: boolean;
  fuzzySkin: boolean;
  colorTriangles: number;
  supportTriangles: number;
  seamTriangles: number;
  fuzzySkinTriangles: number;
}

export interface MeshStats {
  vertexCount: number;
  triangleCount: number;
  /** SHA-256 trên toạ độ đỉnh (float64) + chỉ số tam giác, theo thứ tự trong file. */
  geometryHash: string;
  bbox: BoundingBox | null;
}

export interface VolumeInfo {
  /** Thứ tự volume trong object (0-based) */
  index: number;
  name: string | null;
  subtype: VolumeSubtype;
  extruder: number | null;
  settings: Record<string, string>;
  /** Đường dẫn file mesh trong gói (vd. 3D/Objects/object_1.model) */
  meshPath: string;
  meshObjectId: string;
  componentTransform: TransformInfo | null;
  mesh: MeshStats;
  paint: PaintFlags;
}

export interface LayerRangeInfo {
  minZ: number;
  maxZ: number;
  settings: Record<string, string>;
}

export interface ObjectInfo {
  /** id object trong 3D/3dmodel.model */
  id: string;
  name: string | null;
  buildTransforms: TransformInfo[];
  printable: boolean;
  volumes: VolumeInfo[];
  extruder: number | null;
  settings: Record<string, string>;
  mesh: MeshStats;
  paint: PaintFlags;
  modifierCount: number;
  layerRanges: LayerRangeInfo[];
  variableLayerHeight: boolean;
  /** Hộp bao trong toạ độ thế giới (đã áp dụng transform build item đầu tiên). */
  worldBBox: BoundingBox | null;
}

export interface PlateInfo {
  index: number;
  name: string | null;
  objectIds: string[];
  instanceCount: number;
  thumbnail: string | null;
  gcodeFile: string | null;
  locked: boolean;
}

export interface FilamentInfo {
  /** 1-based như trong BambuStudio */
  index: number;
  color: string | null;
  type: string | null;
  settingsId: string | null;
  vendor: string | null;
  usedGrams: number | null;
  usedMeters: number | null;
}

export interface SourceMachineInfo {
  printerModel: string | null;
  printerSettingsId: string | null;
  printSettingsId: string | null;
  nozzleDiameters: number[];
  printableArea: string[] | null;
  printableHeight: number | null;
}

export interface ZipEntrySummary {
  path: string;
  compressedSize: number;
  uncompressedSize: number;
}

export interface ThreeMfAnalysis {
  kind: ThreeMfKind;
  kindReasons: string[];
  application: string | null;
  entries: ZipEntrySummary[];
  objects: ObjectInfo[];
  plates: PlateInfo[];
  filaments: FilamentInfo[];
  sourceMachine: SourceMachineInfo;
  projectSettingsPresent: boolean;
  projectSettingsKeyCount: number;
  thumbnails: string[];
  gcodeEntries: string[];
  unknownEntries: string[];
  modelMetadata: { name: string; value: string }[];
  layerHeightProfilePresent: boolean;
  layerConfigRangesPresent: boolean;
  customGcodePerLayerPresent: boolean;
  totals: {
    objects: number;
    volumes: number;
    modifiers: number;
    vertices: number;
    triangles: number;
    buildItems: number;
  };
  paint: PaintFlags;
  geometryHash: string;
  warnings: string[];
}

// ---------------------------------------------------------------------------
// Printer targets
// ---------------------------------------------------------------------------

export type PrinterTargetId = 'flashforge_creator_5' | 'flashforge_creator_5_pro' | 'snapmaker_u1';

export interface TargetFilamentProfile {
  name: string;
  materialType: string | null;
  nozzleTemperature: SourcedValue<number>;
  nozzleTemperatureInitialLayer: SourcedValue<number>;
  nozzleTemperatureRangeLow: SourcedValue<number>;
  nozzleTemperatureRangeHigh: SourcedValue<number>;
  maxVolumetricSpeed: SourcedValue<number>;
  texturedPlateTemp: SourcedValue<number>;
  hotPlateTemp: SourcedValue<number>;
  density: SourcedValue<number>;
  sourceChain: ProfileSource[];
}

export interface PrinterTarget {
  id: PrinterTargetId;
  displayName: string;
  machineProfileName: string;
  processProfileName: string;
  nozzleDiameter: SourcedValue<number>;
  toolheadCount: SourcedValue<number>;
  printableArea: SourcedValue<{ minX: number; minY: number; maxX: number; maxY: number }>;
  printableHeight: SourcedValue<number>;
  maxSpeedX: SourcedValue<number>;
  maxSpeedY: SourcedValue<number>;
  maxSpeedZ: SourcedValue<number>;
  maxAccelExtruding: SourcedValue<number>;
  maxAccelTravel: SourcedValue<number>;
  minLayerHeight: SourcedValue<number>;
  maxLayerHeight: SourcedValue<number>;
  gcodeFlavor: SourcedValue<string>;
  nozzleType: SourcedValue<string>;
  chamberTemperatureControl: SourcedValue<boolean>;
  airFiltration: SourcedValue<boolean>;
  standbyTemperatureDelta: SourcedValue<number>;
  oozePrevention: SourcedValue<boolean>;
  /** Không có trong profile chính thức → value null kèm cảnh báo. */
  maxNozzleTemperature: SourcedValue<number>;
  maxBedTemperature: SourcedValue<number>;
  filamentProfiles: TargetFilamentProfile[];
  warnings: string[];
}

export interface PrinterTargetSummary {
  id: PrinterTargetId;
  displayName: string;
  machineProfileName: string;
  toolheadCount: number | null;
  printableArea: string;
  printableHeight: number | null;
  /** Đường kính đầu phun có profile chính thức (mm). */
  nozzles: number[];
  /** Hãng (để hiển thị nhãn nguồn profile). */
  vendor: string;
  source: ProfileSource | null;
}

// ---------------------------------------------------------------------------
// Settings conversion
// ---------------------------------------------------------------------------

export type SettingValue = string | string[];
export type SettingClass = 'A_portable' | 'B_calibrated' | 'C_machine' | 'D_unsupported';
export type SettingAction = 'keep' | 'target_default' | 'auto' | 'override';
export type SettingRowStatus =
  | 'kept'
  | 'replaced'
  | 'clamped'
  | 'overridden'
  | 'removed_unsupported'
  | 'missing_target_value';

export interface SettingRow {
  key: string;
  settingClass: SettingClass;
  knownBambuKey: boolean;
  original: SettingValue | null;
  targetDefault: SettingValue | null;
  targetDefaultSource: ProfileSource | null;
  target: SettingValue | null;
  action: SettingAction;
  status: SettingRowStatus;
  warning: string | null;
}

export interface SettingsComparison {
  targetId: PrinterTargetId;
  rows: SettingRow[];
  counts: Record<SettingClass, number>;
  warnings: string[];
}

export interface SettingDecision {
  key: string;
  action: SettingAction;
  /** Chỉ dùng khi action = 'override' */
  value?: SettingValue;
}

/** Preset phổ dụng có kế thừa: printer → nozzle → filament → toolhead → quality. */
export interface UniversalPresetLayer {
  level: 'printer' | 'nozzle' | 'filament' | 'toolhead' | 'quality';
  name: string;
  values: Record<string, SettingValue>;
  source: ProfileSource | null;
}

export interface UniversalPreset {
  schema: 'doto.universal-preset/1';
  name: string;
  targetId: PrinterTargetId;
  calibrated: false;
  createdAt: string;
  layers: UniversalPresetLayer[];
  resolved: Record<string, SettingValue>;
}

// ---------------------------------------------------------------------------
// Tool mapping
// ---------------------------------------------------------------------------

export interface ToolAssignmentInput {
  /** 1-based index nguồn */
  sourceFilament: number;
  /** 0..3 */
  tool: number;
}

export interface ToolheadPlan {
  tool: number;
  label: string;
  sourceFilaments: number[];
  colors: string[];
  materialTypes: string[];
  targetFilamentProfile: string | null;
  nozzleTemperature: SourcedValue<number>;
  standbyTemperature: SourcedValue<number>;
  warnings: string[];
}

export interface ToolMapResult {
  status: 'ok' | 'needs_remap' | 'error';
  targetId: PrinterTargetId;
  toolheadCount: number;
  sourceFilamentCount: number;
  assignments: { sourceFilament: number; tool: number; color: string | null; type: string | null }[];
  tools: ToolheadPlan[];
  mergedColors: { tool: number; colors: string[] }[];
  errors: string[];
  warnings: string[];
}

// ---------------------------------------------------------------------------
// Compatibility report
// ---------------------------------------------------------------------------

export interface CompatibilityReport {
  schema: 'doto.printing.compat-report/1';
  generatedAt: string;
  source: { fileName: string; sha256: string; kind: ThreeMfKind };
  output: { fileName: string; sha256: string } | null;
  target: {
    id: PrinterTargetId;
    displayName: string;
    machineProfile: string;
    processProfile: string;
    profileSources: ProfileSource[];
  };
  verdict: 'converted_requires_slicing' | 'blocked';
  blockers: string[];
  counts: {
    objectsBefore: number;
    objectsAfter: number | null;
    volumesBefore: number;
    volumesAfter: number | null;
    platesBefore: number;
    platesAfter: number | null;
    verticesBefore: number;
    verticesAfter: number | null;
    trianglesBefore: number;
    trianglesAfter: number | null;
    filamentsBefore: number;
    filamentsAfter: number | null;
  };
  geometryHashBefore: string;
  geometryHashAfter: string | null;
  geometryHashEqual: boolean | null;
  transformsEqual: boolean | null;
  paintPreserved: boolean | null;
  colorsBefore: string[];
  colorsAfter: string[] | null;
  bounds: {
    status: 'ok' | 'exceeds' | 'unknown';
    targetVolume: string;
    oversizeObjects: { id: string; name: string | null; size: [number, number, number] }[];
    note: string;
  };
  settings: {
    counts: Record<SettingClass, number>;
    statusCounts: Record<string, number>;
    rows: SettingRow[];
  };
  unsupported: string[];
  toolMap: ToolMapResult;
  removedEntries: string[];
  modifiedEntries: string[];
  addedEntries: string[];
  slicing: { status: CapabilityStatus | 'not_run'; note: string };
  warnings: string[];
}

// ---------------------------------------------------------------------------
// G-code validation
// ---------------------------------------------------------------------------

export interface GcodeIssue {
  line: number;
  severity: 'error' | 'warning' | 'info';
  code: string;
  message: string;
}

export interface GcodeValidationReport {
  status: 'pass' | 'warning' | 'fail';
  targetId: PrinterTargetId;
  lineCount: number;
  moveCount: number;
  extrudingBounds: BoundingBox | null;
  toolSequence: number[];
  toolChangeCount: number;
  maxNozzleTempSeen: number | null;
  maxBedTempSeen: number | null;
  commandCounts: Record<string, number>;
  unknownCommands: string[];
  issues: GcodeIssue[];
  /** Không chạy thực tế trên máy in — chỉ kiểm tra tĩnh. */
  note: string;
}

// ---------------------------------------------------------------------------
// Cost
// ---------------------------------------------------------------------------

export interface CostInput {
  currency: string;
  filaments: { label: string; grams: number; pricePerKg: number }[];
  printHours: number;
  powerWatts: number;
  electricityPricePerKwh: number;
  machinePrice: number;
  machineLifetimeHours: number;
  maintenancePerHour: number;
  laborHours: number;
  laborRatePerHour: number;
  failureRatePercent: number;
  marginPercent: number;
}

export interface CostBreakdown {
  currency: string;
  filamentCost: number;
  filamentLines: { label: string; grams: number; cost: number }[];
  energyKwh: number;
  energyCost: number;
  machineWearCost: number;
  maintenanceCost: number;
  laborCost: number;
  failureAllowance: number;
  subtotal: number;
  margin: number;
  price: number;
}

// ---------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------

export interface PrintPreset {
  id: string;
  name: string;
  material: string;
  description: string;
  calibrated: false;
  builtIn: boolean;
  targetId: PrinterTargetId;
  baseFilamentProfile: string;
  baseProcessProfile: string;
  values: Record<string, number | string>;
  /** Giới hạn đã dùng để kiểm tra giá trị (kèm nguồn). */
  limits: Record<string, { min: number | null; max: number | null; source: ProfileSource | null }>;
  notes: string[];
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Slicer / devices / projects
// ---------------------------------------------------------------------------

export interface SlicerStatus {
  status: 'available' | 'available_without_target_profiles' | 'unavailable';
  executablePath: string | null;
  version: string | null;
  searched: string[];
  vendorProfilesFound: boolean;
  guidance: string[];
  upstream: { project: string; tag: string; commit: string };
}

export interface SliceJobInfo {
  jobId: string;
  projectId: string;
  status: 'running' | 'succeeded' | 'failed' | 'cancelled' | 'timeout';
  startedAt: string;
  finishedAt: string | null;
  exitCode: number | null;
  exitMeaning: string | null;
  outputFiles: string[];
  logTail: string;
}

export interface DeviceCapability {
  action: string;
  status: CapabilityStatus;
  reason: string;
  requiresApproval: boolean;
}

export interface DeviceAdapterInfo {
  id: 'bambu' | 'flashforge' | 'snapmaker';
  displayName: string;
  connection: 'not_connected';
  capabilities: DeviceCapability[];
  documentation: string[];
}

export interface PrintingProjectSummary {
  id: string;
  fileName: string;
  createdAt: string;
  sizeBytes: number;
  sha256: string;
  kind: ThreeMfKind | 'stl' | 'obj';
  outputs: string[];
}
