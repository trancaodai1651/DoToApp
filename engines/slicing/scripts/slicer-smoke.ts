/**
 * Kiểm chứng THẬT bản build DoTo Slicer trong CI (không giả lập): với mỗi máy đích DoToApp hỗ trợ
 * (Flashforge Creator 5, Creator 5 Pro, Snapmaker U1), gọi CLI BambuStudio để slice khối lập phương:
 *   A. 1 vật thể, 1 filament (in đơn đầu)
 *   B. 4 vật thể gán filament 1..4 (--load-filament-ids) → phải có đổi đầu T0–T3
 * rồi đọc G-code (plate_1.gcode trong 3MF xuất ra) và chạy bộ kiểm tra G-code tĩnh của DoToApp
 * (server/printing/gcode/validator.ts: biên máy, nhiệt độ, chuỗi đổi đầu, lệnh nguy hiểm).
 *
 * Kết quả ghi vào <out>/slicer-smoke-report.{json,md}. Mã thoát:
 *   0 — mọi ca đạt (1 đầu và 4 đầu, cả 3 máy)
 *   1 — có ca không đạt → job CI lỗi, không phát hành (v2.0.0-alpha.2 phát hành khi chỉ ca 1 đầu được yêu cầu;
 *       từ alpha.3 slice 4 đầu là chức năng đã công bố nên cũng bắt buộc)
 *
 * Dùng: npx tsx engines/slicing/scripts/slicer-smoke.ts --exe <bambu-studio> --out <thư mục> [--label <nền tảng>]
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { PrinterTargetId } from '../../../shared/printing/types';
import { validateGcode } from '../../../server/printing/gcode/validator';
import { writeSlicerProfileFiles } from '../../../server/printing/profiles/export';
import { getPrinterTarget, PRINTER_TARGET_IDS, targetFilamentFor } from '../../../server/printing/profiles/targets';
import { BAMBU_CLI_EXIT_CODES, normalizeExitCode } from '../../../server/printing/slicer';
import { DEFAULT_ZIP_LIMITS, openZip } from '../../../server/printing/zip';

function arg(name: string): string | null {
  const i = process.argv.indexOf(name);
  return i >= 0 ? (process.argv[i + 1] ?? null) : null;
}

/** STL ASCII khối lập phương cạnh `size` mm, góc dưới tại (x, y, 0). */
export function cubeStl(name: string, x: number, y: number, size = 15): string {
  const v = (i: number, j: number, k: number) => [x + i * size, y + j * size, k * size];
  const quads: [number[], number[], number[], number[], number[]][] = [
    [[0, 0, -1], v(0, 0, 0), v(0, 1, 0), v(1, 1, 0), v(1, 0, 0)],
    [[0, 0, 1], v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)],
    [[0, -1, 0], v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)],
    [[0, 1, 0], v(0, 1, 0), v(0, 1, 1), v(1, 1, 1), v(1, 1, 0)],
    [[-1, 0, 0], v(0, 0, 0), v(0, 0, 1), v(0, 1, 1), v(0, 1, 0)],
    [[1, 0, 0], v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1)],
  ];
  const lines = [`solid ${name}`];
  for (const [n, a, b, c, d] of quads) {
    for (const tri of [
      [a, b, c],
      [a, c, d],
    ]) {
      lines.push(`  facet normal ${n.join(' ')}`, '    outer loop');
      for (const p of tri) lines.push(`      vertex ${p.join(' ')}`);
      lines.push('    endloop', '  endfacet');
    }
  }
  lines.push(`endsolid ${name}`, '');
  return lines.join('\n');
}

export interface SmokeCase {
  target: PrinterTargetId;
  displayName: string;
  name: 'single' | 'four_tools';
  exitCode: number | null;
  exitName: string | null;
  gcodeFound: boolean;
  gcodeBytes: number;
  validatorStatus: string | null;
  errors: string[];
  toolsUsed: number[];
  passed: boolean;
  durationMs: number;
  logTail: string;
}

