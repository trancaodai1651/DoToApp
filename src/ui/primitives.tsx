import { useEffect, useId, useState, type ReactNode } from 'react';
import { AlertTriangle, Inbox, Loader2, Lock, X } from 'lucide-react';
import { apiFetch, type ApiError } from '../api/client';
import type { TaskStatus } from '../api/types';
import { useT } from '../i18n/context';
import { describeError, STATUS_TONE, TONE_CLASS, type Tone } from './status';

export function PageHeader({ title, lead, actions, id }: { title: string; lead?: ReactNode; actions?: ReactNode; id?: string }) {
  return (
    <div className="page-header-row" id={id}>
      <div style={{ minWidth: 0 }}>
        <h1 className="page-h1">{title}</h1>
        {lead && <p className="page-lead">{lead}</p>}
      </div>
      {actions && <div className="header-actions">{actions}</div>}
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  actions,
  children,
  className = '',
  id,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section className={`surface-panel ${className}`} id={id}>
      {(title || actions) && (
        <div className="surface-header">
          <div style={{ minWidth: 0 }}>
            {title && <h2 className="surface-title">{title}</h2>}
            {subtitle && <p className="surface-subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="header-actions">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Badge({ tone = 'neutral', children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span className={`badge ${TONE_CLASS[tone]}`} title={title}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span className={`badge status-badge ${TONE_CLASS[STATUS_TONE[status] ?? 'neutral']}`} data-status={status}>
      {status}
    </span>
  );
}

export function ErrorNote({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  const t = useT();
  const tone = error.code === 'unsupported' ? 'note-muted' : 'note-danger';
  return (
    <div className={`state-note ${tone}`} role="alert">
      {error.code === 'forbidden' ? <Lock size={15} /> : <AlertTriangle size={15} />}
      <span>
        {describeError(error, t)}
        {error.code === 'http' || error.code === 'unsupported' ? <span className="state-note-detail"> ({error.message})</span> : null}
      </span>
      {onRetry && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          {t('common.retry')}
        </button>
      )}
    </div>
  );
}

export function Loading({ label }: { label?: string }) {
  const t = useT();
  return (
    <div className="state-note note-muted" aria-busy="true">
      <Loader2 size={15} className="spin" /> {label ?? t('common.loading')}
    </div>
  );
}

export function EmptyState({ title, text, icon }: { title: string; text?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon ?? <Inbox size={20} />}</div>
      <div className="empty-title">{title}</div>
      {text && <div className="empty-text">{text}</div>}
    </div>
  );
}

/** Hiển thị loading/lỗi; chỉ render children khi đã có dữ liệu. */
export function ResourceView<T>({
  resource,
  children,
}: {
  resource: { data: T | undefined; error: ApiError | null; loading: boolean; reload: () => void };
  children: (data: T) => ReactNode;
}) {
  if (resource.data === undefined) {
    if (resource.error) return <ErrorNote error={resource.error} onRetry={resource.reload} />;
    return <Loading />;
  }
  return (
    <>
      {resource.error && <ErrorNote error={resource.error} onRetry={resource.reload} />}
      {children(resource.data)}
    </>
  );
}

export function Meter({ value, tone = 'accent', label }: { value: number | null | undefined; tone?: Tone; label?: string }) {
  const v = value === null || value === undefined || !Number.isFinite(value) ? null : Math.max(0, Math.min(100, value));
  return (
    <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v ?? undefined} aria-label={label}>
      <div className={`meter-fill tone-${tone}`} style={{ width: `${v ?? 0}%` }} />
    </div>
  );
}

export function KV({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="kv-list">
      {items.map(([k, v], i) => (
        <div className="kv-row" key={i}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Field({ label, hint, children, htmlFor }: { label: ReactNode; hint?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="field-group">
      <label className="field-label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return undefined;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);
}

export function Modal({ open, title, onClose, children, footer, wide }: { open: boolean; title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const t = useT();
  const titleId = useId();
  useEscape(open, onClose);
  if (!open) return null;
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal-card ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="modal-head">
          <h2 id={titleId} className="surface-title">
            {title}
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({ open, title, onClose, children, actions }: { open: boolean; title: ReactNode; onClose: () => void; children: ReactNode; actions?: ReactNode }) {
  const t = useT();
  const titleId = useId();
  useEscape(open, onClose);
  if (!open) return null;
  return (
    <div className="overlay overlay-right" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer-panel" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="modal-head">
          <h2 id={titleId} className="surface-title drawer-title">
            {title}
          </h2>
          <div className="header-actions">
            {actions}
            <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
              <X size={16} />
            </button>
          </div>
        </div>
        <div className="drawer-body">{children}</div>
      </aside>
    </div>
  );
}

export function ReadOnlyNote() {
  const t = useT();
  return (
    <div className="state-note note-muted">
      <Lock size={14} /> {t('common.readOnly')}
    </div>
  );
}

/** Ảnh cần xác thực (mã QR): tải qua apiFetch để kèm Bearer/cookie rồi hiển thị bằng object URL. */
export function AuthImage({ path, alt, className }: { path: string; alt: string; className?: string }) {
  const t = useT();
  const [state, setState] = useState<{ path: string; url: string | null; failed: boolean }>({ path: '', url: null, failed: false });
  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    const timer = window.setTimeout(() => {
      apiFetch(path)
        .then(async (res) => {
          const type = res.headers.get('content-type') ?? '';
          if (!res.ok || !type.startsWith('image/')) throw new Error(String(res.status));
          objectUrl = URL.createObjectURL(await res.blob());
          if (alive) setState({ path, url: objectUrl, failed: false });
        })
        .catch(() => alive && setState({ path, url: null, failed: true }));
    }, 0);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);
  if (state.path !== path) return <Loading />;
  if (state.failed || !state.url) return <div className="state-note note-muted">{t('remote.qrUnavailable')}</div>;
  return <img src={state.url} alt={alt} className={className} />;
}
