import http from 'node:http';
import os from 'node:os';
import type express from 'express';
import { getSetting } from './core/settings';

/**
 * Quản lý cổng lắng nghe của worker.
 * - Mặc định chỉ bind 127.0.0.1: chỉ máy host truy cập. Tailscale Serve và Cloudflare Tunnel
 *   chạy trên máy host nên vẫn chuyển tiếp được vào 127.0.0.1 (có TLS, có xác thực).
 * - Bật LAN (Owner) → bind 0.0.0.0 để thiết bị cùng mạng truy cập qua HTTP (không TLS, cảnh báo trên UI).
 * - `DOTO_BIND_HOST` ghi đè cho trường hợp đặc biệt.
 */

interface Listener {
  name: string;
  app: express.Express;
  port: number;
  server: http.Server | null;
  host: string;
}

const listeners = new Map<string, Listener>();

export function bindHost(): string {
  if (process.env.DOTO_BIND_HOST) return process.env.DOTO_BIND_HOST;
  return getSetting<boolean>('remote.lanEnabled', false) ? '0.0.0.0' : '127.0.0.1';
}

function listen(l: Listener): Promise<void> {
  return new Promise((resolve, reject) => {
    const server = http.createServer(l.app);
    server.once('error', reject);
    server.listen(l.port, l.host, () => {
      server.off('error', reject);
      l.server = server;
      console.log(`[DoToApp] ${l.name} lắng nghe http://${l.host}:${l.port}`);
      resolve();
    });
  });
}

export async function startListener(name: string, app: express.Express, port: number): Promise<void> {
  const l: Listener = { name, app, port, server: null, host: bindHost() };
  listeners.set(name, l);
  await listen(l);
}

/** Bind lại mọi listener theo cấu hình LAN hiện tại. Kết nối đang mở (SSE) sẽ tự kết nối lại. */
export async function rebindAll(): Promise<void> {
  const host = bindHost();
  for (const l of listeners.values()) {
    if (l.host === host && l.server) continue;
    await new Promise<void>((resolve) => {
      if (!l.server) return resolve();
      l.server.closeAllConnections();
      l.server.close(() => resolve());
    });
    l.host = host;
    await listen(l);
  }
}

export function listenerInfo(): { name: string; host: string; port: number }[] {
  return [...listeners.values()].map((l) => ({ name: l.name, host: l.host, port: l.port }));
}

export function lanUrls(port: number): string[] {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i): i is os.NetworkInterfaceInfo => Boolean(i) && i!.family === 'IPv4' && !i!.internal)
    .map((i) => `http://${i.address}:${port}`);
}
