import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AutomationJob, AutomationJobKind, BrowserAccountId, ProductItem } from '../../shared/types';
import { withAccountPage, isLoginWindowOpen, ProfileBusyError, friendlyError } from '../browser/session';
import { getRecipe } from '../browser/recipes';
import { NeedsHumanError, runSteps, type StepVars } from '../browser/steps';
import { ROOT_DIR, RUNTIME_DIR } from '../paths';
import { ensureStoreInitialized, mutateState, type AppPersistentState } from '../store';
import {
  computeAvailableQuantity,
  markJobFailed,
  markJobSucceeded,
  type SyncState,
} from '../sync/inventory';

/**
 * Hàng đợi tác vụ trình duyệt.
 *
 * - Chạy TUẦN TỰ: một job tại một thời điểm, để không có hai Chromium cùng mở một profile.
 * - Job có trạng thái: queued → running → succeeded | failed | needs_human.
 * - Lỗi thường được thử lại sau RETRY_DELAY_MS, tối đa maxAttempts lần.
 * - Gặp xác minh (2FA/CAPTCHA) hoặc chưa đăng nhập thì chuyển `needs_human` và DỪNG. Không tự thử lại.
 * - Job của một tài khoản đang có cửa sổ đăng nhập mở sẽ chờ tới khi cửa sổ đó được đóng.
 */

const RETRY_DELAY_MS = 30_000;
const MEDIA_DIR = path.join(RUNTIME_DIR, 'media');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

let draining = false;

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
}

export interface NewJobInput {
  kind: AutomationJobKind;
  account: BrowserAccountId;
  refId: string;
  label: string;
  payload: Record<string, unknown>;
  maxAttempts?: number;
}

/** Thêm job vào hàng đợi rồi đánh thức worker. Trả về job vừa tạo. */
export function enqueueAutomationJob(input: NewJobInput): AutomationJob {
  const now = new Date().toISOString();
  const job = mutateState((state) => {
    const created: AutomationJob = {
      id: newId('job'),
      kind: input.kind,
      account: input.account,
      refId: input.refId,
      label: input.label,
      payload: input.payload,
      status: 'queued',
      attempts: 0,
      maxAttempts: input.maxAttempts ?? 3,
      logs: [`[${now}] Xếp hàng: ${input.label}`],
      createdAt: now,
      updatedAt: now,
    };
    state.jobs.unshift(created);
    return created;
  });
  kickQueue();
  return job;
}

/** Đưa job đang needs_human/failed về queued để chạy lại (người dùng bấm "Thử lại"). */
export function retryAutomationJob(jobId: string): AutomationJob | undefined {
  const now = new Date().toISOString();
  const job = mutateState((state) => {
    const target = state.jobs.find((j) => j.id === jobId);
    if (!target || target.status === 'running') return undefined;
    target.status = 'queued';
    target.attempts = 0;
    target.error = undefined;
    target.notBefore = undefined;
    target.updatedAt = now;
    target.logs.push(`[${now}] Người dùng yêu cầu thử lại`);
    return { ...target };
  });
  kickQueue();
  return job;
}

/** Gọi định kỳ và sau mỗi thay đổi để worker chạy các job đã đến hạn hoặc đã được gỡ chặn. */
export function kickQueue(): void {
  if (draining) return;
  void drainQueue();
}

async function drainQueue(): Promise<void> {
  draining = true;
  try {
    for (;;) {
      const next = pickRunnableJob();
      if (!next) break;
      await runJob(next.id);
    }
  } finally {
    draining = false;
  }
}

