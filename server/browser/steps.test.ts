import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { resolveBrowserExecutable } from './session';
import { NeedsHumanError, renderTemplate, runSteps, type Step } from './steps';

/**
 * Kiểm thử bộ thực thi kịch bản trên trang HTML cục bộ.
 * Không kiểm thử selector của sàn thật (sandbox không truy cập được các sàn).
 * Cần Chrome/Edge hoặc DOTO_CHROME_PATH; nếu không có thì bỏ qua các ca cần trình duyệt.
 */

const executable = resolveBrowserExecutable();
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'doto-steps-'));

const FORM_HTML = `<!doctype html>
<html><body>
  <label for="name">Tên sản phẩm</label>
  <input id="name" />
  <input id="price" placeholder="Giá" />
  <input type="file" id="img" />
  <button id="save" onclick="document.getElementById('out').textContent='saved:' + document.getElementById('name').value + '|' + document.getElementById('price').value + '|' + document.getElementById('img').files.length">Lưu và đăng</button>
  <div id="out"></div>
  <div>Thành công</div>
</body></html>`;

const formFile = path.join(tmpRoot, 'form.html');
const checkpointFile = path.join(tmpRoot, 'checkpoint.html');
const imageFile = path.join(tmpRoot, 'product.jpg');
fs.writeFileSync(formFile, FORM_HTML, 'utf8');
fs.writeFileSync(checkpointFile, '<!doctype html><title>Xác minh</title><p>Xác minh bảo mật</p>', 'utf8');
fs.writeFileSync(imageFile, Buffer.from([0xff, 0xd8, 0xff, 0xd9]));

describe('renderTemplate', () => {
  it('thay {{biến}} bằng giá trị', () => {
    assert.equal(renderTemplate('Giá {{price}} đ', { price: 150000 }), 'Giá 150000 đ');
  });

  it('ném lỗi rõ ràng khi thiếu biến, để không gửi nội dung rỗng lên sàn', () => {
    assert.throws(() => renderTemplate('{{caption}}', {}), /Thiếu dữ liệu cho "\{\{caption\}\}"/);
  });
});

describe('runSteps với Chromium thật', { skip: executable ? false : 'Không tìm thấy Chrome/Edge' }, () => {
  let browser: Browser;
  let page: Page;

  before(async () => {
    browser = await chromium.launch({ executablePath: executable ?? undefined, headless: true });
    page = await browser.newPage();
  });

  after(async () => {
    await browser?.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('điền ô theo nhãn và placeholder, tải tệp, bấm nút và chờ chữ xuất hiện', async () => {
    await page.goto(`file://${formFile}`);
    const logs: string[] = [];
    const steps: Step[] = [
      { op: 'fill', label: 'Tên sản phẩm', value: '{{productName}}' },
      { op: 'fill', label: 'Giá | Price', value: '{{price}}' },
      { op: 'upload', file: '{{imagePath}}' },
      { op: 'click', name: 'Đăng | Publish', role: 'button' },
      { op: 'click', name: 'Lưu và đăng' },
      { op: 'expectText', text: 'Thành công | Success' },
    ];

    await runSteps(
      page,
      steps,
      { productName: 'Serum rau má', price: 150000, imagePath: imageFile },
      { log: (m) => logs.push(m), timeoutMs: 5000 }
    );

    const out = await page.textContent('#out');
    assert.equal(out, 'saved:Serum rau má|150000|1');
    assert.equal(logs.length, 6);
  });

  it('bỏ qua bước có when khi biến rỗng', async () => {
    await page.goto(`file://${formFile}`);
    const logs: string[] = [];
    await runSteps(
      page,
      [
        { op: 'fill', label: 'Tên sản phẩm', value: 'X' },
        { op: 'upload', file: '{{imagePath}}', when: 'imagePath' },
      ],
      { imagePath: '' },
      { log: (m) => logs.push(m), timeoutMs: 5000 }
    );
    assert.equal(logs.length, 1, 'bước upload phải bị bỏ qua');
  });

  it('dừng với NeedsHumanError khi điều hướng tới trang checkpoint/xác minh', async () => {
    await assert.rejects(
      runSteps(page, [{ op: 'goto', url: `file://${checkpointFile}` }], {}, { log: () => undefined }),
      (error: unknown) => error instanceof NeedsHumanError
    );
  });
});
