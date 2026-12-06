import type {
  PrinterTarget,
  PrinterTargetId,
  PrinterTargetSummary,
  ProfileSource,
  SourcedValue,
  TargetFilamentProfile,
} from '../../../shared/printing/types';
import { hasProfile, numberAt, resolveProfile, stringAt, type ResolvedProfile } from './resolver';
import { ORCA_PR13259, ORCA_SNAPMAKER_U1, type ProfileSourcePin } from './sources';

/**
 * Máy đích: Flashforge Creator 5 / Creator 5 Pro (OrcaSlicer PR #13259 @ ab05406…) và Snapmaker U1
 * (OrcaSlicer main @ e20db29…). MỌI thông số lấy từ profile chính thức đã ghim, kèm file nguồn.
 * Thông số không có trong profile (nhiệt độ đầu phun/bàn tối đa của phần cứng) để trống + cảnh báo.
 */

/** Mọi đường kính đầu phun DoToApp hỗ trợ (hợp của các máy); máy cụ thể xem `targetNozzles()`. */
export const NOZZLE_VARIANTS = [0.2, 0.4, 0.6, 0.8] as const;
export type NozzleVariant = (typeof NOZZLE_VARIANTS)[number];

interface TargetDef {
  displayName: string;
  vendor: 'Flashforge' | 'Snapmaker';
  /** Nguồn profile chính thức đã ghim (sources.ts). */
  source: ProfileSourcePin;
  nozzles: readonly NozzleVariant[];
  machineName: (nozzle: NozzleVariant) => string;
  /** Profile process mặc định theo đường kính đầu phun (default_print_profile của máy). */
  processByNozzle: Partial<Record<NozzleVariant, string>>;
  /** Tên gốc các profile filament đã vendor (không kèm hậu tố máy). */
  filamentBases: readonly string[];
  filamentName: (base: string, nozzle: NozzleVariant) => string;
  /** Loại vật liệu nguồn → profile filament (chọn theo filament_type, chưa hiệu chuẩn). */
  materialToBase: Record<string, string>;
}

const FLASHFORGE_PROCESS: Partial<Record<NozzleVariant, string>> = {
  0.4: '0.20mm Standard @FF C5',
  0.6: '0.30mm Standard @FF C5 0.6 nozzle',
  0.8: '0.4mm Standard @FF C5 0.8 nozzle',
};

/** Các profile filament Flashforge đã vendor (tên gốc, không kèm hậu tố máy). */
const FLASHFORGE_FILAMENTS = [
  'Flashforge PLA Basic',
  'Flashforge HS PLA',
  'Flashforge PETG Pro',
  'Flashforge PETG Transparent',
  'Flashforge HS PETG',
  'Flashforge ABS Basic',
  'Flashforge TPU-95A',
  'Generic PLA',
] as const;

const FLASHFORGE_MATERIALS: Record<string, string> = {
  PLA: 'Flashforge PLA Basic',
  'PLA-HS': 'Flashforge HS PLA',
  PETG: 'Flashforge PETG Pro',
  'PETG-HF': 'Flashforge HS PETG',
  ABS: 'Flashforge ABS Basic',
  TPU: 'Flashforge TPU-95A',
  'TPU-95A': 'Flashforge TPU-95A',
};

/** Filament Snapmaker U1 đã vendor. Generic * có bản riêng theo đầu phun; Snapmaker ABS/ASA chỉ có bản 0.4. */
const SNAPMAKER_U1_FILAMENTS = [
  'Generic PLA',
  'Generic PLA High Speed',
  'Generic PLA-CF',
  'Generic PETG',
  'Generic PETG HF',
  'Generic PETG-CF',
  'Generic TPU',
  'Snapmaker ABS',
  'Snapmaker ASA',
] as const;

const SNAPMAKER_U1_MATERIALS: Record<string, string> = {
  PLA: 'Generic PLA',
  'PLA-HS': 'Generic PLA High Speed',
  'PLA-CF': 'Generic PLA-CF',
  PETG: 'Generic PETG',
  'PETG-HF': 'Generic PETG HF',
  'PETG-CF': 'Generic PETG-CF',
  ABS: 'Snapmaker ABS',
  ASA: 'Snapmaker ASA',
  TPU: 'Generic TPU',
  'TPU-95A': 'Generic TPU',
};

