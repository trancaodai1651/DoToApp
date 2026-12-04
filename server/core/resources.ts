import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import { RUNTIME_DIR } from '../paths';
import { getSetting } from './settings';

/**
 * Nhận diện phần cứng và chọn giới hạn chạy song song theo chế độ hiệu năng.
 * GPU/VRAM chỉ lấy từ công cụ của hệ điều hành; nếu không đọc được thì trả `null` kèm nguồn,
 * không ước lượng số giả.
 */

export type PerformanceMode = 'light' | 'balanced' | 'max';

export interface PerformanceLimits {
  mode: PerformanceMode;
  globalConcurrency: number;
  /** Ngừng nhận task mới khi RAM đã dùng vượt tỉ lệ này. */
  memoryCeiling: number;
  providerConcurrency: number;
}

export function limitsForMode(mode: PerformanceMode, cores = os.cpus().length, totalMemGb = os.totalmem() / 1024 ** 3): PerformanceLimits {
  // Mỗi agent CLI dùng khoảng 300–800 MB; giới hạn thêm theo RAM để máy không bị swap.
  const byMemory = Math.max(1, Math.floor(totalMemGb / 1.5));
  switch (mode) {
    case 'light':
      return { mode, globalConcurrency: Math.max(1, Math.min(2, Math.floor(cores / 4) || 1, byMemory)), memoryCeiling: 0.8, providerConcurrency: 1 };
    case 'max':
      return { mode, globalConcurrency: Math.max(1, Math.min(cores, byMemory, 16)), memoryCeiling: 0.93, providerConcurrency: 4 };
    default:
      return { mode: 'balanced', globalConcurrency: Math.max(1, Math.min(Math.ceil(cores / 2), byMemory, 8)), memoryCeiling: 0.88, providerConcurrency: 2 };
  }
}

export function currentLimits(): PerformanceLimits {
  const mode = getSetting<PerformanceMode>('performance.mode', 'balanced');
  const base = limitsForMode(mode);
  const override = getSetting<Partial<PerformanceLimits>>('performance.overrides', {});
  return { ...base, ...override, mode };
}

export function memoryUsedRatio(): number {
  return 1 - os.freemem() / os.totalmem();
}

let lastCpu = os.cpus().map((c) => c.times);

function cpuUsagePercent(): number {
  const now = os.cpus().map((c) => c.times);
  let idle = 0;
  let total = 0;
  now.forEach((t, i) => {
    const p = lastCpu[i] ?? t;
    const dTotal = t.user + t.nice + t.sys + t.irq + t.idle - (p.user + p.nice + p.sys + p.irq + p.idle);
    total += dTotal;
    idle += t.idle - p.idle;
  });
  lastCpu = now;
  return total > 0 ? Math.round((1 - idle / total) * 1000) / 10 : 0;
}

export interface GpuInfo {
  name: string;
  vramMb: number | null;
  unifiedMemory: boolean;
}

export interface SystemSnapshot {
  capturedAt: string;
  os: { platform: string; release: string; arch: string; hostname: string; appleSilicon: boolean };
  cpu: { model: string; cores: number; usagePercent: number; loadAvg: number[] };
  memory: { totalMb: number; freeMb: number; usedPercent: number };
  disk: { path: string; totalGb: number | null; freeGb: number | null; source: string };
  network: { interfaces: { name: string; address: string; family: string; internal: boolean }[]; throughput: 'not_available' };
  gpu: { devices: GpuInfo[]; source: string };
  uptimeSec: number;
}

let gpuCache: { devices: GpuInfo[]; source: string } | null = null;

function run(cmd: string, args: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 8000, windowsHide: true, maxBuffer: 4_000_000 }, (error, out) =>
      resolve(error ? null : out)
    );
  });
}

