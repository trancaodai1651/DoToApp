import type { ApiError } from '../api/client';
import type { TaskStatus } from '../api/types';
import type { TFunction } from '../i18n/context';

export type Tone = 'neutral' | 'info' | 'accent' | 'amber' | 'profit' | 'danger';

export const TONE_CLASS: Record<Tone, string> = {
  neutral: 'badge-neutral',
  info: 'badge-info',
  accent: 'badge-terracotta',
  amber: 'badge-amber',
  profit: 'badge-profit',
  danger: 'badge-danger',
};

export const STATUS_TONE: Record<TaskStatus, Tone> = {
  DRAFT: 'neutral',
  PLANNING: 'info',
  QUEUED: 'info',
  RUNNING: 'accent',
  WAITING_APPROVAL: 'amber',
  WAITING_QUOTA: 'amber',
  WAITING_RESOURCE: 'amber',
  PAUSED: 'neutral',
  RETRYING: 'amber',
  REVIEWING: 'info',
  TESTING: 'info',
  COMPLETED: 'profit',
  BLOCKED: 'danger',
  FAILED: 'danger',
  CANCELLED: 'neutral',
  INTERRUPTED: 'amber',
};

/** Thông điệp lỗi thân thiện: phân biệt offline / chưa cấu hình / không đủ quyền. */
export function describeError(error: ApiError, t: TFunction): string {
  switch (error.code) {
    case 'network':
      return t('error.network');
    case 'unauthorized':
      return t('error.unauthorized');
    case 'forbidden':
      return t('error.forbidden');
    case 'unsupported':
      return t('error.unsupported');
    default:
      return error.message || t('error.generic');
  }
}

export function percentTone(value: number | null | undefined, warn = 70, danger = 90): Tone {
  if (value === null || value === undefined) return 'neutral';
  if (value >= danger) return 'danger';
  if (value >= warn) return 'amber';
  return 'profit';
}