const TARGET_DEFS: Record<PrinterTargetId, TargetDef> = {
  flashforge_creator_5: {
    displayName: 'Flashforge Creator 5',
    vendor: 'Flashforge',
    source: ORCA_PR13259,
    nozzles: [0.4, 0.6, 0.8],
    machineName: (n) => `Flashforge Creator 5 ${n} nozzle`,
    processByNozzle: FLASHFORGE_PROCESS,
    filamentBases: FLASHFORGE_FILAMENTS,
    filamentName: (base) => `${base} @FF C5`,
    materialToBase: FLASHFORGE_MATERIALS,
  },
  flashforge_creator_5_pro: {
    displayName: 'Flashforge Creator 5 Pro',
    vendor: 'Flashforge',
    source: ORCA_PR13259,
    nozzles: [0.4, 0.6, 0.8],
    machineName: (n) => `Flashforge Creator 5 Pro ${n} nozzle`,
    processByNozzle: FLASHFORGE_PROCESS,
    filamentBases: FLASHFORGE_FILAMENTS,
    filamentName: (base) => `${base} @FF C5P`,
    materialToBase: FLASHFORGE_MATERIALS,
  },
  snapmaker_u1: {
    displayName: 'Snapmaker U1',
    vendor: 'Snapmaker',
    source: ORCA_SNAPMAKER_U1,
    nozzles: [0.2, 0.4, 0.6, 0.8],
    machineName: (n) => `Snapmaker U1 (${n} nozzle)`,
    processByNozzle: {
      0.2: '0.10 Standard @Snapmaker U1 (0.2 nozzle)',
      0.4: '0.20 Standard @Snapmaker U1 (0.4 nozzle)',
      0.6: '0.30 Standard @Snapmaker U1 (0.6 nozzle)',
      0.8: '0.40 Standard @Snapmaker U1 (0.8 nozzle)',
    },
    filamentBases: SNAPMAKER_U1_FILAMENTS,
    filamentName: (base, n) => (base.startsWith('Snapmaker ') ? `${base} @U1` : `${base} @U1 ${n} nozzle`),
    materialToBase: SNAPMAKER_U1_MATERIALS,
  },
};

export const PRINTER_TARGET_IDS = Object.keys(TARGET_DEFS) as PrinterTargetId[];

export function isPrinterTargetId(value: unknown): value is PrinterTargetId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(TARGET_DEFS, value);
}

/** Đường kính đầu phun máy này có profile chính thức. */
export function targetNozzles(id: PrinterTargetId): readonly NozzleVariant[] {
  return TARGET_DEFS[id].nozzles;
}

export function isNozzleSupported(id: PrinterTargetId, nozzle: number): nozzle is NozzleVariant {
  return (TARGET_DEFS[id].nozzles as readonly number[]).includes(nozzle);
}

export function targetVendor(id: PrinterTargetId): TargetDef['vendor'] {
  return TARGET_DEFS[id].vendor;
}

export function targetProfileSource(id: PrinterTargetId): ProfileSourcePin {
  return TARGET_DEFS[id].source;
}

/** Danh sách mã máy hợp lệ, dùng cho thông báo lỗi. */
export function printerTargetIdList(): string {
  return PRINTER_TARGET_IDS.join(', ');
}

function assertNozzle(id: PrinterTargetId, nozzle: NozzleVariant): void {
  if (!isNozzleSupported(id, nozzle)) {
    throw new Error(`${TARGET_DEFS[id].displayName} không có profile đầu phun ${nozzle} mm (hỗ trợ: ${TARGET_DEFS[id].nozzles.join(', ')})`);
  }
}

function sourced<T>(value: T | null, source: ProfileSource | null, missing: string): SourcedValue<T> {
  return value === null ? { value: null, source: null, warning: missing } : { value, source, warning: null };
}

export function machineProfileName(id: PrinterTargetId, nozzle: NozzleVariant = 0.4): string {
  assertNozzle(id, nozzle);
  return TARGET_DEFS[id].machineName(nozzle);
}

export function processProfileName(id: PrinterTargetId, nozzle: NozzleVariant = 0.4): string {
  assertNozzle(id, nozzle);
  const name = TARGET_DEFS[id].processByNozzle[nozzle];
  if (!name) throw new Error(`Chưa có profile process cho ${TARGET_DEFS[id].displayName} đầu phun ${nozzle} mm`);
  return name;
}

