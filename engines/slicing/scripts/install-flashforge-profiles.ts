/**
 * Cài vendor bundle "Flashforge" (Creator 5 / Creator 5 Pro) vào mã nguồn BambuStudio trước khi build sidecar.
 * BambuStudio v02.09.02.62 không có profile Flashforge (resources/profiles chỉ có Anker, Anycubic, BBL, Creality,
 * Elegoo, Geeetech, Prusa, Qidi, Tronxy, Vivedino, Voron, Voxelab).
 *
 * Dữ liệu: profile Flashforge chính thức từ OrcaSlicer PR #13259 @ ab0540662ccfa497413e9e65eb13ea770b318cc4 (AGPL-3.0),
 * đã vendor trong server/printing/profiles/vendor/orca-pr13259/. Script làm phẳng chuỗi `inherits`
 * (vì cha của filament nằm trong OrcaFilamentLibrary — BambuStudio không có) và chỉ giữ khoá BambuStudio biết.
 *
 * Dùng: npx tsx engines/slicing/scripts/install-flashforge-profiles.ts --bambu-dir <BambuStudio checkout> [--dry-run]
 * Kết quả tải profile trong BambuStudio: CHƯA XÁC MINH (cần chạy bản build).
 */
import fs from 'node:fs';
import path from 'node:path';
import { flattenProfile, type ProfileKind } from '../../../server/printing/profiles/export';
import { loadVendorProfiles } from '../../../server/printing/profiles/resolver';
import { ORCA_PR13259 } from '../../../server/printing/profiles/sources';

const VENDOR = 'Flashforge';
const BUNDLE_VERSION = '01.00.00.00';

function arg(name: string): string | null {
  const i = process.argv.indexOf(name);
  return i >= 0 ? (process.argv[i + 1] ?? null) : null;
}

export interface BundlePlan {
  index: Record<string, unknown>;
  files: { rel: string; json: Record<string, unknown> }[];
}

export function planBundle(): BundlePlan {
  const all = loadVendorProfiles().filter((p) => p.vendor === VENDOR);
  const isC5 = (n: string) => /Creator 5/.test(n) || /@FF C5P?( |$)/.test(n);
  const pick = (dir: string) =>
    all.filter((p) => p.path.startsWith(`${VENDOR}/${dir}/`) && isC5(p.name) && p.data.instantiation !== 'false');
  const files: BundlePlan['files'] = [];
  const list = (kind: ProfileKind, dir: string) =>
    pick(dir)
      .filter((p) => p.data.type !== 'machine_model')
      .map((p) => {
        const flat = flattenProfile(p.name, kind, { from: 'system' });
        const rel = `${VENDOR}/${dir}/${p.name}.json`;
        files.push({ rel, json: flat.json });
        return { name: p.name, sub_path: `${dir}/${p.name}.json` };
      });
  const models = all
    .filter((p) => p.path.startsWith(`${VENDOR}/machine/`) && p.data.type === 'machine_model' && isC5(p.name))
    .map((p) => {
      // bed_model/bed_texture tham chiếu file STL/PNG chưa vendor → để trống thay vì trỏ tới file không tồn tại
      const json = { ...p.data, bed_model: '', bed_texture: '' };
      const rel = `${VENDOR}/machine/${p.name}.json`;
      files.push({ rel, json });
      return { name: p.name, sub_path: `machine/${p.name}.json` };
    });
  const index = {
    name: VENDOR,
    version: BUNDLE_VERSION,
    force_update: '0',
    description: `Flashforge Creator 5 / 5 Pro — từ ${ORCA_PR13259.project} ${ORCA_PR13259.ref} @ ${ORCA_PR13259.commit} (AGPL-3.0), đã làm phẳng cho BambuStudio`,
    machine_model_list: models,
    process_list: list('process', 'process'),
    filament_list: list('filament', 'filament'),
    machine_list: list('machine', 'machine'),
  };
  return { index, files };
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
  if (fs.existsSync(path.join(profilesDir, `${VENDOR}.json`))) {
    console.error(`${VENDOR}.json đã tồn tại trong BambuStudio — dừng để không ghi đè dữ liệu upstream`);
    process.exit(1);
  }
  const plan = planBundle();
  const dry = process.argv.includes('--dry-run');
  for (const f of plan.files) {
    const target = path.join(profilesDir, f.rel);
    if (!target.startsWith(profilesDir + path.sep)) throw new Error(`Đường dẫn không an toàn: ${f.rel}`);
    if (!dry) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, `${JSON.stringify(f.json, null, 4)}\n`);
    }
  }
  if (!dry) fs.writeFileSync(path.join(profilesDir, `${VENDOR}.json`), `${JSON.stringify(plan.index, null, 4)}\n`);
  console.log(
    `${dry ? '[dry-run] ' : ''}Flashforge: ${plan.files.length} file (${(plan.index.machine_list as unknown[]).length} máy, ` +
      `${(plan.index.process_list as unknown[]).length} process, ${(plan.index.filament_list as unknown[]).length} filament)`
  );
}

if (process.argv[1] && /install-flashforge-profiles\.ts$/.test(process.argv[1])) main();
