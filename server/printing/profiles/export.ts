import fs from 'node:fs';
import path from 'node:path';
import type { PrinterTargetId } from '../../../shared/printing/types';
import { BAMBU_CONFIG_KEYS } from '../settings/bambuConfigKeys';
import { adaptForBambuStudio, type BambuAdaptation } from './bambuCompat';
import { resolveProfile, type ResolvedProfile } from './resolver';
import { machineProfileName, processProfileName, type NozzleVariant } from './targets';

/**
 * Làm phẳng profile đã ghim (bỏ chuỗi `inherits`) để:
 *  - nạp vào BambuStudio CLI qua --load-settings / --load-filaments;
 *  - cài thành vendor bundle (Flashforge, Snapmaker) trong bản build DoTo Slicer (engines/slicing/scripts).
 * Chỉ giữ khoá BambuStudio v02.09.02.62 biết (khoá riêng OrcaSlicer bị bỏ và liệt kê trong `droppedKeys`).
 */

export type ProfileKind = 'machine' | 'process' | 'filament';

const META_KEEP = new Set(['name', 'type', 'from', 'inherits', 'instantiation', 'setting_id', 'version']);

export interface FlatProfile {
  json: Record<string, unknown>;
  droppedKeys: string[];
  sources: string[];
  /** Điều chỉnh để BambuStudio chạy được (bambuCompat.ts), kèm lý do. */
  adaptations: BambuAdaptation[];
}

export function flattenProfile(name: string, kind: ProfileKind, options: { from?: string } = {}): FlatProfile {
  const resolved: ResolvedProfile = resolveProfile(name);
  const json: Record<string, unknown> = {};
  const dropped: string[] = [];
  for (const [key, value] of Object.entries(resolved.values)) {
    if (META_KEEP.has(key)) continue;
    if (!BAMBU_CONFIG_KEYS.has(key)) {
      dropped.push(key);
      continue;
    }
    json[key] = value;
  }
  json.type = kind;
  json.name = name;
  json.from = options.from ?? 'User';
  json.inherits = '';
  json.instantiation = 'true';
  if (typeof resolved.values.setting_id === 'string') json.setting_id = resolved.values.setting_id;
  if (typeof resolved.values.version === 'string') json.version = resolved.values.version;
  const vendor = /resources\/profiles\/([^/]+)\//.exec(resolved.chain[0]?.file ?? '')?.[1] ?? '';
  const adaptations = adaptForBambuStudio(json, kind, vendor, kind === 'machine' ? 1 : processExtruderCount(json));
  return {
    json: Object.fromEntries(Object.entries(json).sort(([a], [b]) => a.localeCompare(b))),
    droppedKeys: dropped.sort(),
    sources: resolved.chain.map((s) => s.file),
    adaptations,
  };
}

/** Số đầu in lớn nhất trong các máy mà process/filament này tương thích (compatible_printers), mặc định 1. */
function processExtruderCount(json: Record<string, unknown>): number {
  const printers = Array.isArray(json.compatible_printers) ? json.compatible_printers.map(String) : [];
  let max = 1;
  for (const name of printers) {
    try {
      const nozzles = resolveProfile(name).values.nozzle_diameter;
      if (Array.isArray(nozzles)) max = Math.max(max, nozzles.length);
    } catch {
      // máy không có trong dữ liệu đã ghim — bỏ qua
    }
  }
  return max;
}

const SAFE_FILE = (name: string) => name.replace(/[^a-zA-Z0-9 ._@-]/g, '_');

/** Ghi file JSON cho CLI; trả về đường dẫn. */
export function writeSlicerProfileFiles(
  dir: string,
  targetId: PrinterTargetId,
  nozzle: NozzleVariant,
  filamentProfiles: string[]
): { settingsFiles: string[]; filamentFiles: string[] } {
  fs.mkdirSync(dir, { recursive: true });
  // from = "system": BambuStudio CLI lấy "system name" của preset nạp bằng --load-settings từ chính tên của nó khi
  // from = system, ngược lại từ `inherits` (đã làm phẳng → rỗng). Process chỉ được chấp nhận khi compatible_printers
  // chứa system name của máy (src/BambuStudio.cpp v02.09.02.62) → với from = "User" mọi lệnh slice lỗi -17
  // CLI_PROCESS_NOT_COMPATIBLE (phát hiện bởi slicer-smoke trên CI). Các file này đúng là profile hệ thống chính thức.
  const write = (name: string, kind: ProfileKind) => {
    const file = path.join(dir, `${kind}-${SAFE_FILE(name)}.json`);
    fs.writeFileSync(file, `${JSON.stringify(flattenProfile(name, kind, { from: 'system' }).json, null, 2)}\n`);
    return file;
  };
  return {
    settingsFiles: [write(machineProfileName(targetId, nozzle), 'machine'), write(processProfileName(targetId, nozzle), 'process')],
    filamentFiles: filamentProfiles.map((f) => write(f, 'filament')),
  };
}
