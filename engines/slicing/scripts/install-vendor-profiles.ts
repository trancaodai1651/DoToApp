/**
 * Cài vendor bundle cho máy bên thứ ba vào mã nguồn BambuStudio trước khi build DoTo Slicer / sidecar.
 * BambuStudio v02.09.02.62 không có profile Flashforge hay Snapmaker (resources/profiles chỉ có Anker, Anycubic,
 * BBL, Creality, Elegoo, Geeetech, Prusa, Qidi, Tronxy, Vivedino, Voron, Voxelab).
 *
 * - "Flashforge": Creator 5 / Creator 5 Pro — OrcaSlicer PR #13259 @ ab05406… (vendor/orca-pr13259/).
 * - "Snapmaker":  U1 (4 đầu thay đầu) — OrcaSlicer main @ e20db29… (vendor/orca-e20db29/), kèm bed STL/texture/cover.
 *
 * Dữ liệu là profile chính thức đã vendor (AGPL-3.0). Script làm phẳng chuỗi `inherits` (cha có thể nằm trong
 * OrcaFilamentLibrary — BambuStudio không có) và chỉ giữ khoá BambuStudio biết (flattenProfile).
 *
 * Dùng: npx tsx engines/slicing/scripts/install-vendor-profiles.ts --bambu-dir <BambuStudio checkout>
 *         [--vendor Flashforge|Snapmaker] [--dry-run]
 * Kết quả nạp profile trong BambuStudio: kiểm bằng job slicer-smoke trong CI.
 */
import fs from 'node:fs';
import path from 'node:path';
import { flattenProfile, type ProfileKind } from '../../../server/printing/profiles/export';
import { VENDOR_ROOT } from '../../../server/printing/profiles/generate-vendor-module';
import { loadVendorProfiles, type VendorProfileFile } from '../../../server/printing/profiles/resolver';
import { ORCA_PR13259, ORCA_SNAPMAKER_U1, type ProfileSourcePin } from '../../../server/printing/profiles/sources';

const BUNDLE_VERSION = '01.00.00.00';

interface BundleDef {
  source: ProfileSourcePin;
  /** Chọn profile thuộc bundle theo tên. */
  include: (name: string) => boolean;
  /** Chép bed model/texture/cover đã vendor (nếu có) thay vì để trống. */
  copyAssets: boolean;
  summary: string;
}

export const BUNDLES: Record<string, BundleDef> = {
  Flashforge: {
    source: ORCA_PR13259,
    include: (n) => /Creator 5/.test(n) || /@FF C5P?( |$)/.test(n),
    copyAssets: false,
    summary: 'Flashforge Creator 5 / 5 Pro',
  },
  Snapmaker: {
    source: ORCA_SNAPMAKER_U1,
    // Bỏ biến thể đầu phun hỗn hợp 0.4+0.6 (DoToApp chưa hỗ trợ đường kính khác nhau giữa các đầu).
    include: (n) => /U1\b/.test(n) && !n.includes('0.4+0.6'),
    copyAssets: true,
    summary: 'Snapmaker U1',
  },
};

function arg(name: string): string | null {
  const i = process.argv.indexOf(name);
  return i >= 0 ? (process.argv[i + 1] ?? null) : null;
}

export interface BundlePlan {
  vendor: string;
  index: Record<string, unknown>;
  files: { rel: string; json: Record<string, unknown> }[];
  /** File nhị phân chép nguyên văn: đường dẫn nguồn tuyệt đối → đường dẫn dưới resources/profiles/ */
  assets: { from: string; rel: string }[];
}

