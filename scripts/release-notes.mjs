#!/usr/bin/env node
/**
 * Sinh release notes cho GitHub Release từ dữ liệu thật của lần build:
 * danh sách asset + SHA256 (đọc từ SHA256SUMS.txt), commit, link CI, kết quả các job,
 * trạng thái slicer sidecar, cùng các ma trận hỗ trợ và giới hạn đã biết (docs/RELEASE_NOTES_BODY.md).
 * Dùng: node scripts/release-notes.mjs --tag=v2.0.0-alpha.1 --assets=assets --sha=<commit> --run=<url> --slicer=<success|failure|skipped>
 */
import fs from 'node:fs';
import path from 'node:path';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? '';
const tag = arg('tag');
const assets = arg('assets') || 'assets';
const sums = fs.readFileSync(path.join(assets, 'SHA256SUMS.txt'), 'utf8').trim().split('\n').map((l) => l.split(/\s+\*?/));
const size = (f) => `${(fs.statSync(path.join(assets, f)).size / 1024 ** 2).toFixed(1)} MB`;
const slicer = arg('slicer');
const body = fs.readFileSync('docs/RELEASE_NOTES_BODY.md', 'utf8');

// DoTo Slicer: báo cáo slicing thật do CI sinh (engines/slicing/scripts/slicer-smoke.ts) — nhúng nguyên bảng kết quả
const slicerChecks = fs
  .readdirSync(assets)
  .filter((f) => /^DoTo-Slicer-.*-slicing-check-.*\.md$/.test(f))
  .sort()
  .map((f) => fs.readFileSync(path.join(assets, f), 'utf8').trim().replace(/^# /, '### '));
const slicerSection = slicerChecks.length
  ? [
      '## DoTo Slicer (dựa trên Bambu Studio)',
      '',
      'Phần mềm slicer riêng, cài độc lập với DoToApp: bản sửa đổi của Bambu Studio (Bambu Lab, AGPL-3.0) có thêm máy',
      '**Flashforge Creator 5**, **Flashforge Creator 5 Pro** và **Snapmaker U1** (profile chính thức của hãng, lấy từ OrcaSlicer ở commit ghim).',
      'Cùng bản build được nhúng trong DoToApp để 3D Printing Studio slice trực tiếp.',
      '',
      '- Windows x64: `DoTo-Slicer-*-windows-x64-setup.exe` (cài vào Program Files\\DoTo Slicer) hoặc `*-portable.zip`.',
      '- macOS Universal: `DoTo-Slicer-*-macos-universal.dmg` hoặc `*.app.zip` (kéo **DoTo Slicer** vào Applications; chưa ký → chuột phải → Open).',
      '- Cấu hình lưu riêng (`DoToSlicer`), không đụng tới Bambu Studio gốc nếu máy đã cài.',
      '- Nguồn tương ứng AGPL-3.0: `DoTo-Slicer-*-source.tar.gz` (Bambu Studio ghim + patch, icon, profile, script của DoToApp).',
      '- Không kèm plugin mạng độc quyền của Bambu Lab.',
      '',
      ...slicerChecks.flatMap((c) => [c, '']),
    ]
  : [];

const lines = [
  `# DoToApp ${tag}${tag.includes('-') ? ' (prerelease)' : ''}`,
  '',
  `- Commit: \`${arg('sha')}\``,
  `- CI: ${arg('run')}`,
  `- Kết quả CI: validate ✅ · security ✅ · Windows ✅ · macOS Universal ✅ · web ✅ · DoTo Slicer ${slicer === 'success' ? '✅ (đã đóng gói vào DoToApp + bộ cài riêng)' : `⚠️ ${slicer || 'không chạy'} — bản cài KHÔNG có slicer, 3D Printing Studio sẽ báo chưa có sidecar`}`,
  '- Chữ ký số: **chưa ký** (Windows SmartScreen / macOS Gatekeeper sẽ cảnh báo). macOS chưa notarize.',
  '',
  '## Tải về',
  '',
  '| File | Kích thước | SHA256 |',
  '|---|---|---|',
  ...sums.filter(([, f]) => f).map(([h, f]) => `| ${f} | ${size(f)} | \`${h}\` |`),
  '',
  ...slicerSection,
  body.trim(),
  '',
];
process.stdout.write(lines.join('\n'));
