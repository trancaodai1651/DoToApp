#!/usr/bin/env node
/**
 * Sinh lại server/printing/settings/bambuConfigKeys.ts từ mã nguồn BambuStudio đã checkout ở commit ghim.
 * Dùng: node engines/slicing/scripts/extract-bambu-config-keys.mjs <đường-dẫn-BambuStudio>
 * Chỉ trích tên khoá trong `this->add("<key>", ...)` của PrintConfigDef (trước CLIActionsConfigDef).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const upstream = JSON.parse(fs.readFileSync(new URL('../upstream.json', import.meta.url), 'utf8'));
const bambuDir = process.argv[2];
if (!bambuDir) {
  console.error('Cần đường dẫn tới mã nguồn BambuStudio');
  process.exit(2);
}
const head = execFileSync('git', ['-C', bambuDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (head !== upstream.bambustudio.commit) {
  console.error(`Checkout ${head} khác commit ghim ${upstream.bambustudio.commit}`);
  process.exit(1);
}
const src = fs.readFileSync(path.join(bambuDir, 'src', 'libslic3r', 'PrintConfig.cpp'), 'utf8');
const cut = src.indexOf('CLIActionsConfigDef::CLIActionsConfigDef()');
const body = cut > 0 ? src.slice(0, cut) : src;
const keys = new Set();
for (const m of body.matchAll(/this->add\("([a-z0-9_]+)"/g)) {
  const k = m[1];
  if (k.startsWith('machine_max_') && k.endsWith('_')) for (const a of 'xyze') keys.add(k + a);
  else keys.add(k);
}
const sorted = [...keys].sort();
const out = [
  '/**',
  ' * Danh sách khóa cấu hình FFF/SLA được BambuStudio định nghĩa (PrintConfigDef).',
  ` * Nguồn: ${upstream.bambustudio.repo} tag ${upstream.bambustudio.tag} (commit ${upstream.bambustudio.commit}),`,
  ' *   file src/libslic3r/PrintConfig.cpp — trích các lời gọi `this->add("<key>", ...)` trước CLIActionsConfigDef.',
  ' *   Các khóa `machine_max_{acceleration,speed,jerk}_` được mở rộng theo trục x/y/z/e như vòng lặp AxisDefault trong file nguồn.',
  ' * Chỉ là danh sách tên khoá (identifier), không chứa giá trị mặc định.',
  ' * Sinh lại bằng: node engines/slicing/scripts/extract-bambu-config-keys.mjs <BambuStudio checkout>',
  ' */',
  'export const BAMBU_CONFIG_KEYS_SOURCE = {',
  `  project: '${upstream.bambustudio.repo}',`,
  `  tag: '${upstream.bambustudio.tag}',`,
  `  commit: '${upstream.bambustudio.commit}',`,
  "  file: 'src/libslic3r/PrintConfig.cpp',",
  '} as const;',
  '',
  'export const BAMBU_CONFIG_KEYS: ReadonlySet<string> = new Set<string>([',
  ...sorted.map((k) => `  '${k}',`),
  ']);',
  '',
].join('\n');
const target = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'server', 'printing', 'settings', 'bambuConfigKeys.ts');
fs.writeFileSync(target, out);
console.log(`Đã ghi ${sorted.length} khoá vào ${target}`);
