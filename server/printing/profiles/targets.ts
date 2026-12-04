import type {
  PrinterTarget,
  PrinterTargetId,
  PrinterTargetSummary,
  ProfileSource,
  SourcedValue,
  TargetFilamentProfile,
} from '../../../shared/printing/types';
import { numberAt, resolveProfile, stringAt, type ResolvedProfile } from './resolver';

/**
 * Máy đích Flashforge Creator 5 / Creator 5 Pro.
 * MỌI thông số lấy từ profile chính thức (OrcaSlicer PR #13259 @ ab05406…), kèm file nguồn.
 * Thông số không có trong profile (nhiệt độ đầu phun/bàn tối đa của phần cứng) để trống + cảnh báo.
 */

export const NOZZLE_VARIANTS = [0.4, 0.6, 0.8] as const;
export type NozzleVariant = (typeof NOZZLE_VARIANTS)[number];

const TARGET_DEFS: Record<PrinterTargetId, { displayName: string; machinePrefix: string; filamentSuffix: string }> = {
  flashforge_creator_5: {
    displayName: 'Flashforge Creator 5',
    machinePrefix: 'Flashforge Creator 5',
    filamentSuffix: '@FF C5',
  },
  flashforge_creator_5_pro: {
    displayName: 'Flashforge Creator 5 Pro',
    machinePrefix: 'Flashforge Creator 5 Pro',
    filamentSuffix: '@FF C5P',
  },
};

/** Profile process mặc định theo đường kính đầu phun (đều nằm trong PR #13259). */
const PROCESS_BY_NOZZLE: Record<NozzleVariant, string> = {
  0.4: '0.20mm Standard @FF C5',
  0.6: '0.30mm Standard @FF C5 0.6 nozzle',
  0.8: '0.4mm Standard @FF C5 0.8 nozzle',
};

/** Các profile filament Flashforge đã vendor (tên gốc, không kèm hậu tố máy). */
export const VENDORED_FILAMENT_BASES = [
  'Flashforge PLA Basic',
  'Flashforge HS PLA',
  'Flashforge PETG Pro',
  'Flashforge PETG Transparent',
  'Flashforge HS PETG',
  'Flashforge ABS Basic',
  'Flashforge TPU-95A',
  'Generic PLA',
] as const;

/** Ánh xạ loại vật liệu nguồn → profile filament Flashforge (chọn theo filament_type, chưa hiệu chuẩn). */
const MATERIAL_TO_BASE: Record<string, (typeof VENDORED_FILAMENT_BASES)[number]> = {
  PLA: 'Flashforge PLA Basic',
  'PLA-HS': 'Flashforge HS PLA',
  PETG: 'Flashforge PETG Pro',
  'PETG-HF': 'Flashforge HS PETG',
  ABS: 'Flashforge ABS Basic',
  TPU: 'Flashforge TPU-95A',
  'TPU-95A': 'Flashforge TPU-95A',
};

export function isPrinterTargetId(value: unknown): value is PrinterTargetId {
  return value === 'flashforge_creator_5' || value === 'flashforge_creator_5_pro';
}

function sourced<T>(value: T | null, source: ProfileSource | null, missing: string): SourcedValue<T> {
  return value === null ? { value: null, source: null, warning: missing } : { value, source, warning: null };
}

export function machineProfileName(id: PrinterTargetId, nozzle: NozzleVariant = 0.4): string {
  return `${TARGET_DEFS[id].machinePrefix} ${nozzle} nozzle`;
}

export function processProfileName(nozzle: NozzleVariant = 0.4): string {
  return PROCESS_BY_NOZZLE[nozzle];
}

export function filamentProfileName(id: PrinterTargetId, base: string): string {
  return `${base} ${TARGET_DEFS[id].filamentSuffix}`;
}

export function targetFilamentFor(id: PrinterTargetId, sourceType: string | null): string | null {
  if (!sourceType) return null;
  const key = sourceType.trim().toUpperCase();
  const base = MATERIAL_TO_BASE[key] ?? MATERIAL_TO_BASE[key.split(/[\s-]/)[0]];
  return base ? filamentProfileName(id, base) : null;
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
  const processName = processProfileName(nozzle);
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

  const filamentProfiles = VENDORED_FILAMENT_BASES.map((base) => describeFilament(filamentProfileName(id, base)));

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

export function resolvedProcess(nozzle: NozzleVariant = 0.4): ResolvedProfile {
  return resolveProfile(processProfileName(nozzle));
}

export function listPrinterTargets(): PrinterTargetSummary[] {
  return (Object.keys(TARGET_DEFS) as PrinterTargetId[]).map((id) => {
    const t = getPrinterTarget(id);
    const a = t.printableArea.value;
    return {
      id,
      displayName: t.displayName,
      machineProfileName: t.machineProfileName,
      toolheadCount: t.toolheadCount.value,
      printableArea: a ? `${a.maxX - a.minX} × ${a.maxY - a.minY} mm` : 'không có nguồn',
      printableHeight: t.printableHeight.value,
      source: t.printableArea.source,
    };
  });
}
