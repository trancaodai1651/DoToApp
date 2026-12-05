import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import type { SliceJobInfo, SlicerStatus } from '../../shared/printing/types';
import { BAMBU_STUDIO_PIN } from './profiles/sources';

/**
 * Adapter slicer sidecar (BambuStudio CLI, AGPL-3.0, build trong CI — xem engines/slicing/).
 *
 * Cờ CLI lấy từ BambuStudio v02.09.02.62:
 *   src/libslic3r/PrintConfig.cpp (CLIActionsConfigDef / CLITransformConfigDef / CLIMiscConfigDef) và
 *   src/libslic3r/Config.cpp `ConfigOptionDef::cli_args` (khoá không khai báo `cli` → đổi "_" thành "-").
 *   --slice <0=mọi plate|i>, --export-3mf <file>, --load-settings "a.json;b.json", --load-filaments "f1.json;f2.json",
 *   --outputdir <dir>, --debug <0..5>.
 * Mã thoát: src/libslic3r/Utils.hpp (CLI_SUCCESS = 0, CLI_* âm).
 *
 * Chỉ chạy bằng spawn/execFile với mảng argv (không qua shell). Huỷ = kill đúng tiến trình con của job.
 * Việc slice máy 4 đầu in độc lập bằng BambuStudio CHƯA ĐƯỢC XÁC MINH.
 */

export const BAMBU_CLI_EXIT_CODES: Record<number, string> = {
  0: 'CLI_SUCCESS',
  [-1]: 'CLI_ENVIRONMENT_ERROR',
  [-2]: 'CLI_INVALID_PARAMS',
  [-3]: 'CLI_FILE_NOTFOUND',
  [-4]: 'CLI_FILELIST_INVALID_ORDER',
  [-5]: 'CLI_CONFIG_FILE_ERROR',
  [-6]: 'CLI_DATA_FILE_ERROR',
  [-7]: 'CLI_INVALID_PRINTER_TECH',
  [-8]: 'CLI_UNSUPPORTED_OPERATION',
  [-13]: 'CLI_EXPORT_3MF_ERROR',
  [-14]: 'CLI_OUT_OF_MEMORY',
  [-15]: 'CLI_3MF_NOT_SUPPORT_MACHINE_CHANGE',
  [-16]: 'CLI_3MF_NEW_MACHINE_NOT_SUPPORTED',
  [-17]: 'CLI_PROCESS_NOT_COMPATIBLE',
  [-18]: 'CLI_INVALID_VALUES_IN_3MF',
  [-20]: 'CLI_PRINTABLE_SIZE_REDUCED',
  [-50]: 'CLI_NO_SUITABLE_OBJECTS',
  [-51]: 'CLI_VALIDATE_ERROR',
  [-52]: 'CLI_OBJECTS_PARTLY_INSIDE',
  [-58]: 'CLI_SLICING_TIME_EXCEEDS_LIMIT',
  [-59]: 'CLI_TRIANGLE_COUNT_EXCEEDS_LIMIT',
  [-62]: 'CLI_FILAMENTS_DIFFERENT_TEMP',
  [-66]: 'CLI_FILAMENT_CAN_NOT_MAP',
  [-68]: 'CLI_FILAMENTS_NOT_SUPPORTED_BY_EXTRUDER',
  [-100]: 'CLI_SLICING_ERROR',
  [-101]: 'CLI_GCODE_PATH_CONFLICTS',
  [-102]: 'CLI_GCODE_PATH_IN_UNPRINTABLE_AREA',
  [-104]: 'CLI_GCODE_PATH_OUTSIDE',
};

/** Chuẩn hoá mã thoát về số âm của BambuStudio (POSIX: 0..255, Windows: uint32). */
export function normalizeExitCode(code: number | null): number | null {
  if (code === null) return null;
  if (code > 0x7fffffff) return code - 0x100000000;
  if (code > 127 && code < 256) return code - 256;
  return code;
}

export interface SlicerLocateOptions {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  exists?: (p: string) => boolean;
}

