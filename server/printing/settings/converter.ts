import type {
  PrinterTargetId,
  ProfileSource,
  SettingAction,
  SettingClass,
  SettingDecision,
  SettingRow,
  SettingRowStatus,
  SettingValue,
  SettingsComparison,
  UniversalPreset,
  UniversalPresetLayer,
} from '../../../shared/printing/types';
import { resolveProfile, toSettingValue, type ResolvedProfile } from '../profiles/resolver';
import {
  getPrinterTarget,
  resolvedMachine,
  resolvedProcess,
  type NozzleVariant,
} from '../profiles/targets';
import { classifySettingKey, isAccelerationKey, isMotionSpeedKey } from './classify';

export type ProjectSettingsMap = Record<string, SettingValue>;

export interface ConversionContext {
  targetId: PrinterTargetId;
  nozzle?: NozzleVariant;
  /** Profile filament đích cho TỪNG filament nguồn (index 0 ↔ filament 1). null = không có profile khớp. */
  filamentProfiles: (string | null)[];
  decisions?: SettingDecision[];
}

/** Khoá meta không đưa vào bảng so sánh (writer tự xử lý). */
const ROW_EXCLUDED = new Set(['name', 'from', 'version', 'type', 'setting_id', 'instantiation', 'is_custom_defined']);
/** Khoá trùng giữa nhiều profile (machine/process/filament) — không lấy làm giá trị đích. */
const NON_TARGET_KEYS = new Set([
  'compatible_printers',
  'compatible_printers_condition',
  'compatible_prints',
  'compatible_prints_condition',
  'different_settings_to_system',
]);

interface TargetValue {
  value: SettingValue;
  source: ProfileSource | null;
}

function firstScalar(v: unknown): string {
  return Array.isArray(v) ? String(v[0] ?? '') : String(v ?? '');
}

function buildTargetMap(ctx: ConversionContext): { map: Map<string, TargetValue>; warnings: string[] } {
  const warnings: string[] = [];
  const nozzle = ctx.nozzle ?? 0.4;
  const machine = resolvedMachine(ctx.targetId, nozzle);
  const process = resolvedProcess(ctx.targetId, nozzle);
  const map = new Map<string, TargetValue>();
  const put = (profile: ResolvedProfile) => {
    for (const [key, value] of Object.entries(profile.values)) {
      if (ROW_EXCLUDED.has(key) || NON_TARGET_KEYS.has(key) || key === 'inherits') continue;
      map.set(key, { value: toSettingValue(value), source: profile.provenance[key] ?? null });
    }
  };
  put(machine);
  put(process);

  const filaments: (ResolvedProfile | null)[] = ctx.filamentProfiles.map((name) => {
    if (!name) return null;
    try {
      return resolveProfile(name);
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : String(error));
      return null;
    }
  });
  const filamentKeys = new Set<string>();
  for (const f of filaments) {
    if (!f) continue;
    for (const key of Object.keys(f.values)) {
      if (!ROW_EXCLUDED.has(key) && !NON_TARGET_KEYS.has(key) && key !== 'inherits') filamentKeys.add(key);
    }
  }
  const missing = filaments
    .map((f, i) => (f ? null : i + 1))
    .filter((v): v is number => v !== null);
  if (missing.length > 0) {
    warnings.push(
      `Filament ${missing.join(', ')} không có profile filament của máy đích khớp — các khoá filament giữ giá trị nguồn (đã kẹp) cho tới khi người dùng chọn profile.`
    );
  }
  for (const key of filamentKeys) {
    if (missing.length > 0) continue; // không ghép mảng thiếu phần tử
    const arr = filaments.map((f) => firstScalar((f as ResolvedProfile).values[key]));
    const src = (filaments[0] as ResolvedProfile).provenance[key] ?? null;
    map.set(key, { value: arr, source: src });
  }
  map.set('inherits', { value: '', source: null });
  return { map, warnings };
}

interface ClampContext {
  maxXY: number | null;
  maxZ: number | null;
  maxAccel: number | null;
  maxTravelAccel: number | null;
  minLayer: number | null;
  maxLayer: number | null;
  chamberSupported: boolean | null;
  perFilament: { low: number | null; high: number | null; maxVol: number | null }[];
  maxE: number | null;
}