export function filamentProfileName(id: PrinterTargetId, base: string, nozzle: NozzleVariant = 0.4): string {
  return TARGET_DEFS[id].filamentName(base, nozzle);
}

/** Profile filament (đã vendor) của máy này, đúng đầu phun, cho một loại vật liệu nguồn; không có → null. */
export function targetFilamentFor(id: PrinterTargetId, sourceType: string | null, nozzle: NozzleVariant = 0.4): string | null {
  if (!sourceType) return null;
  const map = TARGET_DEFS[id].materialToBase;
  const key = sourceType.trim().toUpperCase();
  const base = map[key] ?? map[key.split(/[\s-]/)[0]];
  if (!base) return null;
  const name = filamentProfileName(id, base, nozzle);
  return isFilamentAvailable(id, name, nozzle) ? name : null;
}

/**
 * Profile filament có trong dữ liệu đã ghim VÀ dùng được cho máy + đầu phun này: nếu profile khai báo
 * compatible_printers thì phải chứa tên profile máy (vd. "Snapmaker ABS @U1" chỉ dành cho đầu phun 0.4).
 */
function isFilamentAvailable(id: PrinterTargetId, name: string, nozzle: NozzleVariant): boolean {
  if (!hasProfile(name)) return false;
  const compatible = resolveProfile(name).values.compatible_printers;
  if (!Array.isArray(compatible) || compatible.length === 0) return true;
  return compatible.includes(machineProfileName(id, nozzle));
}

/** Các profile filament đã vendor cho máy + đầu phun này (chỉ những bản thực sự có). */
export function targetFilamentNames(id: PrinterTargetId, nozzle: NozzleVariant = 0.4): string[] {
  return TARGET_DEFS[id].filamentBases
    .map((b) => filamentProfileName(id, b, nozzle))
    .filter((name) => isFilamentAvailable(id, name, nozzle));
}

export function describeFilament(name: string): TargetFilamentProfile {
  const p = resolveProfile(name);
  const n = (key: string): SourcedValue<number> => {
    const { value, source } = numberAt(p, key);
    return sourced(value, source, `Profile "${name}" không có khoá ${key}`);
  };
  return {
    name,
    materialType: stringAt(p, 'filament_type').value,
    nozzleTemperature: n('nozzle_temperature'),
    nozzleTemperatureInitialLayer: n('nozzle_temperature_initial_layer'),
    nozzleTemperatureRangeLow: n('nozzle_temperature_range_low'),
    nozzleTemperatureRangeHigh: n('nozzle_temperature_range_high'),
    maxVolumetricSpeed: n('filament_max_volumetric_speed'),
    texturedPlateTemp: n('textured_plate_temp'),
    hotPlateTemp: n('hot_plate_temp'),
    density: n('filament_density'),
    sourceChain: p.chain,
  };
}

const targetCache = new Map<string, PrinterTarget>();

