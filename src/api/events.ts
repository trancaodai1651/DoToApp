/**
 * Kết nối realtime DUY NHẤT tới `GET /api/events` (SSE) dùng chung cho mọi màn hình.
 * - Web (cookie): EventSource; khi mất kết nối thì tự mở lại với `?since=<id cuối>`.
 * - Desktop (Bearer): EventSource không gắn được header → đọc SSE bằng fetch() kèm
 *   `Authorization` và `Last-Event-ID`.
 * - Thử lại với backoff lũy thừa (1s → 30s) + jitter; dò `/api/health` để phân biệt
 *   "đang nối lại" với "máy host offline/ngủ".
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { apiUrl, authHeaders, hasBearerToken, IS_TAURI } from './client';
import type { TaskEvent } from './types';

export type LiveState = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'offline';

/** EventSource chỉ phát sự kiện có tên cho listener đúng tên đó, nên phải liệt kê. */
export const KNOWN_EVENT_TYPES = [
  'task.created',
  'task.status',
  'task.step',
  'task.log',
  'approval.requested',
  'approval.decided',
  'circuit.open',
  'memory.updated',
  'scheduler.error',
  'usage.rate_limited',
  'usage.threshold',
  'agent.updated',
  'remote.updated',
  'backup.completed',
  'auth.changed',
] as const;

type Listener = (event: TaskEvent) => void;

const TERMINAL = new Set(['COMPLETED', 'FAILED', 'CANCELLED', 'BLOCKED', 'INTERRUPTED', 'PAUSED']);

class LiveConnection {
  state: LiveState = 'idle';
  private lastEventId = 0;
  private attempt = 0;
  private started = false;
  private source: EventSource | null = null;
  private abort: AbortController | null = null;
  private timer: number | null = null;
  private listeners = new Set<Listener>();
  private stateListeners = new Set<() => void>();
  /** Bước hiện tại của task đang chạy (từ sự kiện `task.step`). */
  readonly steps = new Map<string, string>();

  start(): void {
    if (this.started) return;
    this.started = true;
    window.addEventListener('online', this.wake);
    document.addEventListener('visibilitychange', this.wake);
    this.open();
  }

  stop(): void {
    this.started = false;
    window.removeEventListener('online', this.wake);
    document.removeEventListener('visibilitychange', this.wake);
    this.teardown();
    this.setState('idle');
  }

  /** Mở lại ngay (vd. sau khi đăng nhập hoặc đổi token). */
  restart(): void {
    if (!this.started) return;
    this.teardown();
    this.attempt = 0;
    this.open();
  }

  private wake = () => {
    if (document.visibilityState === 'hidden') return;
    if (this.started && this.state !== 'live') this.restart();
  };

  private teardown(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
    this.source?.close();
    this.source = null;
    this.abort?.abort();
    this.abort = null;
  }

  private setState(next: LiveState): void {
    if (next === this.state) return;
    this.state = next;
    this.stateListeners.forEach((fn) => fn());
  }

  private open(): void {
    if (this.state !== 'offline') this.setState(this.attempt === 0 ? 'connecting' : 'reconnecting');
    if (hasBearerToken()) this.openFetch();
    else this.openEventSource();
  }

  private onConnected(): void {
    this.attempt = 0;
    this.setState('live');
  }

