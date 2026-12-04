import type { ProfileSource } from '../../../shared/printing/types';
import { ORCA_PR13259 } from './sources';
import { VENDOR_FILES } from './vendorFiles.generated';

/**
 * Giải quyết chuỗi kế thừa (`inherits`) của profile Orca/Flashforge đã vendor,
 * ghi lại file nguồn cho TỪNG khoá (provenance). Không bịa giá trị: khoá không có trong chuỗi → không có.
 */

export type RawProfile = Record<string, unknown>;

export interface VendorProfileFile {
  /** Đường dẫn tương đối dưới resources/profiles/ (vd. Flashforge/machine/x.json) */
  path: string;
  vendor: string;
  name: string;
  data: RawProfile;
}

export interface ResolvedProfile {
  name: string;
  values: RawProfile;
  provenance: Record<string, ProfileSource>;
  chain: ProfileSource[];
}

export function sourceFor(path: string): ProfileSource {
  return {
    project: ORCA_PR13259.project,
    ref: ORCA_PR13259.ref,
    commit: ORCA_PR13259.commit,
    file: `${ORCA_PR13259.vendorDirPrefix}${path}`,
  };
}

let cache: VendorProfileFile[] | null = null;

export function loadVendorProfiles(): VendorProfileFile[] {
  if (cache) return cache;
  const out: VendorProfileFile[] = [];
  for (const [path, text] of Object.entries(VENDOR_FILES)) {
    const data = JSON.parse(text) as RawProfile;
    const name = typeof data.name === 'string' ? data.name : path.replace(/^.*\//, '').replace(/\.json$/, '');
    out.push({ path, vendor: path.split('/')[0], name, data });
  }
  cache = out;
  return out;
}

export function findProfile(name: string, preferVendor?: string): VendorProfileFile | null {
  const all = loadVendorProfiles().filter((p) => p.name === name);
  if (all.length === 0) return null;
  return all.find((p) => p.vendor === preferVendor) ?? all[0];
}

export function resolveProfile(name: string, preferVendor = 'Flashforge'): ResolvedProfile {
  const chain: VendorProfileFile[] = [];
  const seen = new Set<string>();
  let current = findProfile(name, preferVendor);
  if (!current) throw new Error(`Không có profile "${name}" trong dữ liệu vendor đã ghim`);
  while (current) {
    if (seen.has(current.path)) throw new Error(`Vòng lặp kế thừa tại ${current.path}`);
    seen.add(current.path);
    chain.push(current);
    const parent = typeof current.data.inherits === 'string' ? current.data.inherits : '';
    if (!parent) break;
    const next = findProfile(parent, current.vendor);
    if (!next) throw new Error(`Thiếu profile cha "${parent}" (kế thừa bởi ${current.path})`);
    current = next;
  }
  const values: RawProfile = {};
  const provenance: Record<string, ProfileSource> = {};
  // Áp từ gốc → con để con ghi đè cha
  for (const file of [...chain].reverse()) {
    for (const [key, value] of Object.entries(file.data)) {
      values[key] = value;
      provenance[key] = sourceFor(file.path);
    }
  }
  return { name, values, provenance, chain: chain.map((f) => sourceFor(f.path)) };
}

/** Lấy giá trị số đầu tiên (mảng hoặc chuỗi) kèm nguồn. */
export function numberAt(
  profile: ResolvedProfile,
  key: string,
  index = 0
): { value: number | null; source: ProfileSource | null } {
  const raw = profile.values[key];
  const item = Array.isArray(raw) ? raw[Math.min(index, raw.length - 1)] : raw;
  if (item === undefined || item === null || item === '') return { value: null, source: null };
  const n = Number(String(item).replace(/%$/, ''));
  return Number.isFinite(n) ? { value: n, source: profile.provenance[key] ?? null } : { value: null, source: null };
}

export function stringAt(profile: ResolvedProfile, key: string, index = 0): { value: string | null; source: ProfileSource | null } {
  const raw = profile.values[key];
  const item = Array.isArray(raw) ? raw[Math.min(index, raw.length - 1)] : raw;
  if (item === undefined || item === null) return { value: null, source: null };
  return { value: String(item), source: profile.provenance[key] ?? null };
}

/** Chuyển giá trị profile sang định dạng project_settings (string | string[]). */
export function toSettingValue(value: unknown): string | string[] {
  if (Array.isArray(value)) return value.map((v) => (typeof v === 'string' ? v : JSON.stringify(v)));
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return '';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}