/** Vị trí tìm executable theo thứ tự ưu tiên. */
export function slicerCandidates(options: SlicerLocateOptions = {}): string[] {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const out: string[] = [];
  if (env.DOTO_SLICER_PATH) out.push(env.DOTO_SLICER_PATH);
  const resDir = env.DOTO_SLICER_RESOURCE_DIR ?? env.DOTO_RESOURCE_DIR;
  if (resDir) {
    if (platform === 'win32') out.push(path.join(resDir, 'bambu-slicer', 'bambu-studio.exe'));
    else if (platform === 'darwin') out.push(path.join(resDir, 'bambu-slicer', 'BambuStudio.app', 'Contents', 'MacOS', 'BambuStudio'));
    else out.push(path.join(resDir, 'bambu-slicer', 'bin', 'bambu-studio'));
  }
  if (platform === 'win32') {
    const pf = env.ProgramFiles ?? 'C:\\Program Files';
    // DoTo Slicer cài riêng (bộ cài trong GitHub Release), rồi tới Bambu Studio gốc (không có profile máy đích)
    out.push(path.win32.join(pf, 'DoTo Slicer', 'bambu-studio.exe'));
    out.push(path.win32.join(pf, 'Bambu Studio', 'bambu-studio.exe'));
  } else if (platform === 'darwin') {
    out.push('/Applications/DoTo Slicer.app/Contents/MacOS/BambuStudio');
    out.push('/Applications/BambuStudio.app/Contents/MacOS/BambuStudio');
  } else {
    out.push('/usr/bin/bambu-studio', '/usr/local/bin/bambu-studio');
  }
  return out;
}

/** Vendor bundle DoTo Slicer phải có (engines/slicing/scripts/install-vendor-profiles.ts). */
export const REQUIRED_VENDOR_BUNDLES = ['Flashforge', 'Snapmaker'] as const;

function vendorProfilesPath(executable: string, platform: NodeJS.Platform, vendor: string): string {
  if (platform === 'darwin') {
    return path.join(path.dirname(path.dirname(executable)), 'Resources', 'profiles', `${vendor}.json`);
  }
  return path.join(path.dirname(executable), 'resources', 'profiles', `${vendor}.json`);
}

const GUIDANCE = [
  'Chưa tìm thấy DoTo Slicer (slicer dựa trên BambuStudio).',
  'Cài DoTo Slicer từ GitHub Release, hoặc build bằng workflow .github/workflows/build-slicer.yml.',
  'Sau đó đặt biến môi trường DOTO_SLICER_PATH trỏ tới bambu-studio(.exe) hoặc DOTO_SLICER_RESOURCE_DIR tới thư mục resources của app.',
  'Bambu Studio bản gốc KHÔNG có profile Flashforge Creator 5 / 5 Pro và Snapmaker U1 — cần DoTo Slicer (engines/slicing).',
];

export async function probeSlicerVersion(executable: string, timeoutMs = 15000): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(executable, ['--help'], { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (_err, stdout) => {
      const m = /BambuStudio-([0-9.]+)/.exec(String(stdout ?? ''));
      resolve(m ? m[1] : null);
    });
  });
}

export async function getSlicerStatus(options: SlicerLocateOptions & { probe?: boolean } = {}): Promise<SlicerStatus> {
  const exists = options.exists ?? ((p: string) => {
    try {
      return fs.statSync(p).isFile();
    } catch {
      return false;
    }
  });
  const platform = options.platform ?? process.platform;
  const searched = slicerCandidates(options);
  const found = searched.find((p) => exists(p)) ?? null;
  const upstream = { project: BAMBU_STUDIO_PIN.project, tag: BAMBU_STUDIO_PIN.tag, commit: BAMBU_STUDIO_PIN.commit };
  if (!found) {
    return { status: 'unavailable', executablePath: null, version: null, searched, vendorProfilesFound: false, guidance: GUIDANCE, upstream };
  }
  const missingVendors = REQUIRED_VENDOR_BUNDLES.filter((v) => !exists(vendorProfilesPath(found, platform, v)));
  const vendorProfilesFound = missingVendors.length === 0;
  const version = options.probe ? await probeSlicerVersion(found) : null;
  return {
    status: vendorProfilesFound ? 'available' : 'available_without_target_profiles',
    executablePath: found,
    version,
    searched,
    vendorProfilesFound,
    guidance: vendorProfilesFound
      ? ['Slicer sẵn sàng. Kết quả slice cho máy 4 đầu in độc lập vẫn CHƯA ĐƯỢC XÁC MINH trên máy thật.']
      : [
          `Tìm thấy slicer nhưng thiếu vendor profile: ${missingVendors.map((v) => `resources/profiles/${v}.json`).join(', ')}.`,
          'Dùng DoTo Slicer (bộ cài trong GitHub Release hoặc build từ build-slicer.yml) — có profile Creator 5 / 5 Pro và Snapmaker U1.',
        ],
    upstream,
  };
}

