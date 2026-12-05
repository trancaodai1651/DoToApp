#!/usr/bin/env node
/**
 * Kiểm tra trước khi phát hành: tag đúng SemVer, khớp version trong package.json,
 * phần số khớp version Tauri/Cargo (MSI chỉ nhận version dạng số), và không dùng lại v1.0.0.
 * Dùng: node scripts/check-release-version.mjs v2.0.0-alpha.1
 */
import fs from 'node:fs';

const tag = process.argv[2] ?? '';
const fail = (msg) => {
  console.error(`[release-check] ${msg}`);
  process.exit(1);
};
const m = tag.match(/^v(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.]+)?$/);
if (!m) fail(`Tag "${tag}" không đúng dạng vX.Y.Z hoặc vX.Y.Z-pre`);
if (tag === 'v1.0.0') fail('Không phát hành đè lên v1.0.0 đã có');
const version = tag.slice(1);
const core = `${m[1]}.${m[2]}.${m[3]}`;
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
const tauri = JSON.parse(fs.readFileSync('src-tauri/tauri.conf.json', 'utf8')).version;
const cargo = fs.readFileSync('src-tauri/Cargo.toml', 'utf8').match(/^version = "([^"]+)"/m)?.[1];
if (pkg !== version) fail(`package.json version ${pkg} ≠ tag ${version}`);
if (tauri !== core) fail(`tauri.conf.json version ${tauri} ≠ ${core}`);
if (cargo !== core) fail(`Cargo.toml version ${cargo} ≠ ${core}`);
console.log(`[release-check] OK: tag ${tag}, app ${core}, prerelease=${Boolean(m[4])}`);
