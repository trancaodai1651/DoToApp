import { useState } from 'react';
import { CheckCircle2, LogIn, LogOut, RefreshCw, ShieldAlert, Wrench } from 'lucide-react';
import type { AutomationJob, BrowserAccountId, BrowserAccountStatus } from '../../shared/types';
import {
  checkAccountSessionApi,
  closeAccountLoginWindowApi,
  installBundledChromiumApi,
  openAccountLoginWindowApi,
  retryAutomationJobApi,
  type BrowserAccountsSnapshot,
} from '../api/client';

interface BrowserAccountsPanelProps {
  live: boolean;
  snapshot: BrowserAccountsSnapshot | null;
  jobs: AutomationJob[];
  onChanged: () => Promise<void>;
}

const SESSION_BADGE: Record<BrowserAccountStatus['sessionState'], { label: string; className: string }> = {
  logged_in: { label: 'Đã đăng nhập', className: 'badge badge-profit' },
  logged_out: { label: 'Chưa đăng nhập', className: 'badge badge-neutral' },
  unknown: { label: 'Chưa kiểm tra', className: 'badge badge-amber' },
};

const JOB_BADGE: Record<AutomationJob['status'], { label: string; className: string }> = {
  queued: { label: 'Đang chờ', className: 'badge badge-neutral' },
  running: { label: 'Đang chạy', className: 'badge badge-info' },
  needs_human: { label: 'Cần xử lý', className: 'badge badge-amber' },
  succeeded: { label: 'Hoàn tất', className: 'badge badge-profit' },
  failed: { label: 'Thất bại', className: 'badge badge-terracotta' },
};

const KIND_LABEL: Record<AutomationJob['kind'], string> = {
  publish_post: 'Đăng bài',
  run_ads: 'Chạy ads (nháp)',
  add_product: 'Thêm sản phẩm',
  update_product: 'Cập nhật sản phẩm',
  sync_stock: 'Đồng bộ tồn kho',
};

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
}

