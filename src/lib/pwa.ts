import { IS_TAURI } from '../api/client';

/**
 * Đăng ký service worker cho PWA (điện thoại/tablet mở từ host). Không dùng trong app desktop.
 * Service worker chỉ cache khung ứng dụng; không bao giờ cache /api.
 */
export function registerServiceWorker(): void {
  if (IS_TAURI || !('serviceWorker' in navigator)) return;
  const secure = window.location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(window.location.hostname);
  if (!secure || import.meta.env.DEV) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
