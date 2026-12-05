import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fetchAuthStatus, initLocalToken, logout as apiLogout } from '../../api/auth';
import { onUnauthorized } from '../../api/client';
import { live } from '../../api/events';
import type { AuthStatus, Role } from '../../api/types';
import { AuthContext, type AuthPhase, type AuthState } from './authContext';

interface Internal {
  phase: AuthPhase;
  status: AuthStatus | null;
  authEnabled: boolean;
  unreachable: boolean;
}

function phaseFor(status: AuthStatus | null): AuthPhase {
  if (!status) return 'ready';
  if (status.setupRequired) return 'setup';
  return status.authenticated ? 'ready' : 'login';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Internal>({ phase: 'loading', status: null, authEnabled: false, unreachable: false });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let alive = true;
    let retry: number | null = null;
    const load = async () => {
      if (nonce === 0) await initLocalToken();
      try {
        const status = await fetchAuthStatus();
        if (!alive) return;
        setState({ phase: phaseFor(status), status, authEnabled: status !== null, unreachable: false });
      } catch {
        if (!alive) return;
        // Máy host không phản hồi: vẫn mở giao diện (chế độ ngoại tuyến), thử lại định kỳ.
        setState((s) => ({ ...s, phase: s.phase === 'loading' ? 'ready' : s.phase, unreachable: true }));
        retry = window.setTimeout(() => setNonce((n) => n + 1), 5000);
      }
    };
    const timer = window.setTimeout(() => void load(), 0);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      if (retry !== null) window.clearTimeout(retry);
    };
  }, [nonce]);

  useEffect(
    () =>
      onUnauthorized(() => {
        setState((s) => (s.authEnabled ? { ...s, phase: 'login', status: s.status ? { ...s.status, authenticated: false } : s.status } : s));
      }),
    []
  );

  const signedIn = useCallback((status: AuthStatus) => {
    setState({ phase: phaseFor(status), status, authEnabled: true, unreachable: false });
    live.restart();
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiLogout();
    } catch {
      // vẫn chuyển về màn hình đăng nhập
    }
    live.stop();
    setState((s) => ({ ...s, phase: 'login', status: s.status ? { ...s.status, authenticated: false, user: null } : null }));
  }, []);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  const value = useMemo<AuthState>(() => {
    const role: Role = !state.authEnabled ? 'owner' : (state.status?.user?.role ?? (state.status?.via === 'local_token' ? 'owner' : 'viewer'));
    return {
      ...state,
      role,
      username: state.status?.user?.username ?? null,
      canWrite: role !== 'viewer',
      isOwner: role === 'owner',
      signedIn,
      logout,
      refresh,
    };
  }, [state, signedIn, logout, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
