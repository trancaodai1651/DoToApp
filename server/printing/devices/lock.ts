import { randomUUID } from 'node:crypto';

/**
 * Khoá tài nguyên máy in (lease trong bộ nhớ, có hạn).
 * Hai yêu cầu in trên cùng một máy khi lease còn hiệu lực sẽ xung đột.
 */

export interface PrinterLease {
  leaseId: string;
  printerId: string;
  holder: string;
  purpose: string;
  acquiredAt: number;
  expiresAt: number;
}

export type AcquireResult =
  | { ok: true; lease: PrinterLease }
  | { ok: false; conflict: PrinterLease };

export interface PrinterLock {
  acquire(printerId: string, holder: string, purpose: string, ttlMs: number): AcquireResult;
  release(printerId: string, leaseId: string): boolean;
  renew(printerId: string, leaseId: string, ttlMs: number): PrinterLease | null;
  current(printerId: string): PrinterLease | null;
}

export class InMemoryPrinterLock implements PrinterLock {
  private leases = new Map<string, PrinterLease>();
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  current(printerId: string): PrinterLease | null {
    const lease = this.leases.get(printerId);
    if (!lease) return null;
    if (lease.expiresAt <= this.now()) {
      this.leases.delete(printerId);
      return null;
    }
    return { ...lease };
  }

  acquire(printerId: string, holder: string, purpose: string, ttlMs: number): AcquireResult {
    if (!Number.isFinite(ttlMs) || ttlMs <= 0 || ttlMs > 24 * 3600 * 1000) throw new Error('ttlMs không hợp lệ');
    const existing = this.current(printerId);
    if (existing) return { ok: false, conflict: existing };
    const t = this.now();
    const lease: PrinterLease = { leaseId: randomUUID(), printerId, holder, purpose, acquiredAt: t, expiresAt: t + ttlMs };
    this.leases.set(printerId, lease);
    return { ok: true, lease: { ...lease } };
  }

  release(printerId: string, leaseId: string): boolean {
    const lease = this.current(printerId);
    if (!lease || lease.leaseId !== leaseId) return false;
    this.leases.delete(printerId);
    return true;
  }

  renew(printerId: string, leaseId: string, ttlMs: number): PrinterLease | null {
    const lease = this.leases.get(printerId);
    if (!lease || lease.leaseId !== leaseId || lease.expiresAt <= this.now()) return null;
    lease.expiresAt = this.now() + ttlMs;
    return { ...lease };
  }
}