export function BrowserAccountsPanel({ live, snapshot, jobs, onChanged }: BrowserAccountsPanelProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const run = async (key: string, action: () => Promise<unknown>, successText?: string) => {
    setBusy(key);
    setNotice(null);
    try {
      await action();
      if (successText) setNotice({ tone: 'ok', text: successText });
      await onChanged();
    } catch (error) {
      setNotice({ tone: 'error', text: error instanceof Error ? error.message : 'Có lỗi xảy ra' });
    } finally {
      setBusy(null);
    }
  };

  const accounts = snapshot?.accounts ?? [];
  const activeJobs = jobs.filter((j) => j.status === 'queued' || j.status === 'running' || j.status === 'needs_human');

  return (
    <div className="page-stack">
      <header className="page-header-row">
        <div>
          <h1 className="page-h1">Tài khoản & Trình duyệt</h1>
          <p className="page-lead">
            Đăng nhập trực tiếp trong cửa sổ Chrome/Edge thật. App không đọc và không lưu mật khẩu; chỉ giữ
            phiên đăng nhập (cookie) trong thư mục profile trên máy bạn. Gặp 2FA hoặc CAPTCHA, bạn tự xử lý trong
            cửa sổ đó, rồi bấm "Thử lại" ở hàng đợi.
          </p>
        </div>
      </header>

      {!live && (
        <div className="toast-banner" role="status">
          Chưa kết nối worker. Bản web tĩnh không thể mở trình duyệt. Hãy chạy <span className="mono">npm run dev:all</span>{' '}
          hoặc mở ứng dụng Desktop.
        </div>
      )}

      {snapshot && !snapshot.browserFound && (
        <div className="toast-banner" role="alert">
          <span>
            Không tìm thấy Chrome hoặc Edge trên máy. Cài Google Chrome / Microsoft Edge, hoặc tải Chromium riêng.
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!live || busy !== null}
            onClick={() =>
              run('install', () => installBundledChromiumApi(), 'Đã cài Chromium riêng cho Playwright')
            }
          >
            <Wrench size={13} /> Cài Chromium
          </button>
        </div>
      )}

      {notice && (
        <div className="toast-banner" role={notice.tone === 'error' ? 'alert' : 'status'}>
          {notice.text}
        </div>
      )}

      <section className="account-grid" aria-label="Danh sách tài khoản">
        {accounts.map((account) => {
          const session = SESSION_BADGE[account.sessionState];
          const windowOpen = account.loginWindowOpen;
          return (
            <article key={account.id} className="surface-panel account-card">
              <div className="account-card-head">
                <h2 className="surface-title">{account.label}</h2>
                <span className={session.className}>{session.label}</span>
              </div>
              {windowOpen && <span className="badge badge-info">Cửa sổ đăng nhập đang mở</span>}
              {account.lastMessage && <p className="field-hint">{account.lastMessage}</p>}
              {account.lastCheckedAt && (
                <p className="field-hint">Kiểm tra lần cuối: {formatTime(account.lastCheckedAt)}</p>
              )}
              <div className="chip-row">
                {!windowOpen && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={!live || busy !== null}
                    onClick={() =>
                      run(`open-${account.id}`, () => openAccountLoginWindowApi(account.id as BrowserAccountId))
                    }
                  >
                    <LogIn size={13} /> Mở đăng nhập
                  </button>
                )}
                {windowOpen && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={!live || busy !== null}
                    onClick={() =>
                      run(`close-${account.id}`, () => closeAccountLoginWindowApi(account.id as BrowserAccountId))
                    }
                  >
                    <LogOut size={13} /> Đóng cửa sổ
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={!live || busy !== null}
                  onClick={() =>
                    run(`check-${account.id}`, () => checkAccountSessionApi(account.id as BrowserAccountId))
                  }
                >
                  <RefreshCw size={13} /> Kiểm tra phiên
                </button>
              </div>
            </article>
          );
        })}
        {accounts.length === 0 && (
          <p className="field-hint">Đang tải danh sách tài khoản từ worker...</p>
        )}
      </section>

      <section className="surface-panel">
        <header className="surface-header">
          <div>
            <h2 className="surface-title">Hàng đợi tự động hóa</h2>
            <p className="surface-subtitle">
              Mỗi lần chỉ chạy một tác vụ để tránh hai cửa sổ cùng dùng một profile. Đang có {activeJobs.length} tác vụ
              chưa xong.
            </p>
          </div>
        </header>

        {jobs.length === 0 ? (
          <p className="field-hint">Chưa có tác vụ nào. Đăng bài, chạy ads hoặc thêm sản phẩm để tạo tác vụ mới.</p>
        ) : (
          <div className="clean-table-wrap">
            <table className="clean-table">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Tác vụ</th>
                  <th>Trạng thái</th>
                  <th>Lần thử</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {jobs.slice(0, 50).map((job) => {
                  const badge = JOB_BADGE[job.status];
                  return (
                    <tr key={job.id}>
                      <td className="mono">{formatTime(job.updatedAt)}</td>
                      <td>
                        <strong>{job.label}</strong>
                        <div className="field-hint">{KIND_LABEL[job.kind]}</div>
                        {job.error && job.status !== 'succeeded' && (
                          <div className="field-hint">
                            {job.status === 'needs_human' && <ShieldAlert size={12} />} {job.error}
                          </div>
                        )}
                        <details>
                          <summary className="field-hint">Nhật ký ({job.logs.length} dòng)</summary>
                          <pre className="mono">{job.logs.slice(-40).join('\n')}</pre>
                        </details>
                      </td>
                      <td>
                        <span className={badge.className}>{badge.label}</span>
                      </td>
                      <td>
                        {job.attempts}/{job.maxAttempts}
                      </td>
                      <td>
                        {(job.status === 'needs_human' || job.status === 'failed') && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={!live || busy !== null}
                            onClick={() =>
                              run(`retry-${job.id}`, () => retryAutomationJobApi(job.id), 'Đã xếp lại tác vụ vào hàng đợi')
                            }
                          >
                            <CheckCircle2 size={13} /> Thử lại
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
