#!/usr/bin/env node
/**
 * Quét bảo mật cho CI:
 *  1. Tìm chuỗi trông như secret trong mọi file Git theo dõi (token GitHub/Slack/AWS, private key, JWT...).
 *  2. Báo cáo giấy phép của dependency production (node_modules) và đánh dấu gói thiếu giấy phép.
 * Mã thoát 1 nếu phát hiện secret hoặc gói không rõ giấy phép. Ghi báo cáo vào --out (mặc định security-report.json).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const out = (process.argv.find((a) => a.startsWith('--out=')) ?? '--out=security-report.json').slice(6);

const PATTERNS = [
  ['github_token', /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
  ['slack_token', /\bxox[abpr]-[A-Za-z0-9-]{10,}\b/],
  ['aws_access_key', /\bAKIA[0-9A-Z]{16}\b/],
  ['private_key', /-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
  ['openai_like_key', /\bsk-[A-Za-z0-9_-]{32,}\b/],
  ['jwt', /\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\b/],
];
// File kiểm thử/regex chứa mẫu giả có chủ đích.
const ALLOW = [/\.test\.ts$/, /^scripts\/security-scan\.mjs$/, /^server\/memory\/service\.ts$/];

const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
const findings = [];
for (const file of files) {
  if (ALLOW.some((r) => r.test(file))) continue;
  const full = path.join(ROOT, file);
  let text;
  try {
    const st = fs.statSync(full);
    if (!st.isFile() || st.size > 2_000_000) continue;
    text = fs.readFileSync(full, 'utf8');
  } catch {
    continue;
  }
  if (text.includes('\0')) continue;
  text.split('\n').forEach((line, i) => {
    for (const [kind, re] of PATTERNS) if (re.test(line)) findings.push({ file, line: i + 1, kind });
  });
}

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const seen = new Map();
const walk = (name) => {
  if (seen.has(name)) return;
  const dir = path.join(ROOT, 'node_modules', name);
  const file = path.join(dir, 'package.json');
  if (!fs.existsSync(file)) return;
  const p = JSON.parse(fs.readFileSync(file, 'utf8'));
  const license = typeof p.license === 'string' ? p.license : p.license?.type ?? (Array.isArray(p.licenses) ? p.licenses.map((l) => l.type).join(' OR ') : null);
  seen.set(name, { name, version: p.version, license });
  for (const dep of Object.keys(p.dependencies ?? {})) walk(dep);
};
for (const dep of Object.keys(pkg.dependencies ?? {})) walk(dep);
const licenses = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
const unknown = licenses.filter((l) => !l.license);
const copyleft = licenses.filter((l) => /GPL|AGPL|LGPL|SSPL|EUPL/i.test(l.license ?? ''));

const report = { scannedFiles: files.length, secretFindings: findings, dependencies: licenses.length, unknownLicense: unknown, copyleft, licenses };
fs.writeFileSync(out, JSON.stringify(report, null, 2));
console.log(`[security-scan] ${files.length} file, ${findings.length} nghi vấn secret, ${licenses.length} dependency production, ${unknown.length} không rõ giấy phép, ${copyleft.length} copyleft.`);
for (const f of findings) console.log(`  SECRET? ${f.kind} ${f.file}:${f.line}`);
for (const u of unknown) console.log(`  LICENSE? ${u.name}@${u.version}`);
process.exit(findings.length || unknown.length ? 1 : 0);
