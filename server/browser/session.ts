import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { chromium, type BrowserContext, type Page } from 'playwright-core';
import { profileDirFor } from '../paths';
import { BROWSER_ACCOUNTS, getBrowserAccount, type BrowserAccountDef } from './accounts';
import type { BrowserAccountId, BrowserAccountStatus } from '../../shared/types';

/**
 * Lớp phiên trình duyệt thật.
 *
 * - Mỗi tài khoản có MỘT profile Chromium bền vững (cookie + bộ nhớ đệm) trong `.doto-data/browser-profiles/<id>`.
 * - Người dùng tự đăng nhập trong cửa sổ hiện ra. App không đọc, không lưu mật khẩu.
 * - Một profile chỉ được mở bởi một tiến trình Chromium tại một thời điểm. Vì vậy khi cửa sổ đăng nhập
 *   đang mở, các job cùng tài khoản phải chờ (xem `isProfileBusy`).
 * - Trình duyệt: ưu tiên Chrome/Edge đã cài trên máy. Có thể ghi đè bằng DOTO_CHROME_PATH.
 */

/** Cửa sổ đăng nhập đang mở, theo tài khoản. */
const openLoginWindows = new Map<BrowserAccountId, BrowserContext>();

/** Trạng thái lần kiểm tra gần nhất, để UI hiển thị ngay mà không cần mở trình duyệt. */
const lastChecks = new Map<BrowserAccountId, { state: BrowserAccountStatus['sessionState']; at: string; message?: string }>();

export class ProfileBusyError extends Error {
  constructor(accountId: string) {
    super(`Cửa sổ đăng nhập của ${accountId} đang mở. Hãy đóng cửa sổ đó trước khi chạy tác vụ tự động.`);
    this.name = 'ProfileBusyError';
  }
}

export function isHeadless(): boolean {
  return process.env.DOTO_BROWSER_HEADLESS === '1';
}

function systemBrowserCandidates(): string[] {
  const list: string[] = [];
  if (process.env.DOTO_CHROME_PATH) list.push(process.env.DOTO_CHROME_PATH);

  if (process.platform === 'win32') {
    const roots = [
      process.env['PROGRAMFILES(X86)'],
      process.env.PROGRAMFILES,
      process.env.LOCALAPPDATA,
    ].filter((v): v is string => Boolean(v));
    for (const root of roots) {
      list.push(path.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
      list.push(path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    }
  } else if (process.platform === 'darwin') {
    list.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
    list.push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
    list.push('/Applications/Chromium.app/Contents/MacOS/Chromium');
  } else {
    list.push('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge');
  }
  return list;
}

/** Trả về đường dẫn trình duyệt có thể dùng, hoặc null nếu không tìm thấy. */
export function resolveBrowserExecutable(): string | null {
  for (const candidate of systemBrowserCandidates()) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // bỏ qua đường dẫn không đọc được
    }
  }
  try {
    const bundled = chromium.executablePath();
    if (bundled && fs.existsSync(bundled)) return bundled;
  } catch {
    // Playwright chưa có Chromium riêng
  }
  return null;
}

function requireExecutable(): string {
  const exe = resolveBrowserExecutable();
  if (!exe) {
    throw new Error(
      'Chưa tìm thấy Chrome hoặc Edge trên máy. Hãy cài Google Chrome / Microsoft Edge, hoặc bấm "Cài Chromium" trong mục Tài khoản & Trình duyệt.'
    );
  }
  return exe;
}

function launchOptions(headless: boolean) {
  return {
    executablePath: requireExecutable(),
    headless,
    viewport: null,
    args: ['--no-first-run', '--no-default-browser-check'],
  };
}

function requireAccount(id: string): BrowserAccountDef {
  const def = getBrowserAccount(id);
  if (!def) throw new Error(`Không tìm thấy tài khoản ${id}`);
  return def;
}

export function isProfileBusy(id: BrowserAccountId): boolean {
  return openLoginWindows.has(id);
}

export function isLoginWindowOpen(id: BrowserAccountId): boolean {
  return openLoginWindows.has(id);
}

/** Mở cửa sổ trình duyệt hiển thị để người dùng đăng nhập. Trả về ngay, không chờ đăng nhập. */
export async function openLoginWindow(id: BrowserAccountId): Promise<void> {
  const def = requireAccount(id);
  if (openLoginWindows.has(id)) return;

  fs.mkdirSync(profileDirFor(id), { recursive: true });
  // Cửa sổ đăng nhập luôn hiện, bất kể DOTO_BROWSER_HEADLESS, vì người dùng cần tự đăng nhập.
  const context = await chromium.launchPersistentContext(profileDirFor(id), launchOptions(false));
  openLoginWindows.set(id, context);
  context.on('close', () => {
    openLoginWindows.delete(id);
  });

  const page: Page = context.pages()[0] ?? (await context.newPage());
  await page.goto(def.loginUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 }).catch(() => {
    // Trang đăng nhập có thể chậm hoặc bị chặn mạng. Người dùng vẫn thấy cửa sổ và tự xử lý.
  });
}