export function getPrinterTarget(id: PrinterTargetId, nozzle: NozzleVariant = 0.4): PrinterTarget {
  const cacheKey = `${id}@${nozzle}`;
  const cached = targetCache.get(cacheKey);
  if (cached) return cached;
  const def = TARGET_DEFS[id];
  const machineName = machineProfileName(id, nozzle);
  const processName = processProfileName(id, nozzle);
  const machine = resolveProfile(machineName);
  const process = resolveProfile(processName);
  const warnings: string[] = [];

  const mNum = (key: string, profile: ResolvedProfile = machine): SourcedValue<number> => {
    const { value, source } = numberAt(profile, key);
    return sourced(value, source, `Không có ${key} trong profile ${profile.name}`);
  };
  const mBool = (key: string, profile: ResolvedProfile = machine): SourcedValue<boolean> => {
    const { value, source } = stringAt(profile, key);
    return value === null
      ? { value: null, source: null, warning: `Không có ${key} trong profile ${profile.name}` }
      : { value: value === '1' || value === 'true', source, warning: null };
  };
  const mStr = (key: string): SourcedValue<string> => {
    const { value, source } = stringAt(machine, key);
    return sourced(value, source, `Không có ${key} trong profile ${machineName}`);
  };

  const nozzles = machine.values.nozzle_diameter;
  const toolheadCount: SourcedValue<number> = Array.isArray(nozzles)
    ? {
        value: nozzles.length,
        source: machine.provenance.nozzle_diameter ?? null,
        warning: null,
      }
    : { value: null, source: null, warning: 'Không xác định được số đầu in từ nozzle_diameter' };

  const areaRaw = machine.values.printable_area;
  let printableArea: PrinterTarget['printableArea'] = {
    value: null,
    source: null,
    warning: 'Không có printable_area',
  };
  if (Array.isArray(areaRaw)) {
    const pts = areaRaw.map((p) => String(p).split('x').map(Number));
    if (pts.every((p) => p.length === 2 && p.every(Number.isFinite))) {
      printableArea = {
        value: {
          minX: Math.min(...pts.map((p) => p[0])),
          minY: Math.min(...pts.map((p) => p[1])),
          maxX: Math.max(...pts.map((p) => p[0])),
          maxY: Math.max(...pts.map((p) => p[1])),
        },
        source: machine.provenance.printable_area ?? null,
        warning: null,
      };
    }
  }

  const maxNozzleTemperature: SourcedValue<number> = {
    value: null,
    source: null,
    warning:
      'Profile chính thức không khai báo nhiệt độ đầu phun tối đa của phần cứng; chỉ dùng giới hạn nozzle_temperature_range_high của từng filament.',
  };
  const maxBedTemperature: SourcedValue<number> = {
    value: null,
    source: null,
    warning: 'Profile chính thức không khai báo nhiệt độ bàn tối đa; không tự đặt giới hạn.',
  };
  warnings.push(maxNozzleTemperature.warning ?? '', maxBedTemperature.warning ?? '');

  const filamentProfiles = targetFilamentNames(id, nozzle).map((name) => describeFilament(name));

  const target: PrinterTarget = {
    id,
    displayName: def.displayName,
    machineProfileName: machineName,
    processProfileName: processName,
    nozzleDiameter: mNum('nozzle_diameter'),
    toolheadCount,
    printableArea,
    printableHeight: mNum('printable_height'),
    maxSpeedX: mNum('machine_max_speed_x'),
    maxSpeedY: mNum('machine_max_speed_y'),
    maxSpeedZ: mNum('machine_max_speed_z'),
    maxAccelExtruding: mNum('machine_max_acceleration_extruding'),
    maxAccelTravel: mNum('machine_max_acceleration_travel'),
    minLayerHeight: mNum('min_layer_height'),
    maxLayerHeight: mNum('max_layer_height'),
    gcodeFlavor: mStr('gcode_flavor'),
    nozzleType: mStr('nozzle_type'),
    chamberTemperatureControl: mBool('support_chamber_temp_control'),
    airFiltration: mBool('support_air_filtration'),
    standbyTemperatureDelta: mNum('standby_temperature_delta', process),
    oozePrevention: mBool('ooze_prevention', process),
    maxNozzleTemperature,
    maxBedTemperature,
    filamentProfiles,
    warnings: warnings.filter(Boolean),
  };
  targetCache.set(cacheKey, target);
  return target;
}

export function resolvedMachine(id: PrinterTargetId, nozzle: NozzleVariant = 0.4): ResolvedProfile {
  return resolveProfile(machineProfileName(id, nozzle));
}

export function resolvedProcess(id: PrinterTargetId, nozzle: NozzleVariant = 0.4): ResolvedProfile {
  return resolveProfile(processProfileName(id, nozzle));
}

export function listPrinterTargets(): PrinterTargetSummary[] {
  return PRINTER_TARGET_IDS.map((id) => {
    const t = getPrinterTarget(id);
    const a = t.printableArea.value;
    return {
      id,
      displayName: t.displayName,
      machineProfileName: t.machineProfileName,
      toolheadCount: t.toolheadCount.value,
      printableArea: a ? `${a.maxX - a.minX} × ${a.maxY - a.minY} mm` : 'không có nguồn',
      printableHeight: t.printableHeight.value,
      nozzles: [...TARGET_DEFS[id].nozzles],
      vendor: TARGET_DEFS[id].vendor,
      source: t.printableArea.source,
    };
  });
}
