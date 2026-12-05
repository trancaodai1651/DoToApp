#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const MEMORY_DIR = path.join(ROOT, '.agent-memory');
const HANDOFF_LOGS_DIR = path.join(MEMORY_DIR, 'handoff-logs');
const HANDOFF_PATH = path.join(MEMORY_DIR, 'HANDOFF.md');
const DIR_MAP_PATH = path.join(MEMORY_DIR, 'DIRECTORY_MAP.md');
const STATE_PATH = path.join(MEMORY_DIR, 'state.json');

const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'target',
  'handoff-logs',
  'icons',
  '.doto-data',
  '.claude',
]);

/** Thư mục sinh ra khi đóng gói worker hoặc build Tauri (không commit). README của worker vẫn được kiểm tra. */
const IGNORED_PATH_PREFIXES = ['src-tauri/resources/worker/', 'src-tauri/resources/bambu-slicer/', 'src-tauri/gen/'];

function parseArgs(argv) {
  const mode = argv[2] || 'start';
  const opts = { agent: 'antigravity', summary: '' };
  for (const arg of argv.slice(3)) {
    if (arg.startsWith('--agent=')) {
      opts.agent = arg.slice('--agent='.length).trim().toLowerCase();
    } else if (arg.startsWith('--summary=')) {
      opts.summary = arg.slice('--summary='.length).trim();
    }
  }
  return { mode, ...opts };
}

function collectProjectFiles(dir, relPrefix = '') {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectProjectFiles(fullPath, relPath));
    } else if (!IGNORED_PATH_PREFIXES.some((prefix) => `${relPath}`.startsWith(prefix)) || relPath.endsWith('README.md')) {
      results.push(relPath);
    }
  }
  return results;
}

function verifyDirectoryMap() {
  if (!fs.existsSync(DIR_MAP_PATH)) {
    console.error('[ERROR] Missing .agent-memory/DIRECTORY_MAP.md!');
    process.exit(1);
  }
  const mapContent = fs.readFileSync(DIR_MAP_PATH, 'utf8');
  const allFiles = collectProjectFiles(ROOT);
  const undocumented = allFiles.filter((relFile) => {
    const baseName = path.basename(relFile);
    return !mapContent.includes(relFile) && !mapContent.includes(baseName);
  });

  if (undocumented.length > 0) {
    console.warn(
      `[WARN] Phát hiện ${undocumented.length} file chưa được mô tả trong .agent-memory/DIRECTORY_MAP.md:`
    );
    for (const f of undocumented) {
      console.warn(`  - ${f}`);
    }
    return { ok: false, totalFiles: allFiles.length, undocumented };
  }

  console.log(
    `[VERIFY OK] Toàn bộ ${allFiles.length}/${allFiles.length} file trong dự án đều đã có mặt trong .agent-memory/DIRECTORY_MAP.md.`
  );
  return { ok: true, totalFiles: allFiles.length, undocumented: [] };
}

function runStart(agent) {
  console.log('==============================================================');
  console.log(`[PRE-RUN PROTOCOL] Khởi động phiên cho AI Agent: ${agent.toUpperCase()}`);
  console.log('==============================================================');
  verifyDirectoryMap();

  if (fs.existsSync(HANDOFF_PATH)) {
    console.log('\n--- NỘI DUNG FILE BÀN GIAO HIỆN TẠI (.agent-memory/HANDOFF.md) ---');
    console.log(fs.readFileSync(HANDOFF_PATH, 'utf8'));
  } else {
    console.log('[INFO] Chưa có HANDOFF.md — sẽ được tạo khi khởi động server hoặc chạy finish.');
  }
}