  private openEventSource(): void {
    const url = apiUrl(`/api/events${this.lastEventId ? `?since=${this.lastEventId}` : ''}`);
    let es: EventSource;
    try {
      es = new EventSource(url, { withCredentials: IS_TAURI });
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.source = es;
    const handler = (ev: MessageEvent<string>) => this.ingest(ev.data, ev.lastEventId);
    es.onopen = () => this.onConnected();
    es.onmessage = handler;
    for (const type of KNOWN_EVENT_TYPES) es.addEventListener(type, handler as EventListener);
    es.onerror = () => {
      es.close();
      if (this.source === es) {
        this.source = null;
        this.scheduleReconnect();
      }
    };
  }

  private openFetch(): void {
    const controller = new AbortController();
    this.abort = controller;
    const headers: Record<string, string> = { ...authHeaders('GET'), Accept: 'text/event-stream' };
    if (this.lastEventId) headers['Last-Event-ID'] = String(this.lastEventId);
    void fetch(apiUrl('/api/events'), { headers, signal: controller.signal, credentials: 'omit', cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
        this.onConnected();
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() ?? '';
          for (const block of blocks) this.parseBlock(block);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (this.abort === controller && !controller.signal.aborted) {
          this.abort = null;
          this.scheduleReconnect();
        }
      });
  }

  private parseBlock(block: string): void {
    let id = '';
    const data: string[] = [];
    for (const line of block.split(/\r?\n/)) {
      if (!line || line.startsWith(':')) continue;
      const idx = line.indexOf(':');
      const field = idx < 0 ? line : line.slice(0, idx);
      const value = idx < 0 ? '' : line.slice(idx + 1).replace(/^ /, '');
      if (field === 'id') id = value;
      else if (field === 'data') data.push(value);
    }
    if (data.length) this.ingest(data.join('\n'), id);
  }

  private ingest(raw: string, id: string): void {
    let event: TaskEvent;
    try {
      event = JSON.parse(raw) as TaskEvent;
    } catch {
      return;
    }
    const numericId = Number(event.id ?? id);
    if (Number.isFinite(numericId) && numericId > this.lastEventId) this.lastEventId = numericId;
    if (event.taskId) {
      if (event.type === 'task.step' && typeof event.payload?.step === 'string') this.steps.set(event.taskId, event.payload.step);
      if (event.type === 'task.status' && TERMINAL.has(String(event.payload?.to))) this.steps.delete(event.taskId);
    }
    this.listeners.forEach((fn) => fn(event));
  }

  private scheduleReconnect(): void {
    if (!this.started) return;
    this.attempt += 1;
    const delay = Math.min(30_000, 1000 * 2 ** Math.min(this.attempt - 1, 5)) + Math.round(Math.random() * 400);
    void probeHealth().then((ok) => {
      if (this.started && this.state !== 'live') this.setState(ok ? 'reconnecting' : 'offline');
    });
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.timer = null;
      this.open();
    }, delay);
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  subscribeState = (fn: () => void): (() => void) => {
    this.stateListeners.add(fn);
    return () => this.stateListeners.delete(fn);
  };

  getState = (): LiveState => this.state;
}

async function probeHealth(): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(apiUrl('/api/health'), { signal: controller.signal, cache: 'no-store' });
    return res.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export const live = new LiveConnection();

export function useLiveState(): LiveState {
  return useSyncExternalStore(live.subscribeState, live.getState, () => 'idle' as LiveState);
}

/** Gọi `callback` (đã debounce) khi có sự kiện khớp `match`. */
export function useLiveEvents(match: (event: TaskEvent) => boolean, callback: (events: TaskEvent[]) => void, debounceMs = 400): void {
  const matchRef = useRef(match);
  const callbackRef = useRef(callback);
  useEffect(() => {
    matchRef.current = match;
    callbackRef.current = callback;
  });
  useEffect(() => {
    let pending: TaskEvent[] = [];
    let timer: number | null = null;
    const unsubscribe = live.subscribe((event) => {
      if (!matchRef.current(event)) return;
      pending.push(event);
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        const batch = pending;
        pending = [];
        timer = null;
        callbackRef.current(batch);
      }, debounceMs);
    });
    return () => {
      unsubscribe();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [debounceMs]);
}

/** Chuỗi khớp tiền tố loại sự kiện, vd. ['task.', 'approval.']. */
export function eventTypeIn(prefixes: string[]): (event: TaskEvent) => boolean {
  return (event) => prefixes.some((p) => event.type.startsWith(p));
}
