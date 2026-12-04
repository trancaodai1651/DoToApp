import type { ChildProcess } from 'node:child_process';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { getSetting, setSetting } from '../core/settings';
import { killProcessTree, runProcess } from '../core/supervisor';
import { newId } from '../core/taskStore';
import { findOnPath } from '../providers/executables';
import { deleteSecret, getSecret, setSecret } from '../security/secrets';

/**
 * Remote Access qua Tailscale và Cloudflare Tunnel.
 * - Tailscale: chỉ dùng `tailscale serve` (riêng tư trong tailnet, có HTTPS). KHÔNG bao giờ bật Funnel.
 * - Cloudflare: chạy `cloudflared tunnel run` với token tunnel do người dùng tạo trên Cloudflare
 *   (token lưu trong kho secret của OS, truyền qua biến môi trường TUNNEL_TOKEN, không qua argv).
 *   Hostname/Access/Zero Trust cấu hình trên Cloudflare; app hiển thị cảnh báo nếu chưa xác nhận Access.
 * Mọi lệnh chạy bằng argv. Môi trường phát triển không có tailscale/cloudflared → NOT VERIFIED.
 */

const TAILSCALE_PATHS = ['/Applications/Tailscale.app/Contents/MacOS/Tailscale', 'C:\\Program Files\\Tailscale\\tailscale.exe'];
const CLOUDFLARED_PATHS = ['/opt/homebrew/bin/cloudflared', '/usr/local/bin/cloudflared', 'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe', 'C:\\Program Files\\cloudflared\\cloudflared.exe'];

function locate(name: string, extra: string[]): string | null {
  const custom = getSetting<string | null>(`remote.${name}Path`, null);
  if (custom && fs.existsSync(custom)) return custom;
  return findOnPath([name]) ?? extra.find((p) => fs.existsSync(p)) ?? null;
}

async function cmd(exe: string, args: string[], timeoutMs = 20_000) {
  return runProcess({ command: exe, args, cwd: process.cwd(), timeoutMs });
}

export interface TailscaleStatus {
  installed: boolean;
  version: string | null;
  loggedIn: boolean;
  ips: string[];
  magicDns: string | null;
  serveUrl: string | null;
  detail: string;
}

export async function tailscaleStatus(port: number): Promise<TailscaleStatus> {
  const exe = locate('tailscale', TAILSCALE_PATHS);
  const empty = { installed: false, version: null, loggedIn: false, ips: [], magicDns: null, serveUrl: null };
  if (!exe) return { ...empty, detail: 'Chưa cài Tailscale (tailscale.com/download)' };
  const version = (await cmd(exe, ['version'])).stdout.split('\n')[0]?.trim() || null;
  const st = await cmd(exe, ['status', '--json']);
  let data: { BackendState?: string; Self?: { TailscaleIPs?: string[]; DNSName?: string } } = {};
  try {
    data = JSON.parse(st.stdout);
  } catch {
    return { ...empty, installed: true, version, detail: st.stderr.trim() || 'Không đọc được trạng thái Tailscale' };
  }
  const loggedIn = data.BackendState === 'Running';
  const magicDns = data.Self?.DNSName ? data.Self.DNSName.replace(/\.$/, '') : null;
  let serveUrl: string | null = null;
  const serve = await cmd(exe, ['serve', 'status', '--json']);
  if (serve.exitCode === 0 && serve.stdout.includes(`127.0.0.1:${port}`) && magicDns) serveUrl = `https://${magicDns}`;
  return {
    installed: true,
    version,
    loggedIn,
    ips: data.Self?.TailscaleIPs ?? [],
    magicDns,
    serveUrl,
    detail: loggedIn ? 'Đã kết nối tailnet' : `Trạng thái: ${data.BackendState ?? 'không rõ'} — chạy "tailscale up" để đăng nhập`,
  };
}

export async function setTailscaleServe(enabled: boolean, port: number): Promise<void> {
  const exe = locate('tailscale', TAILSCALE_PATHS);
  if (!exe) throw new Error('Chưa cài Tailscale');
  const args = enabled ? ['serve', '--bg', '--https=443', `http://127.0.0.1:${port}`] : ['serve', '--https=443', 'off'];
  const r = await cmd(exe, args, 30_000);
  if (r.exitCode !== 0) throw new Error(`tailscale serve thất bại: ${r.stderr.trim() || r.stdout.trim()}`);
}

// ── Cloudflare Tunnel ─────────────────────────────────────────