export function planBundle(vendor: string): BundlePlan {
  const def = BUNDLES[vendor];
  if (!def) throw new Error(`Không có bundle "${vendor}" (có: ${Object.keys(BUNDLES).join(', ')})`);
  const all = loadVendorProfiles().filter((p) => p.vendor === vendor && p.source === def.source.vendorDir);
  const pick = (dir: string): VendorProfileFile[] =>
    all.filter((p) => p.path.startsWith(`${vendor}/${dir}/`) && def.include(p.name) && p.data.instantiation !== 'false');
  const files: BundlePlan['files'] = [];
  const assets: BundlePlan['assets'] = [];
  const list = (kind: ProfileKind, dir: string) =>
    pick(dir)
      .filter((p) => p.data.type !== 'machine_model')
      .map((p) => {
        const flat = flattenProfile(p.name, kind, { from: 'system' });
        files.push({ rel: `${vendor}/${dir}/${p.name}.json`, json: flat.json });
        return { name: p.name, sub_path: `${dir}/${p.name}.json` };
      });

  const machineList = list('machine', 'machine');
  const machineVariants = new Map<string, Set<string>>();
  for (const f of files) {
    const model = f.json.printer_model;
    const variant = f.json.printer_variant;
    if (typeof model === 'string' && typeof variant === 'string') {
      if (!machineVariants.has(model)) machineVariants.set(model, new Set());
      machineVariants.get(model)!.add(variant);
    }
  }

  const vendorDir = path.join(VENDOR_ROOT, def.source.vendorDir, vendor);
  const asset = (file: unknown): string => {
    if (!def.copyAssets || typeof file !== 'string' || !file) return '';
    const from = path.join(vendorDir, file);
    if (!fs.existsSync(from)) return '';
    assets.push({ from, rel: `${vendor}/${file}` });
    return file;
  };

  const models = all
    .filter((p) => p.path.startsWith(`${vendor}/machine/`) && p.data.type === 'machine_model' && def.include(p.name))
    .map((p) => {
      const json: Record<string, unknown> = { ...p.data, bed_model: asset(p.data.bed_model), bed_texture: asset(p.data.bed_texture) };
      // Chỉ liệt kê đường kính đầu phun có profile máy được cài (tránh biến thể không có file).
      const variants = machineVariants.get(p.name);
      if (variants && typeof p.data.nozzle_diameter === 'string') {
        json.nozzle_diameter = p.data.nozzle_diameter
          .split(';')
          .filter((v) => variants.has(v))
          .join(';');
      }
      asset(`${p.name}_cover.png`);
      files.push({ rel: `${vendor}/machine/${p.name}.json`, json });
      return { name: p.name, sub_path: `machine/${p.name}.json` };
    });

  const index = {
    name: vendor,
    version: BUNDLE_VERSION,
    force_update: '0',
    description: `${def.summary} — từ ${def.source.project} ${def.source.ref} @ ${def.source.commit} (AGPL-3.0), đã làm phẳng cho BambuStudio (DoTo Slicer)`,
    machine_model_list: models,
    process_list: list('process', 'process'),
    filament_list: list('filament', 'filament'),
    machine_list: machineList,
  };
  return { vendor, index, files, assets };
}

function install(profilesDir: string, plan: BundlePlan, dry: boolean): void {
  if (fs.existsSync(path.join(profilesDir, `${plan.vendor}.json`))) {
    throw new Error(`${plan.vendor}.json đã tồn tại trong BambuStudio — dừng để không ghi đè dữ liệu upstream`);
  }
  const safe = (rel: string) => {
    const target = path.join(profilesDir, rel);
    if (!target.startsWith(profilesDir + path.sep)) throw new Error(`Đường dẫn không an toàn: ${rel}`);
    return target;
  };
  if (!dry) {
    for (const f of plan.files) {
      const target = safe(f.rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, `${JSON.stringify(f.json, null, 4)}\n`);
    }
    for (const a of plan.assets) {
      const target = safe(a.rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(a.from, target);
    }
    fs.writeFileSync(path.join(profilesDir, `${plan.vendor}.json`), `${JSON.stringify(plan.index, null, 4)}\n`);
  }
  const count = (k: string) => (plan.index[k] as unknown[]).length;
  console.log(
    `${dry ? '[dry-run] ' : ''}${plan.vendor}: ${plan.files.length} file JSON + ${plan.assets.length} asset ` +
      `(${count('machine_list')} máy, ${count('process_list')} process, ${count('filament_list')} filament)`
  );
}

function main() {
  const bambuDir = arg('--bambu-dir');
  if (!bambuDir) {
    console.error('Thiếu --bambu-dir');
    process.exit(2);
  }
  const profilesDir = path.join(path.resolve(bambuDir), 'resources', 'profiles');
  if (!fs.existsSync(path.join(profilesDir, 'BBL.json'))) {
    console.error(`${profilesDir} không giống thư mục profile của BambuStudio`);
    process.exit(1);
  }
  const only = arg('--vendor');
  const vendors = only ? [only] : Object.keys(BUNDLES);
  const dry = process.argv.includes('--dry-run');
  for (const vendor of vendors) install(profilesDir, planBundle(vendor), dry);
}

if (process.argv[1] && /install-vendor-profiles\.ts$/.test(process.argv[1])) main();
