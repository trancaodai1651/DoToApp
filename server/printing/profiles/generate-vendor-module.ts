/**
 * Sinh `vendorFiles.generated.ts` từ các file JSON nguyên bản trong ./vendor/<nguồn>/ (mỗi nguồn là một commit
 * upstream đã ghim, khai báo trong sources.ts → PROFILE_SOURCES).
 * Khoá trong module: `<thư mục nguồn>/<đường dẫn dưới resources/profiles/>`, vd. `orca-e20db29/Snapmaker/machine/x.json`.
 * Module nhúng NGUYÊN VĂN nội dung file (chuỗi), để worker đã bundle bằng esbuild vẫn đọc được profile
 * mà không cần truy cập hệ thống file.
 *
 * Chạy: npx tsx server/printing/profiles/generate-vendor-module.ts
 * Test `profiles.test.ts` kiểm tra module luôn khớp từng byte với các file JSON.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROFILE_SOURCES } from './sources';

/** Thư mục chứa mọi nguồn vendor (mỗi nguồn một thư mục con). */
export const VENDOR_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'vendor');
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'vendorFiles.generated.ts');

function walkJson(dir: string, base: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkJson(full, base));
    else if (entry.name.endsWith('.json')) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

/** Mọi file JSON của các nguồn đã khai báo, dạng `<nguồn>/<đường dẫn>`. Thư mục không khai báo → lỗi. */
export function listVendorJson(): string[] {
  const declared = new Set<string>(PROFILE_SOURCES.map((s) => s.vendorDir));
  for (const entry of fs.readdirSync(VENDOR_ROOT, { withFileTypes: true })) {
    if (entry.isDirectory() && !declared.has(entry.name)) {
      throw new Error(`vendor/${entry.name} chưa khai báo trong PROFILE_SOURCES (sources.ts)`);
    }
  }
  return PROFILE_SOURCES.flatMap((s) => walkJson(path.join(VENDOR_ROOT, s.vendorDir), VENDOR_ROOT)).sort();
}

export function renderVendorModule(): string {
  const files = listVendorJson();
  const lines = [
    '// FILE SINH TỰ ĐỘNG — không sửa tay. Nguồn: server/printing/profiles/vendor/<nguồn>/',
    '// Sinh lại: npx tsx server/printing/profiles/generate-vendor-module.ts',
    '// Nội dung: profile JSON nguyên văn (AGPL-3.0) từ:',
    ...PROFILE_SOURCES.map((s) => `//   ${s.vendorDir}: ${s.project} ${s.ref} @ ${s.commit}`),
    '/* eslint-disable */',
    'export const VENDOR_FILES: Record<string, string> = {',
  ];
  for (const rel of files) {
    const text = fs.readFileSync(path.join(VENDOR_ROOT, rel), 'utf8');
    lines.push(`  ${JSON.stringify(rel)}: ${JSON.stringify(text)},`);
  }
  lines.push('};', '');
  return lines.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(OUT, renderVendorModule());
  console.log(`Đã ghi ${path.relative(process.cwd(), OUT)}`);
}
