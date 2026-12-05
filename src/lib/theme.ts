import { useSyncExternalStore } from 'react';
import { readStored, writeStored } from './storage';

/**
 * Giao diện sáng/tối/theo hệ thống. `system` bỏ thuộc tính data-theme để CSS
 * `prefers-color-scheme` quyết định; light/dark ghi đè bằng `:root[data-theme]`.
 */
export type ThemePref = 'light' | 'dark' | 'system';

const KEY = 'doto.theme';
const listeners = new Set<() => void>();
let current: ThemePref = 'system';

function apply(pref: ThemePref): void {
  const root = document.documentElement;
  if (pref === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', pref);
  const dark = pref === 'dark' || (pref === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#14181e' : '#f6f3ee');
}

export function initTheme(): void {
  const stored = readStored<string>(KEY, 'system');
  current = stored === 'light' || stored === 'dark' ? stored : 'system';
  apply(current);
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => apply(current));
}

export function setThemePref(pref: ThemePref): void {
  current = pref;
  writeStored(KEY, pref);
  apply(pref);
  listeners.forEach((fn) => fn());
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current,
    () => current
  );
}