function runFinish(agent, summary) {
  fs.mkdirSync(HANDOFF_LOGS_DIR, { recursive: true });
  const check = verifyDirectoryMap();
  const nowIso = new Date().toISOString();

  let state = {
    lastAgent: agent,
    sessionTitle: summary || `Phiên làm việc hoàn tất bởi ${agent.toUpperCase()}`,
    completedItems: [],
    inProgressItems: [],
    nextStepsForNextAgent: [
      'Đọc .agent-memory/HANDOFF.md, PROJECT_MEMORY.md và DIRECTORY_MAP.md đầu phiên kế tiếp',
      'Tiếp tục mở rộng kịch bản Browser Automation hoặc tích hợp khóa Official API khi người dùng cung cấp',
    ],
    criticalWarnings: [
      'Bảo toàn kiến trúc Dual-Adapter cho toàn bộ kênh Ads (FB, Shopee, TikTok) và MXH (FB, YT, Threads, IG, TikTok).',
      'Mọi file mới thêm vào dự án phải cập nhật mô tả vào .agent-memory/DIRECTORY_MAP.md.',
    ],
    campaigns: [],
    socialPosts: [],
    interactions: [],
  };

  if (fs.existsSync(STATE_PATH)) {
    try {
      state = { ...state, ...JSON.parse(fs.readFileSync(STATE_PATH, 'utf8')) };
    } catch {
      // ignore parse issue
    }
  }

  state.lastAgent = agent;
  state.lastUpdatedAt = nowIso;
  if (summary) {
    state.sessionTitle = summary;
    state.completedItems = [
      `[${agent.toUpperCase()}] ${summary}`,
      ...(state.completedItems || []).slice(0, 8),
    ];
  }

  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), 'utf8');

  const md = `# BIÊN BẢN BÀN GIAO CÔNG VIỆC LIÊN PHIÊN (HANDOFF.md)

> **QUY TẮC BẮT BUỘC CHO MỌI AI AGENT (ANTIGRAVITY / CLAUDE / CODEX):**
> 1. **Đầu phiên chạy:** Bắt buộc đọc toàn bộ file này cùng \`.agent-memory/PROJECT_MEMORY.md\` và \`.agent-memory/DIRECTORY_MAP.md\` trước khi sửa code hoặc thực thi nghiệp vụ.
> 2. **Cuối phiên chạy:** Bắt buộc cập nhật lại file \`HANDOFF.md\` này và ghi bản lưu vào \`.agent-memory/handoff-logs/\` trước khi kết thúc phiên.

## 1. Thông Tin Phiên Gần Nhất
- **Agent thực hiện cuối cùng:** \`${agent.toUpperCase()}\`
- **Thời điểm bàn giao:** \`${nowIso}\`
- **Tóm tắt phiên:** ${state.sessionTitle}
- **Kiểm tra bản đồ thư mục (DIRECTORY_MAP.md):** ${
    check.ok
      ? `Đạt 100% (${check.totalFiles} file đã mô tả đầy đủ)`
      : `Cần bổ sung ${check.undocumented.length} file`
  }

## 2. Các Hạng Mục Đã Hoàn Thành
${(state.completedItems || []).map((i) => `- [x] ${i}`).join('\n')}

## 3. Trạng Thái Hiện Tại & Hạng Mục Đang Mở
- Chiến dịch Ads đang lưu: **${(state.campaigns || []).length} chiến dịch**
- Bài đăng 5 MXH đang quản lý: **${(state.socialPosts || []).length} bài**
- Hội thoại Comment/Inbox chờ phản hồi: **${
    (state.interactions || []).filter((x) => x.status !== 'replied').length
  } hội thoại**
${(state.inProgressItems || []).map((i) => `- [ ] ${i}`).join('\n')}

## 4. Hướng Dẫn Tiếp Tục Cho Agent Kế Tiếp (Antigravity / Claude / Codex)
${(state.nextStepsForNextAgent || []).map((s, idx) => `${idx + 1}. ${s}`).join('\n')}

## 5. Ràng Buộc Kỹ Thuật Bất Biến
${(state.criticalWarnings || []).map((w) => `- **Lưu ý:** ${w}`).join('\n')}
`;

  fs.writeFileSync(HANDOFF_PATH, md, 'utf8');
  const stamp = nowIso.replace(/[:.]/g, '-').slice(0, 19);
  const archiveFile = path.join(HANDOFF_LOGS_DIR, `${stamp}_${agent}.md`);
  fs.writeFileSync(archiveFile, md, 'utf8');

  console.log(`[POST-RUN HANDOFF SAVED] Đã cập nhật .agent-memory/HANDOFF.md`);
  console.log(`[ARCHIVE CREATED] ${path.relative(ROOT, archiveFile)}`);

  if (!check.ok) {
    process.exit(1);
  }
}

const { mode, agent, summary } = parseArgs(process.argv);
if (mode === 'verify') {
  const res = verifyDirectoryMap();
  if (!res.ok) process.exit(1);
} else if (mode === 'finish') {
  runFinish(agent, summary);
} else {
  runStart(agent);
}
