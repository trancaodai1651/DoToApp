import type { ProfileSource, SettingClass, SettingRowStatus, SettingValue, ThreeMfKind } from '../../../shared/printing/types';

export const KIND_LABEL: Record<ThreeMfKind | 'stl' | 'obj', string> = {
  standard_3mf: '3MF chuẩn',
  bambu_project: 'Dự án Bambu Studio',
  orca_project: 'Dự án OrcaSlicer',
  sliced_gcode_3mf: '3MF đã slice (có G-code)',
  unknown_3mf: '3MF không xác định',
  stl: 'STL',
  obj: 'OBJ',
};

export const CLASS_LABEL: Record<SettingClass, string> = {
  A_portable: 'A · Mang sang',
  B_calibrated: 'B · Hiệu chuẩn',
  C_machine: 'C · Đặc thù máy',
  D_unsupported: 'D · Không hỗ trợ',
};

export const STATUS_LABEL: Record<SettingRowStatus, string> = {
  kept: 'Giữ nguyên',
  replaced: 'Thay bằng máy đích',
  clamped: 'Đã kẹp giới hạn',
  overridden: 'Ghi đè',
  removed_unsupported: 'Loại (không hỗ trợ)',
  missing_target_value: 'Thiếu giá trị đích',
};

export const STATUS_BADGE: Record<SettingRowStatus, string> = {
  kept: 'badge badge-neutral',
  replaced: 'badge badge-info',
  clamped: 'badge badge-amber',
  overridden: 'badge badge-terracotta',
  removed_unsupported: 'badge badge-terracotta',
  missing_target_value: 'badge badge-amber',
};

export function formatSetting(v: SettingValue | null): string {
  if (v === null) return '—';
  const s = Array.isArray(v) ? v.join(', ') : v;
  if (s === '') return '""';
  return s.length > 160 ? `${s.slice(0, 157)}…` : s;
}

export function sourceText(s: ProfileSource | null | undefined): string {
  if (!s) return 'không có nguồn';
  return `${s.file} @ ${s.commit.slice(0, 10)}`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Có lỗi xảy ra';
}
