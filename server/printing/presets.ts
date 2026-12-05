import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { PrinterTargetId, PrintPreset, ProfileSource } from '../../shared/printing/types';
import { numberAt, resolveProfile, stringAt } from './profiles/resolver';
import {
  filamentProfileName,
  getPrinterTarget,
  isPrinterTargetId,
  machineProfileName,
  PRINTER_TARGET_IDS,
  processProfileName,
  targetVendor,
} from './profiles/targets';

/**
 * Thư viện preset (CHƯA HIỆU CHUẨN — calibrated: false).
 * Giá trị nền lấy từ profile chính thức đã ghim (Flashforge / Snapmaker); một vài giá trị thiết kế (số tường, % infill)
 * được ghi rõ là lựa chọn thiết kế và luôn được kiểm tra trong giới hạn có nguồn.
 */

interface BuiltinDef {
  key: string;
  name: string;
  material: string;
  description: string;
  filamentBase: string;
  process: string;
  design: Record<string, number | string>;
  notes: string[];
}

const FLASHFORGE_BUILTINS: BuiltinDef[] = [
  {
    key: 'pla-standard',
    name: 'PLA Standard',
    material: 'PLA',
    description: 'PLA thông dụng, lớp 0.20 mm theo profile chuẩn Flashforge.',
    filamentBase: 'Flashforge PLA Basic',
    process: '0.20mm Standard @FF C5',
    design: {},
    notes: [],
  },
  {
    key: 'pla-fast',
    name: 'PLA Fast',
    material: 'PLA',
    description: 'PLA tốc độ cao (HS PLA), lớp 0.24 mm.',
    filamentBase: 'Flashforge HS PLA',
    process: '0.24mm Standard @FF C5',
    design: {},
    notes: ['Tốc độ thực tế bị giới hạn bởi filament_max_volumetric_speed của profile HS PLA.'],
  },
  {
    key: 'petg-pro',
    name: 'PETG Pro',
    material: 'PETG',
    description: 'PETG Pro theo profile Flashforge, lớp 0.20 mm.',
    filamentBase: 'Flashforge PETG Pro',
    process: '0.20mm Standard @FF C5',
    design: {},
    notes: [],
  },
  {
    key: 'petg-decor',
    name: 'PETG Decor',
    material: 'PETG',
    description: 'PETG cho sản phẩm trang trí: lớp mịn 0.12 mm để bề mặt đẹp.',
    filamentBase: 'Flashforge PETG Pro',
    process: '0.12mm Standard @FF C5',
    design: {},
    notes: ['Lựa chọn thiết kế: dùng profile lớp 0.12 mm của Flashforge.'],
  },
  {
    key: 'petg-ky-thuat',
    name: 'PETG Kỹ thuật',
    material: 'PETG',
    description: 'PETG cho chi tiết kỹ thuật: nhiều tường và infill dày hơn.',
    filamentBase: 'Flashforge PETG Pro',
    process: '0.20mm Standard @FF C5',
    design: { wall_loops: 4, sparse_infill_density: '40%' },
    notes: ['Lựa chọn thiết kế: wall_loops = 4, sparse_infill_density = 40% (không phải thông số nhà sản xuất).'],
  },
  {
    key: 'abs',
    name: 'ABS',
    material: 'ABS',
    description: 'ABS Basic theo profile Flashforge.',
    filamentBase: 'Flashforge ABS Basic',
    process: '0.20mm Standard @FF C5',
    design: {},
    notes: [],
  },
  {
    key: 'tpu',
    name: 'TPU',
    material: 'TPU',
    description: 'TPU 95A theo profile Flashforge (lưu lượng tối đa thấp).',
    filamentBase: 'Flashforge TPU-95A',
    process: '0.20mm Standard @FF C5',
    design: {},
    notes: [],
  },
];


/** Snapmaker U1 (đầu phun 0.4): profile Generic/Snapmaker @U1 + process 0.20 Standard chính thức. */
const U1_PROCESS = '0.20 Standard @Snapmaker U1 (0.4 nozzle)';
const SNAPMAKER_U1_BUILTINS: BuiltinDef[] = [
  {
    key: 'pla-standard',
    name: 'PLA Standard',
    material: 'PLA',
    description: 'PLA thông dụng, lớp 0.20 mm theo profile chuẩn Snapmaker U1.',
    filamentBase: 'Generic PLA',
    process: U1_PROCESS,
    design: {},
    notes: [],
  },
  {
    key: 'pla-fast',
    name: 'PLA Fast',
    material: 'PLA',
    description: 'PLA tốc độ cao (Generic PLA High Speed @U1), lớp 0.20 mm.',
    filamentBase: 'Generic PLA High Speed',
    process: U1_PROCESS,
    design: {},
    notes: ['Tốc độ thực tế bị giới hạn bởi filament_max_volumetric_speed của profile PLA High Speed.'],
  },
  {
    key: 'petg',
    name: 'PETG',
    material: 'PETG',
    description: 'PETG theo profile Generic PETG @U1, lớp 0.20 mm.',
    filamentBase: 'Generic PETG',
    process: U1_PROCESS,
    design: {},
    notes: [],
  },
  {
    key: 'petg-ky-thuat',
    name: 'PETG Kỹ thuật',
    material: 'PETG',
    description: 'PETG chịu lực: thêm tường và infill.',
    filamentBase: 'Generic PETG',
    process: U1_PROCESS,
    design: { wall_loops: 4, sparse_infill_density: '40%' },
    notes: ['Lựa chọn thiết kế: wall_loops = 4, sparse_infill_density = 40% (không phải thông số nhà sản xuất).'],
  },
  {
    key: 'abs',
    name: 'ABS',
    material: 'ABS',
    description: 'ABS theo profile Snapmaker ABS @U1.',
    filamentBase: 'Snapmaker ABS',
    process: U1_PROCESS,
    design: {},
    notes: [],
  },
  {
    key: 'tpu',
    name: 'TPU',
    material: 'TPU',
    description: 'TPU theo profile Generic TPU @U1 (lưu lượng tối đa thấp).',
    filamentBase: 'Generic TPU',
    process: U1_PROCESS,
    design: {},
    notes: [],
  },
];