function clampContext(ctx: ConversionContext): ClampContext {
  const t = getPrinterTarget(ctx.targetId, ctx.nozzle ?? 0.4);
  const machine = resolvedMachine(ctx.targetId, ctx.nozzle ?? 0.4);
  const maxE = Number(firstScalar(machine.values.machine_max_speed_e));
  return {
    maxXY:
      t.maxSpeedX.value !== null && t.maxSpeedY.value !== null ? Math.min(t.maxSpeedX.value, t.maxSpeedY.value) : null,
    maxZ: t.maxSpeedZ.value,
    maxAccel: t.maxAccelExtruding.value,
    maxTravelAccel: t.maxAccelTravel.value,
    minLayer: t.minLayerHeight.value,
    maxLayer: t.maxLayerHeight.value,
    chamberSupported: t.chamberTemperatureControl.value,
    maxE: Number.isFinite(maxE) && maxE > 0 ? maxE : null,
    perFilament: ctx.filamentProfiles.map((name) => {
      if (!name) return { low: null, high: null, maxVol: null };
      const f = t.filamentProfiles.find((p) => p.name === name) ?? null;
      if (f) {
        return {
          low: f.nozzleTemperatureRangeLow.value,
          high: f.nozzleTemperatureRangeHigh.value,
          maxVol: f.maxVolumetricSpeed.value,
        };
      }
      try {
        const p = resolveProfile(name);
        const num = (k: string) => {
          const n = Number(firstScalar(p.values[k]));
          return Number.isFinite(n) ? n : null;
        };
        return { low: num('nozzle_temperature_range_low'), high: num('nozzle_temperature_range_high'), maxVol: num('filament_max_volumetric_speed') };
      } catch {
        return { low: null, high: null, maxVol: null };
      }
    }),
  };
}

function clampNumber(v: number, min: number | null, max: number | null): number {
  let out = v;
  if (min !== null && out < min) out = min;
  if (max !== null && out > max) out = max;
  return out;
}

function fmt(n: number): string {
  return String(Math.round(n * 10000) / 10000);
}

/** Kẹp giá trị theo giới hạn máy đích. Trả về giá trị mới + ghi chú nếu bị kẹp. */
export function clampSetting(key: string, value: SettingValue, cc: ClampContext): { value: SettingValue; notes: string[] } {
  const notes: string[] = [];
  const apply = (raw: string, index: number): string => {
    if (raw === '' || raw === 'nil' || raw.endsWith('%')) return raw;
    const n = Number(raw);
    if (!Number.isFinite(n)) return raw;
    let min: number | null = null;
    let max: number | null = null;
    let label = '';
    if (key === 'travel_speed_z') {
      max = cc.maxZ;
      label = 'machine_max_speed_z';
    } else if (key === 'retraction_speed' || key === 'deretraction_speed') {
      max = cc.maxE;
      label = 'machine_max_speed_e';
    } else if (isMotionSpeedKey(key)) {
      max = cc.maxXY;
      label = 'machine_max_speed_x/y';
    } else if (key === 'travel_acceleration' || key === 'initial_layer_travel_acceleration') {
      max = cc.maxTravelAccel;
      label = 'machine_max_acceleration_travel';
    } else if (isAccelerationKey(key)) {
      max = cc.maxAccel;
      label = 'machine_max_acceleration_extruding';
    } else if (key === 'layer_height' || key === 'initial_layer_print_height') {
      min = cc.minLayer;
      max = cc.maxLayer;
      label = 'min/max_layer_height';
    } else if (key === 'nozzle_temperature' || key === 'nozzle_temperature_initial_layer') {
      const f = cc.perFilament[index];
      if (f) {
        min = f.low;
        max = f.high;
        label = 'nozzle_temperature_range_low/high (profile filament đích)';
      }
    } else if (key === 'filament_max_volumetric_speed') {
      max = cc.perFilament[index]?.maxVol ?? null;
      label = 'filament_max_volumetric_speed (profile filament đích)';
    } else if (key === 'chamber_temperatures' && cc.chamberSupported === false) {
      max = 0;
      label = 'support_chamber_temp_control = 0';
    }
    if (min === null && max === null) return raw;
    const c = clampNumber(n, min, max);
    if (c !== n) {
      notes.push(`${key}[${index}] ${fmt(n)} → ${fmt(c)} (giới hạn ${label})`);
      return fmt(c);
    }
    return raw;
  };
  if (Array.isArray(value)) return { value: value.map((v, i) => apply(v, i)), notes };
  return { value: apply(value, 0), notes };
}

