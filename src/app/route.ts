import { useSyncExternalStore } from 'react';
import { isNavTab, type NavTabId } from './nav';

/**
 * Định tuyến bằng hash để chạy được ở mọi nơi (Tauri, web tĩnh, PWA):
 * `#/task_manager`, `#/pair?code=XXXX` (mở từ mã QR ghép thiết bị).
 */
export interface HashRoute {
  path: string;
  params: URLSearchParams;
}

function parse(hash: string): HashRoute {
  const raw = hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  return { path: path || '', params: new URLSearchParams(query) };
}

let cachedHash = '';
let cachedRoute: HashRoute = parse('');

function snapshot(): HashRoute {
  const hash = window.location.hash;
  if (hash !== cachedHash) {
    cachedHash = hash;
    cachedRoute = parse(hash);
  }
  return cachedRoute;
}

function subscribe(fn: () => void): () => void {
  window.addEventListener('hashchange', fn);
  return () => window.removeEventListener('hashchange', fn);
}

export function useHashRoute(): HashRoute {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export function tabFromRoute(route: HashRoute): NavTabId {
  return isNavTab(route.path) ? route.path : 'overview';
}

export function navigate(tab: NavTabId | 'pair', params?: Record<string, string>): void {
  const q = params ? `?${new URLSearchParams(params).toString()}` : '';
  window.location.hash = `#/${tab}${q}`;
}