export async function closeLoginWindow(id: BrowserAccountId): Promise<void> {
  const context = openLoginWindows.get(id);
  if (!context) return;
  openLoginWindows.delete(id);
  await context.close().catch(() => undefined);
}

function looksLoggedIn(def: BrowserAccountDef, cookies: Array<{ name: string; value: string }>): boolean {
  return cookies.some((c) => def.sessionCookieNames.includes(c.name) && c.value.length > 0);
}

/**
 * Kiểm tra phiên đăng nhập bằng cookie.
 * Nếu cửa sổ đăng nhập đang mở thì đọc cookie từ cửa sổ đó (không mở thêm tiến trình).
 * Nếu không thì mở tạm một cửa sổ ẩn trên cùng profile rồi đóng lại.
 */
export async function checkSession(id: BrowserAccountId): Promise<BrowserAccountStatus['sessionState']> {
  const def = requireAccount(id);
  const now = new Date().toISOString();

  try {
    let cookies: Array<{ name: string; value: string }>;
    const openContext = openLoginWindows.get(id);
    if (openContext) {
      cookies = await openContext.cookies(def.cookieUrl);
    } else if (!fs.existsSync(profileDirFor(id))) {
      lastChecks.set(id, { state: 'logged_out', at: now, message: 'Chưa mở trình duyệt cho tài khoản này' });
      return 'logged_out';
    } else {
      const context = await chromium.launchPersistentContext(profileDirFor(id), launchOptions(true));
      try {
        cookies = await context.cookies(def.cookieUrl);
      } finally {
        await context.close().catch(() => undefined);
      }
    }

    const state = looksLoggedIn(def, cookies) ? 'logged_in' : 'logged_out';
    lastChecks.set(id, {
      state,
      at: now,
      message: state === 'logged_in' ? 'Đã có cookie phiên đăng nhập' : 'Chưa có cookie phiên đăng nhập',
    });
    return state;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    lastChecks.set(id, { state: 'unknown', at: now, message });
    return 'unknown';
  }
}

export function getAccountStatuses(): BrowserAccountStatus[] {
  return BROWSER_ACCOUNTS.map((def) => {
    const last = lastChecks.get(def.id);
    return {
      id: def.id,
      label: def.label,
      loginUrl: def.loginUrl,
      sessionState: last?.state ?? 'unknown',
      loginWindowOpen: openLoginWindows.has(def.id),
      lastCheckedAt: last?.at,
      lastMessage: last?.message,
    };
  });
}

/**
 * Chạy một hàm với một trang trong profile của tài khoản. Đóng context khi xong.
 * Ném ProfileBusyError nếu cửa sổ đăng nhập của tài khoản đang mở.
 */
export async function withAccountPage<T>(
  id: BrowserAccountId,
  fn: (page: Page, context: BrowserContext) => Promise<T>
): Promise<T> {
  requireAccount(id);
  if (openLoginWindows.has(id)) throw new ProfileBusyError(id);

  fs.mkdirSync(profileDirFor(id), { recursive: true });
  const context = await chromium.launchPersistentContext(profileDirFor(id), launchOptions(isHeadless()));
  try {
    const page = context.pages()[0] ?? (await context.newPage());
    return await fn(page, context);
  } finally {
    await context.close().catch(() => undefined);
  }
}

/** Cài Chromium riêng của Playwright, chỉ dùng khi máy không có Chrome/Edge. */
export function installBundledChromium(): Promise<string> {
  const require = createRequire(import.meta.url);
  const cliPath = require.resolve('playwright-core/cli.js');
  return new Promise((resolve, reject) => {
    execFile(process.execPath, [cliPath, 'install', 'chromium'], { timeout: 15 * 60_000 }, (error, stdout, stderr) => {
      if (error) reject(new Error(stderr || error.message));
      else resolve(stdout.trim() || 'Đã cài Chromium');
    });
  });
}


/**
 * Chuyển lỗi của Playwright/Chromium thành một dòng tiếng Việt dễ đọc cho UI:
 * bỏ mã màu ANSI và phần "Call log" nhiều dòng.
 */
export function friendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const ansiPattern = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');
  const withoutAnsi = raw.replace(ansiPattern, '');
  const firstLine = withoutAnsi.split('\n')[0].trim();
  return firstLine || 'Lỗi không xác định';
}
