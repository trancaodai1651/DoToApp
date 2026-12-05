import { createContext, useContext } from 'react';
import type { AuthStatus, Role } from '../../api/types';

/**
 * - loading: đang đọc token/trạng thái
 * - setup: lần chạy đầu, cần tạo tài khoản owner
 * - login: cần đăng nhập (cookie)
 * - ready: đã vào được ứng dụng
 */
export type AuthPhase = 'loading' | 'setup' | 'login' | 'ready';

export interface AuthState {
  phase: AuthPhase;
  status: AuthStatus | null;
  /** false khi server chưa có module xác thực (API /api/auth trả 404) → chạy như máy cục bộ. */
  authEnabled: boolean;
  /** Không đọc được trạng thái vì máy host không phản hồi. */
  unreachable: boolean;
  role: Role;
  username: string | null;
  canWrite: boolean;
  isOwner: boolean;
  signedIn: (status: AuthStatus) => void;
  logout: () => Promise<void>;
  refresh: () => void;
}

export const AuthContext = createContext<AuthState>({
  phase: 'loading',
  status: null,
  authEnabled: false,
  unreachable: false,
  role: 'viewer',
  username: null,
  canWrite: false,
  isOwner: false,
  signedIn: () => undefined,
  logout: async () => undefined,
  refresh: () => undefined,
});

export function useAuth(): AuthState {
  return useContext(AuthContext);
}
