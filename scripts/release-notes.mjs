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

const lines = [
  `# DoToApp ${tag}${tag.includes('-') ? ' (prerelease)' : ''}`,
  '',
  `- Commit: \`${arg('sha')}\``,
  `- CI: ${arg('run')}`,
  `- Kết quả CI: validate ✅ · security ✅ · Windows ✅ · macOS Universal ✅ · web ✅ · slicer sidecar ${slicer === 'success' ? '✅ (đã đóng gói)' : `⚠️ ${slicer || 'không chạy'} — bản cài KHÔNG có slicer, 3D Printing Studio sẽ báo chưa có sidecar`}`,
  '- Chữ ký số: **chưa ký** (Windows SmartScreen / macOS Gatekeeper sẽ cảnh báo). macOS chưa notarize.',
  '',
  '## Tải về',
  '',
  '| File | Kích thước | SHA256 |',
  '|---|---|---|',
  ...sums.filter(([, f]) => f).map(([h, f]) => `| ${f} | ${size(f)} | \`${h}\` |`),
  '',
  body.trim(),
  '',
];
process.stdout.write(lines.join('\n'));
