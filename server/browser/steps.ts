import type { Page } from 'playwright-core';

/**
 * Bộ thực thi kịch bản trình duyệt theo từng bước khai báo (DSL nhỏ).
 *
 * Lý do dùng DSL: giao diện sàn thay đổi thường xuyên. Khi đó chỉ cần sửa danh sách bước trong
 * `recipes.ts`, không phải sửa logic điều khiển.
 *
 * Quy ước:
 * - `name`/`label` cho phép nhiều phương án, ngăn cách bằng " | " (ví dụ "Đăng | Publish").
 * - Giá trị có dạng {{ten_bien}} được thay từ biến của job. Thiếu biến thì ném lỗi rõ ràng.
 * - Bước có `when` chỉ chạy khi biến tên `when` có giá trị khác rỗng.
 * - Sau mỗi điều hướng hoặc click, nếu URL là trang checkpoint/xác minh thì ném NeedsHumanError.
 *   App KHÔNG cố vượt CAPTCHA, 2FA hay xác minh bảo mật.
 */

export class NeedsHumanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NeedsHumanError';
  }
}

/** URL cho thấy sàn đang yêu cầu người dùng xác minh. */
export const CHECKPOINT_URL_PATTERN = /checkpoint|challenge|two[_-]?step|captcha|verif(y|ication)|xac[-_]?minh|2fa/i;

/** URL cho thấy phiên đã hết hạn và cần đăng nhập lại. */
export const LOGIN_URL_PATTERN = /\/(login|signin|sign-in|accounts\/login|account\/signin|ServiceLogin)\b/i;

export type ClickRole = 'button' | 'link' | 'tab' | 'menuitem' | 'option' | 'radio' | 'checkbox';

export type Step = { when?: string } & (
  | { op: 'goto'; url: string }
  | { op: 'fill'; label: string; value: string }
  | { op: 'click'; name: string; role?: ClickRole }
  | { op: 'select'; label: string; option: string }
  | { op: 'upload'; file: string; selector?: string }
  | { op: 'expectText'; text: string; timeoutMs?: number }
  | { op: 'press'; key: string }
  | { op: 'wait'; ms: number }
);

export type StepVars = Record<string, string | number | boolean | undefined>;

export interface RunOptions {
  log: (message: string) => void;
  /** Thời gian chờ mặc định cho mỗi locator, tính bằng ms. */
  timeoutMs?: number;
}

/** Thay {{biến}} bằng giá trị. Ném lỗi nếu thiếu biến để không gửi nội dung rỗng lên sàn. */
export function renderTemplate(template: string, vars: StepVars): string {
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_match, key: string) => {
    const value = vars[key];
    if (value === undefined || value === null || value === '') {
      throw new Error(`Thiếu dữ liệu cho "{{${key}}}" trong tác vụ tự động`);
    }
    return String(value);
  });
}

function alternatives(spec: string): string[] {
  return spec
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
}

function describeStep(step: Step, vars: StepVars): string {
  switch (step.op) {
    case 'goto':
      return `Mở ${renderTemplate(step.url, vars)}`;
    case 'fill':
      return `Điền "${alternatives(step.label)[0]}"`;
    case 'click':
      return `Bấm "${alternatives(step.name)[0]}"`;
    case 'select':
      return `Chọn "${renderTemplate(step.option, vars)}" trong "${alternatives(step.label)[0]}"`;
    case 'upload':
      return 'Tải tệp lên';
    case 'expectText':
      return `Chờ thấy "${renderTemplate(step.text, vars)}"`;
    case 'press':
      return `Nhấn phím ${step.key}`;
    case 'wait':
      return `Chờ ${step.ms} ms`;
  }
}

/** Ném NeedsHumanError nếu trang hiện tại là checkpoint hoặc trang đăng nhập. */
export function guardPage(page: Page, expectLoggedIn = true): void {
  const url = page.url();
  let pathAndQuery = url;
  try {
    const parsed = new URL(url);
    pathAndQuery = `${parsed.pathname}${parsed.search}`;
  } catch {
    // URL không hợp lệ (ví dụ about:blank), giữ nguyên chuỗi
  }
  if (CHECKPOINT_URL_PATTERN.test(pathAndQuery)) {
    throw new NeedsHumanError(
      'Sàn yêu cầu xác minh bảo mật (2FA/CAPTCHA/checkpoint). Hãy mở cửa sổ tài khoản, hoàn tất xác minh rồi chạy lại tác vụ.'
    );
  }
  if (expectLoggedIn && url.startsWith('http') && LOGIN_URL_PATTERN.test(pathAndQuery)) {
    throw new NeedsHumanError(
      'Phiên đăng nhập đã hết hạn hoặc chưa đăng nhập. Hãy mở tài khoản, đăng nhập lại rồi chạy lại tác vụ.'
    );
  }
}

/** Locator theo role, có thể chứa nhiều tên thay thế. */
function roleLocator(page: Page, role: ClickRole, name: string) {
  const names = alternatives(name);
  let locator = page.getByRole(role, { name: names[0] });
  for (const alt of names.slice(1)) {
    locator = locator.or(page.getByRole(role, { name: alt }));
  }
  return locator.first();
}

/** Locator theo nhãn ô nhập; rơi về placeholder nếu không có nhãn. */
function labelLocator(page: Page, label: string) {
  const names = alternatives(label);
  let locator = page.getByLabel(names[0]).or(page.getByPlaceholder(names[0]));
  for (const alt of names.slice(1)) {
    locator = locator.or(page.getByLabel(alt)).or(page.getByPlaceholder(alt));
  }
  return locator.first();
}

export async function runSteps(
  page: Page,
  steps: Step[],
  vars: StepVars,
  options: RunOptions
): Promise<void> {
  const timeout = options.timeoutMs ?? 20_000;

  for (const step of steps) {
    if (step.when && (vars[step.when] === undefined || vars[step.when] === '' || vars[step.when] === false)) {
      continue;
    }
    options.log(describeStep(step, vars));

    switch (step.op) {
      case 'goto': {
        await page.goto(renderTemplate(step.url, vars), { waitUntil: 'domcontentloaded', timeout: 60_000 });
        guardPage(page);
        break;
      }
      case 'fill': {
        const value = renderTemplate(step.value, vars);
        await labelLocator(page, step.label).fill(value, { timeout });
        break;
      }
      case 'click': {
        await roleLocator(page, step.role ?? 'button', step.name).click({ timeout });
        await page.waitForLoadState('domcontentloaded', { timeout: 15_000 }).catch(() => undefined);
        guardPage(page);
        break;
      }
      case 'select': {
        await labelLocator(page, step.label).selectOption(renderTemplate(step.option, vars), { timeout });
        break;
      }
      case 'upload': {
        const filePath = renderTemplate(step.file, vars);
        const input = step.selector ? page.locator(step.selector).first() : page.locator('input[type="file"]').first();
        await input.setInputFiles(filePath, { timeout });
        break;
      }
      case 'expectText': {
        const texts = alternatives(renderTemplate(step.text, vars));
        let locator = page.getByText(texts[0], { exact: false });
        for (const alt of texts.slice(1)) {
          locator = locator.or(page.getByText(alt, { exact: false }));
        }
        await locator.first().waitFor({ state: 'visible', timeout: step.timeoutMs ?? timeout });
        break;
      }
      case 'press': {
        await page.keyboard.press(step.key);
        break;
      }
      case 'wait': {
        await page.waitForTimeout(step.ms);
        break;
      }
    }
  }
}
