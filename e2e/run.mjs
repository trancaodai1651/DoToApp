#!/usr/bin/env node
/**
 * E2E Playwright cho Dashboard v2: chạy server thật (dữ liệu tạm), tạo Owner từ loopback,
 * đi qua các màn hình mới, xem kế hoạch AI Manager, giao task system_admin và chờ COMPLETED
 * qua cập nhật realtime, đổi theme/ngôn ngữ, kiểm tra không tràn ngang trên iPhone/iPad/Android/desktop.
 * Dùng: npm run build && node e2e/run.mjs [--shots=<thư mục ảnh>]
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = process.cwd();
const shotsArg = process.argv.find((a) => a.startsWith('--shots='));
const SHOTS = shotsArg ? shotsArg.slice(8) : fs.mkdtempSync(path.join(os.tmpdir(), 'doto-e2e-shots-'));
fs.mkdirSync(SHOTS, { recursive: true });
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'doto-e2e-data-'));

const freePort = () =>
  new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, [path.join('node_modules', 'tsx', 'dist', 'cli.mjs'), 'server/index.ts'], {
  cwd: ROOT,
  env: { ...process.env, DOTO_DATA_DIR: dataDir, DOTO_API_PORT: String(port), DOTO_DISABLE_USAGE_POLLING: '1', NODE_NO_WARNINGS: '1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', (d) => (serverLog += d));
server.stderr.on('data', (d) => (serverLog += d));

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function waitForServer() {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) return;
    } catch {
      // chưa sẵn sàng
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server không khởi động:\n${serverLog}`);
}

let browser;
try {
  await waitForServer();
  // Dùng trình duyệt của playwright-core nếu có; nếu không, dùng CHROME_PATH hoặc Chromium cài sẵn.
  const fallback = [process.env.CHROME_PATH, ...(fs.existsSync('/opt/pw-browsers') ? fs.readdirSync('/opt/pw-browsers').filter((d) => d.startsWith('chromium-')).map((d) => `/opt/pw-browsers/${d}/chrome-linux64/chrome`) : [])].find((p) => p && fs.existsSync(p));
  try {
    browser = await chromium.launch();
  } catch (error) {
    if (!fallback) throw error;
    browser = await chromium.launch({ executablePath: fallback });
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/401|Failed to load resource/.test(m.text()) && errors.push(m.text()));

  // 1. Tạo Owner (loopback)
  await page.goto(base);
  await page.getByRole('heading', { name: /Tạo tài khoản Owner/ }).waitFor({ timeout: 20_000 });
  await page.screenshot({ path: path.join(SHOTS, '00-setup.png') });
  const inputs = page.locator('input');
  await inputs.nth(0).fill('owner');
  await inputs.nth(1).fill('very-strong-pass');
  await inputs.nth(2).fill('very-strong-pass');
  await page.getByRole('button', { name: /Tạo tài khoản/ }).click();
  await page.getByTestId('live-state').waitFor({ timeout: 20_000 });
  check('Tạo Owner và vào Dashboard', true);
  await page.waitForFunction(() => document.querySelector('[data-testid="live-state"]')?.textContent?.includes('trực tiếp'), null, { timeout: 15_000 });
  check('Kết nối realtime (SSE) đạt trạng thái live', true);

  // 2. Đi qua các màn hình
  const tabs = ['overview', 'ai_manager', 'agent_center', 'task_manager', 'approvals', 'ai_usage', 'printing_studio', 'file_manager', 'developer_studio', 'skills_library', 'github_manager', 'remote_access', 'system_monitor', 'backup', 'memory', 'settings', 'marketing_overview', 'inventory_sync'];
  for (const [i, tab] of tabs.entries()) {
    await page.goto(`${base}/#/${tab}`);
    await page.locator('.page-h1, h1').first().waitFor({ timeout: 15_000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(SHOTS, `${String(i + 1).padStart(2, '0')}-${tab}.png`), fullPage: false });
  }
  check('Mọi màn hình hiển thị tiêu đề', true, `${tabs.length} màn hình`);

  // 2b. 3D Printing Studio: chọn Snapmaker U1 → danh sách đầu phun theo máy (có 0.2 mm), thông số từ profile U1
  await page.goto(`${base}/#/printing_studio`);
  const targetSelect = page.locator('label.field-group', { hasText: 'Máy đích' }).locator('select');
  await targetSelect.waitFor({ timeout: 15_000 });
  await page.waitForFunction(() => {
    const sel = [...document.querySelectorAll('label.field-group')].find((l) => l.textContent?.includes('Máy đích'))?.querySelector('select');
    return !!sel && !sel.disabled && sel.options.length >= 3;
  }, null, { timeout: 15_000 });
  await targetSelect.selectOption('snapmaker_u1');
  const nozzleOptions = await page
    .locator('label.field-group', { hasText: 'Đầu phun' })
    .locator('select option')
    .evaluateAll((opts) => opts.map((o) => o.getAttribute('value')));
  await page.getByRole('heading', { name: 'Snapmaker U1' }).first().waitFor({ timeout: 15_000 }).catch(() => {});
  await page.screenshot({ path: path.join(SHOTS, '29-printing-snapmaker-u1.png') });
  check('3D Printing: chọn Snapmaker U1, đầu phun 0.2/0.4/0.6/0.8', JSON.stringify(nozzleOptions) === JSON.stringify(['0.2', '0.4', '0.6', '0.8']), JSON.stringify(nozzleOptions));

  // 3. AI Manager: xem kế hoạch
  await page.goto(`${base}/#/ai_manager`);
  await page.locator('textarea').first().fill('Tính giá bán tối ưu cho cà phê rồi báo cáo hệ thống CPU RAM');
  await page.getByRole('button', { name: /Xem kế hoạch/ }).click();
  await page.getByText(/pricing|system_admin|Định giá|Quản trị hệ thống/).first().waitFor({ timeout: 15_000 });
  await page.screenshot({ path: path.join(SHOTS, '30-manager-plan.png') });
  check('AI Manager trả kế hoạch', true);

  // 4. Giao task qua API phiên hiện tại và chờ COMPLETED trên Task Manager qua realtime
  const csrf = await page.evaluate(async () => (await (await fetch('/api/auth/status')).json()).csrfToken);
  const created = await page.evaluate(
    async (token) =>
      (await fetch('/api/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token }, body: JSON.stringify({ agentId: 'system_admin', title: 'E2E báo cáo hệ thống', objective: 'Báo cáo CPU/RAM' }) })).json(),
    csrf
  );
  await page.goto(`${base}/#/task_manager`);
  await page.getByText('E2E báo cáo hệ thống').first().waitFor({ timeout: 15_000 });
  await page.waitForFunction((id) => fetch(`/api/tasks/${id}`).then((r) => r.json()).then((d) => d.task.status === 'COMPLETED'), created.task.id, { timeout: 30_000, polling: 500 });
  await page.getByText('E2E báo cáo hệ thống').first().click();
  await page.locator('.drawer-panel').waitFor({ timeout: 10_000 });
  await page.screenshot({ path: path.join(SHOTS, '31-task-drawer.png') });
  check('Task system_admin hoàn thành và mở được chi tiết', true);
  await page.keyboard.press('Escape');

  // 5. Theme & ngôn ngữ
  await page.goto(`${base}/#/settings`);
  await page.getByTestId('theme-select').selectOption('dark');
  check('Theme tối áp dụng', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark');
  await page.getByTestId('lang-select').selectOption('en');
  await page.getByRole('heading', { name: 'Settings' }).waitFor({ timeout: 5000 });
  await page.goto(`${base}/#/overview`);
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(SHOTS, '32-overview-dark-en.png') });
  check('Chuyển tiếng Anh', true);
  await page.goto(`${base}/#/settings`);
  await page.getByTestId('lang-select').selectOption('vi');
  await page.getByTestId('theme-select').selectOption('system');

  // 6. Viewport di động / tablet
  const viewports = [
    ['iphone', { width: 375, height: 812 }],
    ['android', { width: 412, height: 915 }],
    ['ipad', { width: 820, height: 1180 }],
  ];
  for (const [name, vp] of viewports) {
    await page.setViewportSize(vp);
    for (const tab of ['overview', 'agent_center', 'task_manager', 'ai_usage', 'remote_access', 'printing_studio', 'settings']) {
      await page.goto(`${base}/#/${tab}`);
      await page.locator('.page-h1, h1').first().waitFor({ timeout: 15_000 });
      await page.waitForTimeout(400);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      check(`${name} ${tab} không tràn ngang`, overflow <= 1, `scrollWidth - innerWidth = ${overflow}`);
      await page.screenshot({ path: path.join(SHOTS, `40-${name}-${tab}.png`) });
    }
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${base}/#/overview`);
  await page.getByRole('button', { name: 'menu' }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, '50-iphone-menu.png') });
  check('Menu di động mở được', await page.locator('.sidebar-rail.mobile-open').isVisible());

  check('Không có lỗi JavaScript trên trang', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (error) {
  check('E2E chạy hết', false, error instanceof Error ? error.message.split('\n')[0] : String(error));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  fs.rmSync(dataDir, { recursive: true, force: true });
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} đạt. Ảnh chụp: ${SHOTS}`);
process.exit(failed.length ? 1 : 0);