function sameValue(a: SettingValue | null, b: SettingValue | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function defaultAction(cls: SettingClass): SettingAction {
  switch (cls) {
    case 'A_portable':
      return 'keep';
    case 'B_calibrated':
      return 'auto';
    default:
      return 'target_default';
  }
}

/** Khoá hiệu chuẩn theo vật liệu/máy: "auto" ưu tiên giá trị profile đích; tốc độ/gia tốc: giữ nguồn rồi kẹp. */
function autoPrefersTarget(key: string): boolean {
  return !(isMotionSpeedKey(key) || isAccelerationKey(key) || key.endsWith('_jerk') || key === 'travel_speed_z');
}

export function compareSettings(source: ProjectSettingsMap | null, ctx: ConversionContext): SettingsComparison {
  const { map: targetMap, warnings } = buildTargetMap(ctx);
  const cc = clampContext(ctx);
  const decisions = new Map((ctx.decisions ?? []).map((d) => [d.key, d]));
  const keys = new Set<string>([...Object.keys(source ?? {}), ...targetMap.keys()]);
  const rows: SettingRow[] = [];
  const counts: Record<SettingClass, number> = { A_portable: 0, B_calibrated: 0, C_machine: 0, D_unsupported: 0 };

  for (const key of [...keys].sort()) {
    if (ROW_EXCLUDED.has(key)) continue;
    const { settingClass, knownBambuKey, reason } = classifySettingKey(key);
    counts[settingClass] += 1;
    const original = source && key in source ? source[key] : null;
    const td = targetMap.get(key) ?? null;
    const decision = decisions.get(key);
    let action = decision?.action ?? defaultAction(settingClass);
    const rowWarnings: string[] = [];

    // D: không cho giữ giá trị nguồn (tính năng không tồn tại trên máy đích)
    if (settingClass === 'D_unsupported' && action === 'keep') {
      rowWarnings.push('Không thể giữ: tính năng không được máy đích hỗ trợ.');
      action = 'target_default';
    }
    if (action === 'override' && decision?.value === undefined) {
      rowWarnings.push('Thiếu giá trị override — dùng hành động mặc định.');
      action = defaultAction(settingClass);
    }

    let target: SettingValue | null = null;
    let status: SettingRowStatus;
    switch (action) {
      case 'keep':
        target = original ?? td?.value ?? null;
        status = 'kept';
        break;
      case 'override':
        target = decision?.value ?? null;
        status = 'overridden';
        break;
      case 'auto':
        if (td && autoPrefersTarget(key)) {
          target = td.value;
          status = 'replaced';
        } else {
          target = original ?? td?.value ?? null;
          status = original !== null ? 'kept' : 'replaced';
        }
        break;
      default:
        target = td?.value ?? null;
        status = 'replaced';
    }

    if (target !== null && !knownBambuKey) {
      // Slicer sidecar là BambuStudio: khoá nó không biết (vd. khoá riêng OrcaSlicer) không được ghi vào file.
      target = null;
      status = 'removed_unsupported';
      rowWarnings.push('Khoá không có trong BambuStudio v02.09.02.62 (có thể là khoá riêng OrcaSlicer) — không ghi vào file xuất.');
    } else if (target === null) {
      if (settingClass === 'D_unsupported') {
        status = 'removed_unsupported';
        rowWarnings.push(reason);
      } else if (original !== null) {
        status = 'missing_target_value';
        rowWarnings.push('Profile máy đích không có giá trị cho khoá này — khoá bị loại khỏi file xuất, slicer dùng mặc định.');
      }
    } else {
      const clamped = clampSetting(key, target, cc);
      if (clamped.notes.length > 0) {
        target = clamped.value;
        status = 'clamped';
        rowWarnings.push(...clamped.notes);
      }
    }
    if (
      (key === 'nozzle_diameter' || key.endsWith('line_width')) &&
      original !== null &&
      target !== null &&
      !sameValue(original, target)
    ) {
      rowWarnings.push('Đường kính đầu phun/độ rộng đường khác máy nguồn — kiểm tra lại chất lượng.');
    }
    if ((key === 'hot_plate_temp' || key === 'textured_plate_temp') && target !== null) {
      rowWarnings.push('Không có giới hạn nhiệt độ bàn tối đa trong profile chính thức — không kẹp.');
    }

    rows.push({
      key,
      settingClass,
      knownBambuKey,
      original,
      targetDefault: td?.value ?? null,
      targetDefaultSource: td?.source ?? null,
      target,
      action,
      status,
      warning: rowWarnings.length > 0 ? rowWarnings.join(' ') : null,
    });
  }
  return { targetId: ctx.targetId, rows, counts, warnings };
}

/** Tạo project_settings.config cho máy đích từ bảng so sánh. */
export function buildTargetProjectSettings(
  comparison: SettingsComparison,
  extra: Record<string, SettingValue> = {}
): ProjectSettingsMap {
  const out: ProjectSettingsMap = {};
  for (const row of comparison.rows) {
    if (row.target !== null) out[row.key] = row.target;
  }
  out.from = 'project';
  out.name = 'project_settings';
  out.version = out.version ?? '';
  for (const [k, v] of Object.entries(extra)) out[k] = v;
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

export function buildUniversalPreset(
  name: string,
  comparison: SettingsComparison,
  ctx: ConversionContext,
  toolheads: { tool: number; nozzleTemperature: number | null; standbyTemperature: number | null }[],
  now = new Date()
): UniversalPreset {
  const nozzle = ctx.nozzle ?? 0.4;
  const machine = resolvedMachine(ctx.targetId, nozzle);
  const process = resolvedProcess(ctx.targetId, nozzle);
  const byKey = new Map(comparison.rows.map((r) => [r.key, r]));
  const pick = (keys: Iterable<string>) => {
    const values: Record<string, SettingValue> = {};
    for (const k of keys) {
      const r = byKey.get(k);
      if (r?.target !== null && r?.target !== undefined) values[k] = r.target;
    }
    return values;
  };
  const nozzleKeys = ['nozzle_diameter', 'min_layer_height', 'max_layer_height', 'nozzle_type'];
  const printerKeys = comparison.rows
    .filter((r) => r.settingClass === 'C_machine' && !nozzleKeys.includes(r.key) && r.key in machine.values)
    .map((r) => r.key);
  const filamentKeys = new Set<string>();
  for (const n of ctx.filamentProfiles) {
    if (!n) continue;
    for (const k of Object.keys(resolveProfile(n).values)) filamentKeys.add(k);
  }
  const qualityKeys = comparison.rows
    .filter(
      (r) =>
        (r.settingClass === 'A_portable' || r.settingClass === 'B_calibrated') &&
        !filamentKeys.has(r.key) &&
        !(r.key in machine.values)
    )
    .map((r) => r.key);

  const layers: UniversalPresetLayer[] = [
    { level: 'printer', name: machine.name, values: pick(printerKeys), source: machine.chain[0] ?? null },
    { level: 'nozzle', name: `${nozzle} mm`, values: pick(nozzleKeys), source: machine.provenance.nozzle_diameter ?? null },
    {
      level: 'filament',
      name: ctx.filamentProfiles.map((n) => n ?? '(chưa chọn)').join(' | '),
      values: pick([...filamentKeys].filter((k) => byKey.has(k))),
      source: null,
    },
    {
      level: 'toolhead',
      name: toolheads.map((t) => `T${t.tool}`).join(', '),
      values: Object.fromEntries(
        toolheads.flatMap((t) => [
          [`T${t.tool}.nozzle_temperature`, t.nozzleTemperature === null ? '' : String(t.nozzleTemperature)],
          [`T${t.tool}.standby_temperature`, t.standbyTemperature === null ? '' : String(t.standbyTemperature)],
        ])
      ),
      source: process.provenance.standby_temperature_delta ?? null,
    },
    { level: 'quality', name: process.name, values: pick(qualityKeys), source: process.chain[0] ?? null },
  ];
  const resolved: Record<string, SettingValue> = {};
  for (const layer of layers) Object.assign(resolved, layer.values);
  return {
    schema: 'doto.universal-preset/1',
    name,
    targetId: ctx.targetId,
    calibrated: false,
    createdAt: now.toISOString(),
    layers,
    resolved,
  };
}
