import type { ProfileSource } from '../../../shared/printing/types';
import { PROFILE_SOURCES, profileSourceByDir } from './sources';
import { VENDOR_FILES } from './vendorFiles.generated';

/**
 * Giải quyết chuỗi kế thừa (`inherits`) của profile Orca (Flashforge, Snapmaker…) đã vendor,
 * ghi lại file nguồn cho TỪNG khoá (provenance). Không bịa giá trị: khoá không có trong chuỗi → không có.
 * Mỗi file thuộc đúng một nguồn ghim (sources.ts); profile cha được tìm trước trong CÙNG nguồn, rồi cùng vendor.
 */

export type RawProfile = Record<string, unknown>;

export interface VendorProfileFile {
  /** Thư mục nguồn trong vendor/ (vd. orca-pr13259), khớp PROFILE_SOURCES[].vendorDir */
  source: string;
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

export function sourceFor(file: Pick<VendorProfileFile, 'source' | 'path'>): ProfileSource {
  const pin = profileSourceByDir(file.source);
  return {
    project: pin.project,
    ref: pin.ref,
    commit: pin.commit,
    file: `${pin.vendorDirPrefix}${file.path}`,
  };
}

let cache: VendorProfileFile[] | null = null;

export function loadVendorProfiles(): VendorProfileFile[] {
  if (cache) return cache;
  const out: VendorProfileFile[] = [];
  for (const [key, text] of Object.entries(VENDOR_FILES)) {
    const slash = key.indexOf('/');
    const source = key.slice(0, slash);
    const path = key.slice(slash + 1);
    const data = JSON.parse(text) as RawProfile;
    const name = typeof data.name === 'string' ? data.name : path.replace(/^.*\//, '').replace(/\.json$/, '');
    out.push({ source, path, vendor: path.split('/')[0], name, data });
  }
  // Thứ tự ổn định theo PROFILE_SOURCES (nguồn khai báo trước được ưu tiên khi trùng tên)
  const rank = (dir: string) => PROFILE_SOURCES.findIndex((s) => s.vendorDir === dir);
  out.sort((a, b) => rank(a.source) - rank(b.source) || a.path.localeCompare(b.path));
  cache = out;
  return out;
}

export interface FindPreference {
  vendor?: string;
  source?: string;
}

/**
 * Tìm profile theo tên. Khi trùng tên giữa các nguồn/vendor: ưu tiên cùng nguồn + cùng vendor, rồi cùng nguồn,
 * rồi cùng vendor, cuối cùng theo thứ tự PROFILE_SOURCES.
 */
export function findProfile(name: string, prefer: FindPreference | string = {}): VendorProfileFile | null {
  const pref: FindPreference = typeof prefer === 'string' ? { vendor: prefer } : prefer;
  const all = loadVendorProfiles().filter((p) => p.name === name);
  if (all.length === 0) return null;
  return (
    all.find((p) => p.source === pref.source && p.vendor === pref.vendor) ??
    all.find((p) => p.source === pref.source) ??
    all.find((p) => p.vendor === pref.vendor) ??
    all[0]
  );
}

export function resolveProfile(name: string, prefer: FindPreference | string = {}): ResolvedProfile {
  const chain: VendorProfileFile[] = [];
  const seen = new Set<string>();
  let current = findProfile(name, prefer);
  if (!current) throw new Error(`Không có profile "${name}" trong dữ liệu vendor đã ghim`);
  while (current) {
    const key = `${current.source}/${current.path}`;
    if (seen.has(key)) throw new Error(`Vòng lặp kế thừa tại ${key}`);
    seen.add(key);
    chain.push(current);
    const parent = typeof current.data.inherits === 'string' ? current.data.inherits : '';
    if (!parent) break;
    const next = findProfile(parent, { source: current.source, vendor: current.vendor });
    if (!next) throw new Error(`Thiếu profile cha "${parent}" (kế thừa bởi ${key})`);
    current = next;
  }
  const values: RawProfile = {};
  const provenance: Record<string, ProfileSource> = {};
  // Áp từ gốc → con để con ghi đè cha
  for (const file of [...chain].reverse()) {
    for (const [key, value] of Object.entries(file.data)) {
      values[key] = value;
      provenance[key] = sourceFor(file);
    }
  }
  return { name, values, provenance, chain: chain.map((f) => sourceFor(f)) };
}

/** Có profile tên này (bất kỳ nguồn nào) hay không. */
export function hasProfile(name: string): boolean {
  return loadVendorProfiles().some((p) => p.name === name);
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
