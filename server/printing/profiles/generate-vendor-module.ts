/**
 * Sinh `vendorFiles.generated.ts` từ các file JSON nguyên bản trong ./vendor/orca-pr13259/.
 * Module sinh ra nhúng NGUYÊN VĂN nội dung file (chuỗi), để worker đã bundle bằng esbuild
 * vẫn đọc được profile mà không cần truy cập hệ thống file.
 *
 * Chạy: npx tsx server/printing/profiles/generate-vendor-module.ts
 * Test `profiles.test.ts` kiểm tra module luôn khớp từng byte với các file JSON.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VENDOR_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'vendor', 'orca-pr13259');
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'vendorFiles.generated.ts');

export function listVendorJson(dir = VENDOR_ROOT, base = VENDOR_ROOT): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listVendorJson(full, base));
    else if (entry.name.endsWith('.json')) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out.sort();
}

export function renderVendorModule(): string {
  const files = listVendorJson();
  const lines = [
    '// FILE SINH TỰ ĐỘNG — không sửa tay. Nguồn: server/printing/profiles/vendor/orca-pr13259/',
    '// Sinh lại: npx tsx server/printing/profiles/generate-vendor-module.ts',
    '// Nội dung: profile JSON nguyên văn từ OrcaSlicer PR #13259 @ ab0540662ccfa497413e9e65eb13ea770b318cc4 (AGPL-3.0).',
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
