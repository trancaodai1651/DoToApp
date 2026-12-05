/**
 * Xác thực: token cục bộ của desktop (Tauri command `get_local_token`), phiên cookie cho web/từ xa,
 * ghép thiết bị bằng mã một lần, quản lý người dùng và thiết bị (chỉ owner).
 */
import { ApiError, IS_TAURI, requestJson, sendJson, setBearerToken, setCsrfToken } from './client';
import type { AuthStatus, DeviceRecord, PairingCode, Role, UserRecord } from './types';

/** Desktop: lấy token cục bộ để có quyền owner. Lỗi/không có lệnh → dùng cookie như web. */
export async function initLocalToken(): Promise<boolean> {
  if (!IS_TAURI) return false;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const token = await invoke<string>('get_local_token');
    if (typeof token === 'string' && token.trim()) {
      setBearerToken(token);
      return true;
    }
  } catch {
    // Bản desktop cũ chưa có lệnh này → dùng cookie.
  }
  return false;
}

function remember(status: AuthStatus): AuthStatus {
  setCsrfToken(status.csrfToken);
  return status;
}

/**
 * Trạng thái đăng nhập. `null` nghĩa là server chưa có module xác thực (404/HTML) —
 * khi đó giao diện chạy như trước (máy chủ cục bộ, toàn quyền).
 */
export async function fetchAuthStatus(): Promise<AuthStatus | null> {
  try {
    return remember(await requestJson<AuthStatus>('/api/auth/status'));
  } catch (error) {
    if (error instanceof ApiError && error.code === 'unsupported') return null;
    throw error;
  }
}

export const setupOwner = (username: string, password: string) => sendJson<AuthStatus>('/api/auth/setup', 'POST', { username, password }).then(remember);
export const login = (username: string, password: string) => sendJson<AuthStatus>('/api/auth/login', 'POST', { username, password }).then(remember);
export const pairDevice = (code: string, deviceName: string) => sendJson<AuthStatus>('/api/auth/pair', 'POST', { code, deviceName }).then(remember);
export async function logout(): Promise<void> {
  try {
    await sendJson<unknown>('/api/auth/logout', 'POST');
  } finally {
    setCsrfToken(null);
  }
}

export const createPairingCode = (role: Role) => sendJson<PairingCode>('/api/auth/pairing-codes', 'POST', { role });
export const fetchDevices = () => requestJson<{ devices: DeviceRecord[] }>('/api/auth/devices').then((r) => r.devices);
export const revokeDevice = (id: string) => sendJson<unknown>(`/api/auth/devices/${encodeURIComponent(id)}/revoke`, 'POST');
export const fetchUsers = () => requestJson<{ users: UserRecord[] }>('/api/auth/users').then((r) => r.users ?? []);
export const createUser = (username: string, password: string, role: Role) => sendJson<unknown>('/api/auth/users', 'POST', { username, password, role });