/** Lý do lỗi do chính CLI ghi (result.json trong --outputdir) + đuôi file log trong --datadir/log. */
export function cliDiagnostics(outDir: string, dataDir: string): string {
  const parts: string[] = [];
  const result = path.join(outDir, 'result.json');
  if (fs.existsSync(result)) {
    try {
      const j = JSON.parse(fs.readFileSync(result, 'utf8')) as { return_code?: number; error_string?: string };
      parts.push(`result.json: return_code=${j.return_code ?? '?'} — ${j.error_string ?? ''}`);
    } catch {
      parts.push(`result.json: ${fs.readFileSync(result, 'utf8').slice(0, 500)}`);
    }
  }
  const logDir = path.join(dataDir, 'log');
  if (fs.existsSync(logDir)) {
    const logs = fs
      .readdirSync(logDir)
      .map((f) => path.join(logDir, f))
      .filter((f) => fs.statSync(f).isFile())
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    if (logs[0]) {
      const lines = fs.readFileSync(logs[0], 'utf8').split(/\r?\n/);
      const interesting = lines.filter((l) => /\[(error|warning)\]|exception|not compatible|unprintable|validate/i.test(l));
      parts.push(`log ${path.basename(logs[0])}:`, ...(interesting.length ? interesting.slice(-25) : lines.slice(-25)));
    }
  }
  return parts.join('\n');
}

/**
 * macOS: khi CLI crash, hệ điều hành ghi báo cáo .ips (JSON) vào DiagnosticReports. Trích luồng bị crash (tên hàm +
 * thư viện) để biết chính xác chỗ lỗi — log của BambuStudio dừng trước khi crash.
 */
export function macCrashReport(sinceMs: number, reportDirs = [path.join(os.homedir(), 'Library/Logs/DiagnosticReports'), '/Library/Logs/DiagnosticReports']): string {
  for (const dir of reportDirs) {
    if (!fs.existsSync(dir)) continue;
    const files = fs
      .readdirSync(dir)
      .filter((f) => /^BambuStudio.*\.(ips|crash)$/i.test(f))
      .map((f) => path.join(dir, f))
      .filter((f) => fs.statSync(f).mtimeMs >= sinceMs - 2000)
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    if (!files[0]) continue;
    const text = fs.readFileSync(files[0], 'utf8');
    const nl = text.indexOf('\n');
    try {
      const body = JSON.parse(text.slice(nl + 1)) as {
        exception?: { type?: string; signal?: string; subtype?: string };
        threads?: { triggered?: boolean; frames?: { symbol?: string; imageIndex?: number; imageOffset?: number }[] }[];
        usedImages?: { name?: string }[];
      };
      const t = body.threads?.find((x) => x.triggered) ?? body.threads?.[0];
      const frames = (t?.frames ?? []).slice(0, 30).map((f, i) => {
        const img = f.imageIndex !== undefined ? (body.usedImages?.[f.imageIndex]?.name ?? '?') : '?';
        return `  #${i} ${f.symbol ?? `0x${(f.imageOffset ?? 0).toString(16)}`} (${img})`;
      });
      const e = body.exception ?? {};
      return [`crash report ${path.basename(files[0])}: ${e.type ?? ''} ${e.signal ?? ''} ${e.subtype ?? ''}`, ...frames].join('\n');
    } catch {
      return `crash report ${path.basename(files[0])}:\n${text.slice(0, 4000)}`;
    }
  }
  return '';
}

function findGcode(outDir: string): string | null {
  const files = fs.existsSync(outDir) ? fs.readdirSync(outDir) : [];
  const direct = files.find((f) => /^plate_1.*\.gcode$/.test(f));
  if (direct) return fs.readFileSync(path.join(outDir, direct), 'utf8');
  for (const f of files.filter((n) => n.endsWith('.3mf'))) {
    // G-code nén rất tốt (văn bản lặp) → nới tỉ lệ nén cho file do chính slicer sinh ra
    const zip = openZip(new Uint8Array(fs.readFileSync(path.join(outDir, f))), {
      ...DEFAULT_ZIP_LIMITS,
      maxTotalUncompressed: 2 * 1024 * 1024 * 1024,
      maxEntryUncompressed: 1024 * 1024 * 1024,
      maxCompressionRatio: 1000,
    });
    const entry = zip.entries.find((e) => /^Metadata\/plate_1\.gcode$/.test(e.name));
    if (entry) return zip.readText(entry.name);
  }
  return null;
}