export interface SliceRequest {
  executable: string;
  projectId: string;
  input3mf: string;
  outputDir: string;
  /** File JSON machine + process (đã làm phẳng) */
  settingsFiles: string[];
  filamentFiles: string[];
  plate?: number;
  timeoutMs?: number;
}

/** Dựng argv theo cờ CLI thật của BambuStudio (không qua shell). */
export function buildSliceArgs(req: Omit<SliceRequest, 'executable' | 'projectId' | 'timeoutMs'>): string[] {
  for (const f of [...req.settingsFiles, ...req.filamentFiles]) {
    if (f.includes(';')) throw new Error(`Đường dẫn không được chứa ";" (dấu phân tách danh sách của BambuStudio): ${f}`);
  }
  const plate = req.plate ?? 0;
  if (!Number.isInteger(plate) || plate < 0) throw new Error('plate phải là số nguyên ≥ 0');
  const args = ['--debug', '2', '--slice', String(plate), '--outputdir', req.outputDir, '--export-3mf', 'sliced.gcode.3mf'];
  if (req.settingsFiles.length > 0) args.push('--load-settings', req.settingsFiles.join(';'));
  if (req.filamentFiles.length > 0) args.push('--load-filaments', req.filamentFiles.join(';'));
  args.push(req.input3mf);
  return args;
}

interface RunningJob {
  info: SliceJobInfo;
  child: ChildProcess | null;
  timer: NodeJS.Timeout | null;
}

export class SliceJobManager {
  private jobs = new Map<string, RunningJob>();
  private readonly spawner: typeof spawn;

  constructor(spawner: typeof spawn = spawn) {
    this.spawner = spawner;
  }

  start(req: SliceRequest): SliceJobInfo {
    const jobId = randomUUID();
    const args = buildSliceArgs(req);
    fs.mkdirSync(req.outputDir, { recursive: true });
    const info: SliceJobInfo = {
      jobId,
      projectId: req.projectId,
      status: 'running',
      startedAt: new Date().toISOString(),
      finishedAt: null,
      exitCode: null,
      exitMeaning: null,
      outputFiles: [],
      logTail: '',
    };
    const child = this.spawner(req.executable, args, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const job: RunningJob = { info, child, timer: null };
    this.jobs.set(jobId, job);
    const append = (chunk: Buffer) => {
      info.logTail = (info.logTail + chunk.toString('utf8')).slice(-8000);
    };
    child.stdout?.on('data', append);
    child.stderr?.on('data', append);
    job.timer = setTimeout(() => {
      if (info.status === 'running') {
        info.status = 'timeout';
        this.kill(job);
      }
    }, req.timeoutMs ?? 30 * 60 * 1000);
    child.on('error', (error) => {
      append(Buffer.from(`\n[spawn error] ${error.message}\n`));
      if (info.status === 'running') info.status = 'failed';
      this.finish(job, null, req.outputDir);
    });
    child.on('close', (code) => this.finish(job, code, req.outputDir));
    return { ...info };
  }

  private finish(job: RunningJob, code: number | null, outputDir: string) {
    if (job.timer) clearTimeout(job.timer);
    job.timer = null;
    const info = job.info;
    if (info.finishedAt) return;
    info.finishedAt = new Date().toISOString();
    const norm = normalizeExitCode(code);
    info.exitCode = norm;
    info.exitMeaning = norm === null ? null : (BAMBU_CLI_EXIT_CODES[norm] ?? `mã ${norm} (không có trong bảng)`);
    if (info.status === 'running') info.status = norm === 0 ? 'succeeded' : 'failed';
    try {
      info.outputFiles = fs.readdirSync(outputDir).filter((f) => /\.(3mf|gcode|json)$/i.test(f));
    } catch {
      info.outputFiles = [];
    }
    job.child = null;
  }

  private kill(job: RunningJob) {
    const child = job.child;
    if (!child || child.exitCode !== null) return;
    child.kill('SIGTERM');
    setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }, 5000).unref();
  }

  cancel(jobId: string): SliceJobInfo | null {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    if (job.info.status === 'running') {
      job.info.status = 'cancelled';
      this.kill(job);
    }
    return { ...job.info };
  }

  get(jobId: string): SliceJobInfo | null {
    const job = this.jobs.get(jobId);
    return job ? { ...job.info } : null;
  }

  list(projectId?: string): SliceJobInfo[] {
    return [...this.jobs.values()].map((j) => ({ ...j.info })).filter((j) => !projectId || j.projectId === projectId);
  }
}