export async function detectGpus(): Promise<{ devices: GpuInfo[]; source: string }> {
  if (gpuCache) return gpuCache;
  const appleSilicon = process.platform === 'darwin' && os.arch() === 'arm64';
  let result: { devices: GpuInfo[]; source: string } = { devices: [], source: 'not_available' };
  if (process.platform === 'darwin') {
    const out = await run('system_profiler', ['SPDisplaysDataType', '-json']);
    if (out) {
      const data = JSON.parse(out) as { SPDisplaysDataType?: { sppci_model?: string; spdisplays_vram?: string; _name?: string }[] };
      result = {
        source: 'system_profiler',
        devices: (data.SPDisplaysDataType ?? []).map((g) => {
          const vram = g.spdisplays_vram ? Number.parseInt(g.spdisplays_vram, 10) : NaN;
          return {
            name: g.sppci_model ?? g._name ?? 'GPU',
            vramMb: appleSilicon ? null : Number.isFinite(vram) ? (g.spdisplays_vram?.includes('GB') ? vram * 1024 : vram) : null,
            unifiedMemory: appleSilicon,
          };
        }),
      };
    }
  } else if (process.platform === 'win32') {
    const out = await run('powershell', [
      '-NoProfile',
      '-Command',
      'Get-CimInstance Win32_VideoController | Select-Object Name,AdapterRAM | ConvertTo-Json',
    ]);
    if (out) {
      const parsed = JSON.parse(out) as { Name: string; AdapterRAM: number | null } | { Name: string; AdapterRAM: number | null }[];
      const list = Array.isArray(parsed) ? parsed : [parsed];
      result = {
        // AdapterRAM là số 32-bit nên có thể sai với card >4GB; ghi nguồn để người dùng biết.
        source: 'Win32_VideoController (AdapterRAM tối đa 4 GB)',
        devices: list.map((g) => ({ name: g.Name, vramMb: g.AdapterRAM ? Math.round(g.AdapterRAM / 1024 ** 2) : null, unifiedMemory: false })),
      };
    }
  } else {
    const out = await run('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits']);
    if (out) {
      result = {
        source: 'nvidia-smi',
        devices: out
          .trim()
          .split('\n')
          .map((l) => l.split(',').map((s) => s.trim()))
          .map(([name, mem]) => ({ name, vramMb: Number(mem) || null, unifiedMemory: false })),
      };
    }
  }
  gpuCache = result;
  return result;
}

export async function systemSnapshot(): Promise<SystemSnapshot> {
  const total = os.totalmem();
  const free = os.freemem();
  let disk: SystemSnapshot['disk'] = { path: RUNTIME_DIR, totalGb: null, freeGb: null, source: 'not_available' };
  try {
    fs.mkdirSync(RUNTIME_DIR, { recursive: true });
    const s = fs.statfsSync(RUNTIME_DIR);
    disk = {
      path: RUNTIME_DIR,
      totalGb: Math.round(((s.blocks * s.bsize) / 1024 ** 3) * 10) / 10,
      freeGb: Math.round(((s.bavail * s.bsize) / 1024 ** 3) * 10) / 10,
      source: 'statfs',
    };
  } catch {
    // giữ not_available
  }
  const interfaces = Object.entries(os.networkInterfaces()).flatMap(([name, list]) =>
    (list ?? []).map((i) => ({ name, address: i.address, family: i.family, internal: i.internal }))
  );
  return {
    capturedAt: new Date().toISOString(),
    os: {
      platform: process.platform,
      release: os.release(),
      arch: os.arch(),
      hostname: os.hostname(),
      appleSilicon: process.platform === 'darwin' && os.arch() === 'arm64',
    },
    cpu: { model: os.cpus()[0]?.model ?? 'unknown', cores: os.cpus().length, usagePercent: cpuUsagePercent(), loadAvg: os.loadavg() },
    memory: {
      totalMb: Math.round(total / 1024 ** 2),
      freeMb: Math.round(free / 1024 ** 2),
      usedPercent: Math.round((1 - free / total) * 1000) / 10,
    },
    disk,
    network: { interfaces, throughput: 'not_available' },
    gpu: await detectGpus(),
    uptimeSec: Math.round(os.uptime()),
  };
}