/** Cờ CLI cho ca nhiều đầu: filament i lên đầu in i, gán thủ công. */
export function fourToolArgs(count: number): string[] {
  const ids = Array.from({ length: count }, (_, i) => i + 1).join(',');
  // Màu filament: không có màu dự án thì CLI không tính lại ma trận xả nhựa theo số đầu in và crash
  // (FilamentGroup::calc_one_change_budget — CI run 47556696820; cũng là BambuStudio issue #12866).
  const colours = ['#E53935', '#43A047', '#1E88E5', '#FDD835'].slice(0, count).join(';');
  return ['--load-filament-ids', ids, '--allow-multicolor-oneplate', '--filament-map-mode', 'Manual', '--filament-map', ids, '--filament-colour', colours];
}

/** Môi trường cho tiến trình CLI. Chẩn đoán: DOTO_SMOKE_GMALLOC=1 (macOS) chạy dưới Guard Malloc để ghi tràn heap
 *  crash ngay tại chỗ (Windows chỉ báo 0xC0000374 heap corruption lúc giải phóng). */
function cliEnv(guardMalloc: boolean): NodeJS.ProcessEnv {
  if (!guardMalloc) return process.env;
  return { ...process.env, DYLD_INSERT_LIBRARIES: '/usr/lib/libgmalloc.dylib', MALLOC_STRICT_SIZE: '1' };
}

/**
 * Chẩn đoán: DOTO_SMOKE_DIAG_CMD = mảng JSON lệnh bọc (vd. cdb.exe với page heap) chạy trước CLI, để lỗi ghi tràn
 * heap dừng đúng tại lệnh ghi sai và in stack. Chỉ dùng trong bước chẩn đoán, không tính vào kết quả.
 */
function diagWrapper(): string[] | null {
  const raw = process.env.DOTO_SMOKE_DIAG_CMD;
  if (!raw) return null;
  const cmd = JSON.parse(raw) as unknown;
  if (!Array.isArray(cmd) || cmd.length === 0 || !cmd.every((x) => typeof x === 'string')) throw new Error('DOTO_SMOKE_DIAG_CMD phải là mảng JSON chuỗi');
  return cmd as string[];
}