function builtinsFor(targetId: PrinterTargetId): BuiltinDef[] {
  return targetVendor(targetId) === 'Snapmaker' ? SNAPMAKER_U1_BUILTINS : FLASHFORGE_BUILTINS;
}
const FILAMENT_KEYS = ['nozzle_temperature', 'nozzle_temperature_initial_layer', 'textured_plate_temp', 'filament_max_volumetric_speed'];
const PROCESS_KEYS = ['layer_height', 'wall_loops', 'sparse_infill_density', 'top_shell_layers', 'bottom_shell_layers'];

function limitsFor(targetId: PrinterTargetId, filamentName: string): PrintPreset['limits'] {
  const t = getPrinterTarget(targetId);
  const f = resolveProfile(filamentName);
  const lim = (min: { value: number | null; source: ProfileSource | null } | null, max: { value: number | null; source: ProfileSource | null } | null) => ({
    min: min?.value ?? null,
    max: max?.value ?? null,
    source: max?.source ?? min?.source ?? null,
  });
  const low = numberAt(f, 'nozzle_temperature_range_low');
  const high = numberAt(f, 'nozzle_temperature_range_high');
  return {
    nozzle_temperature: lim(low, high),
    nozzle_temperature_initial_layer: lim(low, high),
    filament_max_volumetric_speed: lim({ value: 0, source: null }, numberAt(f, 'filament_max_volumetric_speed')),
    layer_height: lim(
      { value: t.minLayerHeight.value, source: t.minLayerHeight.source },
      { value: t.maxLayerHeight.value, source: t.maxLayerHeight.source }
    ),
    wall_loops: { min: 1, max: null, source: null },
    sparse_infill_density: { min: 0, max: 100, source: null },
    top_shell_layers: { min: 0, max: null, source: null },
    bottom_shell_layers: { min: 0, max: null, source: null },
  };
}

export function builtinPresets(targetId: PrinterTargetId, now = new Date(0)): PrintPreset[] {
  const t = getPrinterTarget(targetId);
  return builtinsFor(targetId).map((def) => {
    const filamentName = filamentProfileName(targetId, def.filamentBase);
    const f = resolveProfile(filamentName);
    const p = resolveProfile(def.process);
    const values: Record<string, number | string> = {};
    for (const k of FILAMENT_KEYS) {
      const n = numberAt(f, k).value;
      if (n !== null) values[k] = n;
    }
    for (const k of PROCESS_KEYS) {
      const s = stringAt(p, k).value;
      if (s !== null) values[k] = /%$/.test(s) ? s : Number(s);
    }
    Object.assign(values, def.design);
    const notes = [...def.notes];
    if (def.material === 'ABS' && t.chamberTemperatureControl.value === false) {
      notes.push(`${t.displayName} không có điều khiển nhiệt buồng in (support_chamber_temp_control = 0) — ABS dễ cong vênh.`);
    }
    const origin = resolveProfile(filamentName).chain[0];
    notes.push(`Nguồn: ${filamentName} + ${def.process} + ${machineProfileName(targetId)} (${origin.project} @ ${origin.commit.slice(0, 7)}).`);
    return {
      id: `builtin-${targetId}-${def.key}`,
      name: def.name,
      material: def.material,
      description: def.description,
      calibrated: false,
      builtIn: true,
      targetId,
      baseFilamentProfile: filamentName,
      baseProcessProfile: def.process,
      values,
      limits: limitsFor(targetId, filamentName),
      notes,
      updatedAt: now.toISOString(),
    };
  });
}

/** Kiểm tra giá trị preset nằm trong giới hạn có nguồn. */
export function validatePresetValues(preset: Pick<PrintPreset, 'values' | 'limits'>): string[] {
  const errors: string[] = [];
  for (const [key, raw] of Object.entries(preset.values)) {
    const lim = preset.limits[key];
    if (!lim) continue;
    const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/%$/, ''));
    if (!Number.isFinite(n)) {
      errors.push(`${key}: không phải số`);
      continue;
    }
    if (lim.min !== null && n < lim.min) errors.push(`${key} = ${n} thấp hơn giới hạn ${lim.min}`);
    if (lim.max !== null && n > lim.max) errors.push(`${key} = ${n} vượt giới hạn ${lim.max}`);
  }
  return errors;
}

