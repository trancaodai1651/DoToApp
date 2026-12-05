import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import { ApiError } from '../api/client';
import { live, useLiveEvents } from '../api/events';
import type { TaskEvent } from '../api/types';

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError(0, 'http', error instanceof Error ? error.message : String(error));
}

export interface Resource<T> {
  data: T | undefined;
  error: ApiError | null;
  loading: boolean;
  reload: () => void;
}

interface ResourceOptions {
  /** Tải lại (debounce) khi có sự kiện realtime khớp. */
  refreshOn?: (event: TaskEvent) => boolean;
  /** Tải lại định kỳ (ms). */
  intervalMs?: number;
  enabled?: boolean;
}

/**
 * Tải dữ liệu từ API, giữ dữ liệu cũ khi tải lại, tự làm mới theo sự kiện realtime,
 * theo chu kỳ, và khi kết nối realtime phục hồi sau mất kết nối.
 */
export function useResource<T>(fetcher: () => Promise<T>, deps: DependencyList, opts: ResourceOptions = {}): Resource<T> {
  const { refreshOn, intervalMs, enabled = true } = opts;
  const [state, setState] = useState<{ data: T | undefined; error: ApiError | null; loading: boolean }>({
    data: undefined,
    error: null,
    loading: enabled,
  });
  const [version, setVersion] = useState(0);
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    const timer = window.setTimeout(() => {
      fetcherRef.current().then(
        (data) => {
          if (alive) setState({ data, error: null, loading: false });
        },
        (error: unknown) => {
          if (alive) setState((s) => ({ data: s.data, error: toApiError(error), loading: false }));
        }
      );
    }, 0);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version, enabled]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useLiveEvents(refreshOn ?? never, reload);

  useEffect(() => {
    if (!intervalMs || !enabled) return undefined;
    const timer = window.setInterval(reload, intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs, enabled, reload]);

  // Khi kết nối realtime phục hồi, đồng bộ lại vì có thể đã lỡ thay đổi.
  useEffect(() => {
    let previous = live.getState();
    return live.subscribeState(() => {
      const next = live.getState();
      if (next === 'live' && previous !== 'live' && previous !== 'connecting') reload();
      previous = next;
    });
  }, [reload]);

  return { ...state, reload };
}

const never = () => false;

/** Đồng hồ cập nhật định kỳ để hiển thị đếm ngược. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** Bộ đếm tăng khi có sự kiện khớp — dùng để render lại thông tin "bước hiện tại". */
export function useLiveTick(match: (event: TaskEvent) => boolean, debounceMs = 250): number {
  const [tick, setTick] = useState(0);
  useLiveEvents(match, () => setTick((t) => t + 1), debounceMs);
  return tick;
}

/** Chạy một thao tác bất đồng bộ, theo dõi trạng thái bận và lỗi. */
export function useAction(): {
  busy: string | null;
  error: ApiError | null;
  run: <R>(key: string, fn: () => Promise<R>) => Promise<R | undefined>;
  clearError: () => void;
} {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const run = useCallback(async <R,>(key: string, fn: () => Promise<R>): Promise<R | undefined> => {
    setBusy(key);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(toApiError(e));
      return undefined;
    } finally {
      setBusy(null);
    }
  }, []);
  const clearError = useCallback(() => setError(null), []);
  return { busy, error, run, clearError };
}