function runCase(exe: string, work: string, target: PrinterTargetId, name: SmokeCase['name'], guardMalloc = false, wrapper: string[] | null = null): SmokeCase {
  const dir = path.join(work, `${target}-${name}${guardMalloc ? '-gmalloc' : ''}${wrapper ? '-diag' : ''}`);
  const outDir = path.join(dir, 'out');
  fs.mkdirSync(outDir, { recursive: true });
  const pla = targetFilamentFor(target, 'PLA', 0.4);
  if (!pla) throw new Error(`${target}: không có profile PLA cho đầu phun 0.4`);
  const count = name === 'single' ? 1 : 4;
  const profiles = writeSlicerProfileFiles(path.join(dir, 'profiles'), target, 0.4, Array.from({ length: count }, () => pla));
  const stls = Array.from({ length: count }, (_, i) => {
    const file = path.join(dir, `cube${i + 1}.stl`);
    fs.writeFileSync(file, cubeStl(`cube${i + 1}`, 60 + (i % 2) * 40, 60 + Math.floor(i / 2) * 40));
    return file;
  });
  const args = [
    // Ca nhiều đầu: log mức trace (5) để thấy bước cuối trước khi lỗi
    '--debug', name === 'single' ? '2' : '5',
    '--datadir', path.join(dir, 'datadir'),
    '--arrange', '1',
    '--orient', '0',
    '--slice', '0',
    '--outputdir', outDir,
    '--export-3mf', 'smoke.3mf',
    '--load-settings', profiles.settingsFiles.join(';'),
    '--load-filaments', profiles.filamentFiles.join(';'),
  ];
  if (count > 1) {
    // Gán filament i → đầu in i thủ công, giống 3MF DoToApp xuất ra (threemf/writer.ts: filament_map +
    // filament_map_mode = Manual). Chế độ tự nhóm (Auto) của BambuStudio làm CLI crash với máy 4 đầu (CI run 47513742491).
    // Tên cờ CLI = khoá cấu hình với "_" đổi thành "-" (ConfigOptionDef::cli_args); dạng gạch dưới bị từ chối (-2).
    args.push(...fourToolArgs(count));
  }
  args.push(...stls);

  const started = Date.now();
  const [cmd, cmdArgs] = wrapper ? [wrapper[0], [...wrapper.slice(1), exe, ...args]] : [exe, args];
  const r = spawnSync(cmd, cmdArgs, { encoding: 'utf8', timeout: 30 * 60 * 1000, maxBuffer: 64 * 1024 * 1024, windowsHide: true, env: cliEnv(guardMalloc) });
  const durationMs = Date.now() - started;
  const exitCode = normalizeExitCode(r.status);
  const crashed = r.status === null || (normalizeExitCode(r.status) ?? 0) < -1000;
  let crash = '';
  if (crashed && process.platform === 'darwin') {
    // ReportCrash ghi báo cáo vài giây sau khi tiến trình chết
    for (let i = 0; i < 15 && !crash; i += 1) {
      crash = macCrashReport(started);
      if (!crash) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
    }
  }
  if (crash) fs.writeFileSync(path.join(dir, 'crash.txt'), crash);
  const diag = [cliDiagnostics(outDir, path.join(dir, 'datadir')), crash].filter(Boolean).join('\n');
  const log = `${r.stdout ?? ''}\n${r.stderr ?? ''}${r.error ? `\n${String(r.error)}` : ''}${diag ? `\n${diag}` : ''}`;
  fs.writeFileSync(path.join(dir, 'cli.log'), `${exe} ${args.map((a) => JSON.stringify(a)).join(' ')}\n\n${log}`);
  const gcode = exitCode === 0 ? findGcode(outDir) : null;
  const report = gcode ? validateGcode(gcode, { targetId: target, nozzle: 0.4 }) : null;
  if (gcode) fs.writeFileSync(path.join(dir, 'plate_1.gcode'), gcode);
  const errors = report ? report.issues.filter((i) => i.severity === 'error').map((i) => `${i.code}: ${i.message}`) : [];
  const toolsUsed = report ? [...new Set(report.toolSequence)].sort((a, b) => a - b) : [];
  const toolsOk = name === 'single' ? true : [0, 1, 2, 3].every((t) => toolsUsed.includes(t));
  return {
    target,
    displayName: getPrinterTarget(target).displayName,
    name,
    exitCode,
    exitName: exitCode === null ? null : (BAMBU_CLI_EXIT_CODES[exitCode] ?? 'UNKNOWN'),
    gcodeFound: gcode !== null,
    gcodeBytes: gcode?.length ?? 0,
    validatorStatus: report?.status ?? null,
    errors: errors.slice(0, 20),
    toolsUsed,
    passed: exitCode === 0 && gcode !== null && report !== null && report.status !== 'fail' && toolsOk,
    durationMs,
    logTail: [...log.split(/\r?\n/).filter(Boolean).filter((l) => !crash || !crash.includes(l)).slice(wrapper ? -150 : -40), ...(crash ? crash.split('\n') : [])].join('\n'),
  };
}

export function renderMarkdown(label: string, cases: SmokeCase[]): string {
  const L = [
    `# DoTo Slicer — kiểm chứng slicing thật (${label})`,
    '',
    'Mỗi ca: slice khối lập phương 15 mm bằng CLI của bản build, đọc `plate_1.gcode`, chạy bộ kiểm tra G-code tĩnh của DoToApp.',
    'Đầu phun 0.4 mm, filament PLA chính thức của từng máy. Ca 4 đầu: 4 vật thể gán filament 1–4 → phải có T0, T1, T2, T3.',
    '',
    '| Máy | Ca | Kết quả | Mã thoát | G-code | Kiểm tra G-code | Đầu in dùng | Thời gian |',
    '|---|---|---|---|---|---|---|---|',
  ];
  for (const c of cases) {
    L.push(
      `| ${c.displayName} | ${c.name === 'single' ? '1 đầu' : '4 đầu'} | ${c.passed ? 'ĐẠT' : 'KHÔNG ĐẠT'} | ${c.exitCode ?? '—'} ${c.exitName ?? ''} | ${c.gcodeFound ? `${Math.round(c.gcodeBytes / 1024)} KB` : 'không có'} | ${c.validatorStatus ?? '—'} | ${c.toolsUsed.map((t) => `T${t}`).join(' ') || '—'} | ${(c.durationMs / 1000).toFixed(1)} s |`
    );
  }
  for (const c of cases.filter((x) => !x.passed)) {
    L.push('', `## ${c.displayName} — ${c.name}`, '');
    if (c.errors.length) L.push(...c.errors.map((e) => `- ${e}`), '');
    L.push('```', c.logTail || '(không có log)', '```');
  }
  L.push('', 'Chưa kiểm chứng: in thật trên máy (cần phần cứng). G-code chỉ được kiểm tra tĩnh.', '');
  return L.join('\n');
}

