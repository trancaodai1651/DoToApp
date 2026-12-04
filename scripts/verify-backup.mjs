#!/usr/bin/env node
/**
 * Xác minh bản sao lưu DoToApp:
 *  - Commit HEAD của bản sao trùng với nguồn.
 *  - Mọi file được Git theo dõi ở commit đó đều tồn tại trong bản sao.
 *  - Bản sao không chứa thư mục nặng hoặc file nhạy cảm (node_modules, target, .doto-data, .env...).
 * In báo cáo JSON; mã thoát 0 khi đạt, 1 khi không đạt.
 *
 * Dùng: node scripts/verify-backup.mjs --backup=<đích> [--source=<repo nguồn>]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function arg(name) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : undefined;
}

function git(cwd, args) {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim();
}

const source = path.resolve(arg('source') ?? process.cwd());
const backup = arg('backup') ? path.resolve(arg('backup')) : undefined;
if (!backup) {
  console.error('Thiếu --backup=<thư mục>');
  process.exit(2);
}

const FORBIDDEN = ['node_modules', 'src-tauri/target', '.doto-data', '.env', '.doto-local.json'];
const report = {
  source,
  backup,
  checkedAt: new Date().toISOString(),
  sourceSha: null,
  backupSha: null,
  shaMatch: false,
  trackedFiles: 0,
  missingFiles: [],
  forbiddenPresent: [],
  ok: false,
  error: null,
};

try {
  if (!fs.existsSync(backup)) throw new Error('Thư mục backup không tồn tại');
  report.sourceSha = git(source, ['rev-parse', 'HEAD']);
  report.backupSha = git(backup, ['rev-parse', 'HEAD']);
  report.shaMatch = report.sourceSha === report.backupSha;

  const files = git(backup, ['ls-tree', '-r', '--name-only', 'HEAD']).split('\n').filter(Boolean);
  report.trackedFiles = files.length;
  report.missingFiles = files.filter((f) => !fs.existsSync(path.join(backup, f))).slice(0, 50);
  report.forbiddenPresent = FORBIDDEN.filter((f) => fs.existsSync(path.join(backup, f)));
  report.ok = report.shaMatch && report.missingFiles.length === 0 && report.forbiddenPresent.length === 0;
} catch (error) {
  report.error = error instanceof Error ? error.message : String(error);
}

console.log(JSON.stringify(report, null, 2));
console.log(report.ok ? '[VERIFY-BACKUP OK]' : '[VERIFY-BACKUP FAILED]');
process.exit(report.ok ? 0 : 1);
