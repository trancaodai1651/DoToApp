#!/usr/bin/env node
/**
 * Chạy toàn bộ test server với thư mục dữ liệu tạm (DOTO_DATA_DIR) để test không ghi vào
 * .agent-memory/state.json hay dữ liệu thật của người dùng.
 * Dùng: node scripts/run-tests.mjs [mẫu file test...]
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'doto-test-data-'));
const patterns = process.argv.slice(2);
const tsxCli = path.join('node_modules', 'tsx', 'dist', 'cli.mjs');
const result = spawnSync(process.execPath, [tsxCli, '--test', ...(patterns.length ? patterns : ['server/**/*.test.ts'])], {
  stdio: 'inherit',
  env: { ...process.env, DOTO_DATA_DIR: dataDir, DOTO_DISABLE_USAGE_POLLING: '1', NODE_NO_WARNINGS: '1' },
});
fs.rmSync(dataDir, { recursive: true, force: true });
process.exit(result.status ?? 1);