function pickRunnableJob(): AutomationJob | undefined {
  const state = ensureStoreInitialized();
  const nowMs = Date.now();
  return state.jobs
    .filter(
      (j) =>
        j.status === 'queued' &&
        (!j.notBefore || Date.parse(j.notBefore) <= nowMs) &&
        !isLoginWindowOpen(j.account)
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
}

function appendLog(state: AppPersistentState, jobId: string, message: string): void {
  const job = state.jobs.find((j) => j.id === jobId);
  if (job) {
    job.logs.push(`[${new Date().toISOString()}] ${message}`);
    job.logs.splice(0, Math.max(0, job.logs.length - 200));
    job.updatedAt = new Date().toISOString();
  }
}

function logLine(jobId: string, message: string): void {
  mutateState((state) => appendLog(state, jobId, message));
}

const errorMessage = friendlyError;

async function runJob(jobId: string): Promise<void> {
  const started = mutateState((state) => {
    const job = state.jobs.find((j) => j.id === jobId);
    if (!job || job.status !== 'queued') return undefined;
    job.status = 'running';
    job.attempts += 1;
    job.error = undefined;
    appendLog(state, jobId, `Bắt đầu lần thử ${job.attempts}/${job.maxAttempts}`);
    return { ...job, payload: { ...job.payload } };
  });
  if (!started) return;

  try {
    const outcome = await executeJob(started, (message) => logLine(jobId, message));
    mutateState((state) => {
      const job = state.jobs.find((j) => j.id === jobId);
      if (!job) return;
      job.status = 'succeeded';
      appendLog(state, jobId, outcome.summary);
      markJobSucceeded(state as SyncState, job, outcome, new Date().toISOString());
    });
  } catch (error) {
    const message = errorMessage(error);
    mutateState((state) => {
      const job = state.jobs.find((j) => j.id === jobId);
      if (!job) return;

      if (error instanceof ProfileBusyError) {
        // Không tính là một lần thử thất bại: chờ cửa sổ đăng nhập đóng lại.
        job.status = 'queued';
        job.attempts = Math.max(0, job.attempts - 1);
        appendLog(state, jobId, message);
        return;
      }

      if (error instanceof NeedsHumanError) {
        job.status = 'needs_human';
        job.error = message;
        appendLog(state, jobId, `Cần người dùng xử lý: ${message}`);
        return;
      }

      job.error = message;
      if (job.attempts < job.maxAttempts) {
        job.status = 'queued';
        job.notBefore = new Date(Date.now() + RETRY_DELAY_MS).toISOString();
        appendLog(state, jobId, `Thất bại, sẽ thử lại sau ${RETRY_DELAY_MS / 1000}s: ${message}`);
      } else {
        job.status = 'failed';
        appendLog(state, jobId, `Thất bại hẳn sau ${job.attempts} lần thử: ${message}`);
        markJobFailed(state as SyncState, job, message);
      }
    });
  }
}

export interface JobOutcome {
  summary: string;
  quantity?: number;
  externalListingId?: string;
}

/** Chuyển data URI hoặc đường dẫn công khai thành file cục bộ để tải lên sàn. */
export function materializeMedia(source: string | undefined, nameHint: string): string | undefined {
  if (!source) return undefined;

  if (source.startsWith('data:')) {
    const match = /^data:([\w/+.-]+);base64,(.*)$/s.exec(source);
    if (!match) return undefined;
    const ext = match[1].split('/')[1]?.replace('jpeg', 'jpg') ?? 'bin';
    const hash = crypto.createHash('sha1').update(match[2]).digest('hex').slice(0, 12);
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
    const safeName = nameHint.replace(/[^\w-]+/g, '_').slice(0, 40) || 'media';
    const file = path.join(MEDIA_DIR, `${safeName}-${hash}.${ext}`);
    if (!fs.existsSync(file)) fs.writeFileSync(file, Buffer.from(match[2], 'base64'));
    return file;
  }

  if (source.startsWith('/products/')) {
    const file = path.join(PUBLIC_DIR, source);
    return fs.existsSync(file) ? file : undefined;
  }

  if (path.isAbsolute(source) && fs.existsSync(source)) return source;
  return undefined;
}

function productVars(product: ProductItem, quantity: number): StepVars {
  return {
    productName: product.name,
    sku: product.sku,
    price: product.currentPriceVnd,
    quantity,
    description: product.USP,
    category: product.category,
    imagePath: materializeMedia(product.imageUrl, product.sku) ?? '',
  };
}

async function executeJob(job: AutomationJob, log: (message: string) => void): Promise<JobOutcome> {
  const state = ensureStoreInitialized();

  if (job.kind === 'publish_post' || job.kind === 'run_ads') {
    const recipe = getRecipe(job.account, job.kind);
    if (!recipe) {
      throw new Error(`Chưa có công thức ${job.kind} cho ${job.account}. Xem server/browser/recipes.ts.`);
    }
    const vars: StepVars = { ...(job.payload as StepVars) };
    const mediaSource = typeof job.payload.mediaUrl === 'string' ? job.payload.mediaUrl : undefined;
    if (job.kind === 'publish_post') {
      vars.mediaPath = materializeMedia(mediaSource, job.refId) ?? '';
      if (mediaSource && !vars.mediaPath) {
        log('Không tìm thấy tệp media cục bộ, bài sẽ đăng không kèm ảnh/video');
      }
    }
    await withAccountPage(job.account, (page) => runSteps(page, recipe, vars, { log }));
    return { summary: job.kind === 'publish_post' ? 'Đã đăng bài' : 'Đã điền chiến dịch ads' };
  }

  const listingId = typeof job.payload.listingId === 'string' ? job.payload.listingId : undefined;
  const listing = state.listings.find((l) => l.id === listingId);
  const product = state.products.find((p) => p.id === job.payload.productId);
  if (!listing || !product) {
    throw new Error('Không tìm thấy sản phẩm hoặc listing gắn với job này');
  }

  // Số lượng luôn lấy từ state tại thời điểm chạy, không lấy từ payload cũ.
  const quantity = computeAvailableQuantity(product.stockOnHand, listing.allocationPercent);

  if (job.kind === 'sync_stock' && listing.lastPushedQuantity === quantity) {
    return { summary: `Số lượng trên sàn đã là ${quantity}, bỏ qua`, quantity };
  }

  const recipe = getRecipe(job.account, job.kind);
  if (!recipe) {
    throw new Error(`Chưa có công thức ${job.kind} cho ${job.account}. Xem server/browser/recipes.ts.`);
  }

  await withAccountPage(job.account, (page) =>
    runSteps(page, recipe, productVars(product, quantity), { log })
  );

  return {
    summary: `Đã ${job.kind === 'sync_stock' ? 'đồng bộ tồn kho' : job.kind === 'add_product' ? 'thêm sản phẩm' : 'cập nhật sản phẩm'} = ${quantity}`,
    quantity,
  };
}