export interface TunnelProfile {
  id: string;
  name: string;
  hostname: string;
  localPort: number;
  accessProtected: boolean;
}

interface RunningTunnel {
  child: ChildProcess;
  logs: string[];
  lastError: string | null;
}

const running = new Map<string, RunningTunnel>();
const lastErrors = new Map<string, string>();

export function tunnelProfiles(): TunnelProfile[] {
  return getSetting<TunnelProfile[]>('remote.cloudflare.profiles', []);
}

export async function cloudflaredStatus() {
  const exe = locate('cloudflared', CLOUDFLARED_PATHS);
  const version = exe ? (await cmd(exe, ['--version'])).stdout.split('\n')[0]?.trim() || null : null;
  return {
    installed: Boolean(exe),
    version,
    detail: exe ? 'cloudflared sẵn sàng' : 'Chưa cài cloudflared (developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads)',
    profiles: tunnelProfiles().map((p) => ({ ...p, running: running.has(p.id), lastError: running.get(p.id)?.lastError ?? lastErrors.get(p.id) ?? null })),
  };
}

export async function createTunnelProfile(input: { name: unknown; hostname: unknown; localPort: unknown; tunnelToken?: unknown; accessProtected?: unknown }): Promise<TunnelProfile> {
  const name = String(input.name ?? '').trim().slice(0, 60);
  const hostname = String(input.hostname ?? '').trim().toLowerCase();
  const localPort = Number(input.localPort);
  if (!name) throw new Error('Cần tên profile');
  if (!/^(?=.{3,253}$)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/.test(hostname)) throw new Error('Hostname không hợp lệ');
  if (!Number.isInteger(localPort) || localPort < 1 || localPort > 65535) throw new Error('Cổng không hợp lệ');
  const profile: TunnelProfile = { id: newId('tun'), name, hostname, localPort, accessProtected: input.accessProtected === true };
  if (typeof input.tunnelToken === 'string' && input.tunnelToken.trim()) await setSecret(`cloudflare-tunnel:${profile.id}`, input.tunnelToken.trim());
  setSetting('remote.cloudflare.profiles', [...tunnelProfiles(), profile]);
  return profile;
}

export async function deleteTunnelProfile(id: string): Promise<void> {
  await stopTunnel(id);
  setSetting('remote.cloudflare.profiles', tunnelProfiles().filter((p) => p.id !== id));
  await deleteSecret(`cloudflare-tunnel:${id}`).catch(() => undefined);
}

export async function startTunnel(id: string): Promise<void> {
  const profile = tunnelProfiles().find((p) => p.id === id);
  if (!profile) throw new Error('Không tìm thấy profile');
  if (running.has(id)) return;
  const exe = locate('cloudflared', CLOUDFLARED_PATHS);
  if (!exe) throw new Error('Chưa cài cloudflared');
  const token = await getSecret(`cloudflare-tunnel:${id}`);
  if (!token) throw new Error('Chưa lưu token tunnel cho profile này');
  const child = spawn(exe, ['tunnel', '--no-autoupdate', 'run'], {
    shell: false,
    windowsHide: true,
    detached: process.platform !== 'win32',
    env: { ...process.env, TUNNEL_TOKEN: token },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const entry: RunningTunnel = { child, logs: [], lastError: null };
  const push = (chunk: Buffer) => {
    for (const line of chunk.toString('utf8').split('\n').filter(Boolean)) {
      entry.logs.push(line.replaceAll(token, '[REDACTED]'));
      if (/ERR|error/i.test(line)) entry.lastError = line.replaceAll(token, '[REDACTED]').slice(0, 300);
    }
    if (entry.logs.length > 500) entry.logs.splice(0, entry.logs.length - 500);
  };
  child.stdout?.on('data', push);
  child.stderr?.on('data', push);
  child.on('exit', (code) => {
    if (code && code !== 0) lastErrors.set(id, entry.lastError ?? `cloudflared thoát mã ${code}`);
    running.delete(id);
  });
  running.set(id, entry);
}

export async function stopTunnel(id: string): Promise<void> {
  const entry = running.get(id);
  if (!entry?.child.pid) return;
  await killProcessTree(entry.child.pid);
  running.delete(id);
}

export function tunnelLogs(id: string): string[] {
  return running.get(id)?.logs.slice(-200) ?? [];
}

export async function stopAllTunnels(): Promise<void> {
  await Promise.all([...running.keys()].map((id) => stopTunnel(id)));
}
