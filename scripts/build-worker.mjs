#!/usr/bin/env node
/**
 * Đóng gói Automation Worker để Tauri đưa vào installer.
 *
 * Kết quả trong src-tauri/resources/worker/:
 *   server.mjs              — server/index.ts đã bundle bằng esbuild (playwright-core để ngoài)
 *   node_modules/playwright-core/ — thư viện Playwright (không có Chromium, dùng Chrome/Edge trên máy)
 *   public/products/        — ảnh sản phẩm tĩnh
 *   dist/                   — giao diện web đã build (để điện thoại/máy khác mở qua LAN/Tailscale/Cloudflare)
 *   bin/node[.exe]          — binary Node.js chạy worker
 *
 * Cách dùng:
 *   node scripts/build-worker.mjs                       # dùng chính Node đang chạy script
 *   node scripts/build-worker.mjs --node-binary=<path>  # binary Node khác (ví dụ Node universal cho macOS)
 */
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src-tauri', 'resources', 'worker');
const nodeArg = process.argv.find((arg) => arg.startsWith('--node-binary='));
const nodeSource = nodeArg ? path.resolve(nodeArg.slice('--node-binary='.length)) : process.execPath;

function fail(message) {
  console.error(`[build-worker] ${message}`);
  process.exit(1);
}

if (!fs.existsSync(nodeSource)) fail(`Không tìm thấy binary Node: ${nodeSource}`);

// Giữ nguyên README để thư mục luôn tồn tại khi Tauri đọc cấu hình resources.
const keep = new Set(['README.md']);
if (fs.existsSync(OUT)) {
  for (const entry of fs.readdirSync(OUT)) {
    if (!keep.has(entry)) fs.rmSync(path.join(OUT, entry), { recursive: true, force: true });
  }
}
fs.mkdirSync(path.join(OUT, 'bin'), { recursive: true });

console.log('[build-worker] Bundle server/index.ts');
await build({
  entryPoints: [path.join(ROOT, 'server', 'index.ts')],
  outfile: path.join(OUT, 'server.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: ['playwright-core'],
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
  },
  logLevel: 'warning',
});

console.log('[build-worker] Sao chép playwright-core');
const pwSource = path.join(ROOT, 'node_modules', 'playwright-core');
if (!fs.existsSync(pwSource)) fail('Chưa cài playwright-core. Chạy npm ci trước.');
fs.cpSync(pwSource, path.join(OUT, 'node_modules', 'playwright-core'), {
  recursive: true,
  dereference: true,
  filter: (src) => !src.includes(`${path.sep}.git`),
});

console.log('[build-worker] Sao chép ảnh sản phẩm');
fs.cpSync(path.join(ROOT, 'public', 'products'), path.join(OUT, 'public', 'products'), { recursive: true });

// Giao diện web cho thiết bị truy cập từ xa: cần chạy `npm run build` trước.
const distDir = path.join(ROOT, 'dist');
if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('[worker] Thiếu dist/index.html — chạy `npm run build` trước khi đóng gói worker.');
  process.exit(1);
}
fs.cpSync(distDir, path.join(OUT, 'dist'), { recursive: true });

const nodeName = process.platform === 'win32' ? 'node.exe' : 'node';
const nodeTarget = path.join(OUT, 'bin', nodeName);
console.log(`[build-worker] Sao chép Node runtime từ ${nodeSource}`);
fs.copyFileSync(nodeSource, nodeTarget);
fs.chmodSync(nodeTarget, 0o755);

const serverBytes = fs.statSync(path.join(OUT, 'server.mjs')).size;
console.log(`[build-worker] Hoàn tất. server.mjs = ${(serverBytes / 1024).toFixed(0)} KB, thư mục: ${path.relative(ROOT, OUT)}`);