function main() {
  const exe = arg('--exe');
  const out = arg('--out');
  const label = arg('--label') ?? process.platform;
  if (!exe || !out) {
    console.error('Dùng: slicer-smoke.ts --exe <bambu-studio> --out <thư mục> [--label <nền tảng>]');
    process.exit(2);
  }
  fs.mkdirSync(out, { recursive: true });
  const work = path.join(path.resolve(out), 'work');
  const wrapper = diagWrapper();
  if (process.argv.includes('--diag-only')) {
    if (!wrapper) {
      console.error('--diag-only cần DOTO_SMOKE_DIAG_CMD');
      process.exit(2);
    }
    const only = (process.env.DOTO_SMOKE_DIAG_ONLY ?? PRINTER_TARGET_IDS[0]).split(',') as PrinterTargetId[];
    for (const target of only) {
      const c = runCase(path.resolve(exe), work, target, 'four_tools', false, wrapper);
      console.log(`[diag] ${c.displayName} / four_tools: exit=${c.exitCode}`);
      console.log(`${c.logTail}`);
      fs.writeFileSync(path.join(out, `diag-${target}.txt`), fs.readFileSync(path.join(work, `${target}-four_tools-diag`, 'cli.log'), 'utf8'));
    }
    return;
  }
  const cases: SmokeCase[] = [];
  for (const target of PRINTER_TARGET_IDS) {
    for (const name of ['single', 'four_tools'] as const) {
      const c = runCase(path.resolve(exe), work, target, name);
      console.log(`${c.passed ? 'ĐẠT ' : 'LỖI '} ${c.displayName} / ${c.name}: exit=${c.exitCode} gcode=${c.gcodeBytes}B validator=${c.validatorStatus} tools=${c.toolsUsed.join(',')}`);
      if (!c.passed) console.log(c.errors.join('\n') || c.logTail);
      cases.push(c);
    }
  }
  // Chẩn đoán (không tính vào kết quả): chạy lại ca 4 đầu dưới Guard Malloc trên macOS để tìm ghi tràn heap
  if (process.platform === 'darwin' && process.env.DOTO_SMOKE_GMALLOC === '1' && fs.existsSync('/usr/lib/libgmalloc.dylib')) {
    for (const target of PRINTER_TARGET_IDS) {
      const c = runCase(path.resolve(exe), work, target, 'four_tools', true);
      console.log(`[gmalloc] ${c.displayName} / four_tools: exit=${c.exitCode} gcode=${c.gcodeBytes}B`);
      if (c.exitCode !== 0) console.log(c.logTail);
    }
  }
  fs.writeFileSync(path.join(out, 'slicer-smoke-report.json'), `${JSON.stringify({ label, cases }, null, 2)}\n`);
  fs.writeFileSync(path.join(out, 'slicer-smoke-report.md'), renderMarkdown(label, cases));
  const failed = cases.filter((c) => !c.passed);
  if (failed.length > 0) {
    console.error(`Không đạt: ${failed.map((c) => `${c.displayName} (${c.name === 'single' ? '1 đầu' : '4 đầu'})`).join(', ')}`);
    process.exit(1);
  }
}

if (process.argv[1] && /slicer-smoke\.ts$/.test(process.argv[1])) main();