export class PresetError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const SAFE_ID = /^[a-zA-Z0-9_-]{1,80}$/;

export class PresetStore {
  private readonly file: string;
  constructor(dir: string) {
    this.file = path.join(dir, 'presets.json');
  }

  private load(): PrintPreset[] {
    try {
      const data = JSON.parse(fs.readFileSync(this.file, 'utf8')) as unknown;
      return Array.isArray(data) ? (data as PrintPreset[]) : [];
    } catch {
      return [];
    }
  }

  private save(presets: PrintPreset[]) {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(presets, null, 2));
    fs.renameSync(tmp, this.file);
  }

  list(targetId?: PrinterTargetId): PrintPreset[] {
    const stored = this.load();
    const targets: PrinterTargetId[] = targetId ? [targetId] : PRINTER_TARGET_IDS;
    const builtins = targets.flatMap((t) => builtinPresets(t)).map((b) => stored.find((s) => s.id === b.id) ?? b);
    const user = stored.filter((s) => !s.builtIn && (!targetId || s.targetId === targetId));
    return [...builtins, ...user];
  }

  get(id: string): PrintPreset | null {
    return this.list().find((p) => p.id === id) ?? null;
  }

  create(input: unknown, now = new Date()): PrintPreset {
    const preset = this.normalize(input, null, now);
    const stored = this.load();
    stored.push(preset);
    this.save(stored);
    return preset;
  }

  update(id: string, input: unknown, now = new Date()): PrintPreset {
    if (!SAFE_ID.test(id)) throw new PresetError(400, 'ID không hợp lệ');
    const existing = this.get(id);
    if (!existing) throw new PresetError(404, 'Không tìm thấy preset');
    const preset = this.normalize(input, existing, now);
    const stored = this.load().filter((p) => p.id !== id);
    stored.push(preset);
    this.save(stored);
    return preset;
  }

  /** Xoá preset người dùng; với preset dựng sẵn: khôi phục mặc định. */
  remove(id: string): void {
    if (!SAFE_ID.test(id)) throw new PresetError(400, 'ID không hợp lệ');
    const stored = this.load();
    const next = stored.filter((p) => p.id !== id);
    if (next.length === stored.length && !id.startsWith('builtin-')) throw new PresetError(404, 'Không tìm thấy preset');
    this.save(next);
  }

  private normalize(input: unknown, existing: PrintPreset | null, now: Date): PrintPreset {
    if (!input || typeof input !== 'object') throw new PresetError(400, 'Dữ liệu preset không hợp lệ');
    const b = input as Record<string, unknown>;
    const targetId = existing?.targetId ?? b.targetId;
    if (!isPrinterTargetId(targetId)) throw new PresetError(400, 'targetId không hợp lệ');
    const name = typeof b.name === 'string' ? b.name.trim().slice(0, 80) : existing?.name ?? '';
    if (!name) throw new PresetError(400, 'Thiếu tên preset');
    const baseFilamentProfile =
      existing?.baseFilamentProfile ?? (typeof b.baseFilamentProfile === 'string' ? b.baseFilamentProfile : '');
    let limits: PrintPreset['limits'];
    try {
      limits = limitsFor(targetId, baseFilamentProfile);
    } catch {
      throw new PresetError(400, `Profile filament "${baseFilamentProfile}" không có trong dữ liệu đã ghim`);
    }
    const valuesIn = (b.values && typeof b.values === 'object' ? b.values : existing?.values ?? {}) as Record<string, unknown>;
    const values: Record<string, number | string> = {};
    for (const [k, v] of Object.entries(valuesIn)) {
      if (!/^[a-z0-9_]{1,64}$/.test(k)) throw new PresetError(400, `Khoá "${k}" không hợp lệ`);
      if (typeof v === 'number' && Number.isFinite(v)) values[k] = v;
      else if (typeof v === 'string' && v.length <= 64) values[k] = v;
      else throw new PresetError(400, `Giá trị của "${k}" không hợp lệ`);
    }
    const errors = validatePresetValues({ values, limits });
    if (errors.length > 0) throw new PresetError(400, `Giá trị ngoài giới hạn có nguồn: ${errors.join('; ')}`);
    return {
      id: existing?.id ?? `user-${randomUUID()}`,
      name,
      material: typeof b.material === 'string' ? b.material.slice(0, 20) : existing?.material ?? '',
      description: typeof b.description === 'string' ? b.description.slice(0, 300) : existing?.description ?? '',
      calibrated: false,
      builtIn: existing?.builtIn ?? false,
      targetId,
      baseFilamentProfile,
      baseProcessProfile:
        existing?.baseProcessProfile ?? (typeof b.baseProcessProfile === 'string' ? b.baseProcessProfile : processProfileName(targetId)),
      values,
      limits,
      notes: existing?.notes ?? ['Preset người dùng — chưa hiệu chuẩn.'],
      updatedAt: now.toISOString(),
    };
  }
}
