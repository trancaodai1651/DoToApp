import type { DeviceAdapterInfo, DeviceCapability } from '../../../shared/printing/types';
import type { PrinterLock } from './lock';

/** Hành động vật lý: luôn cần cờ phê duyệt, và không thực thi thật trong phiên bản này. */
export type PhysicalAction = 'start_print' | 'heat' | 'move';

export interface PhysicalActionRequest {
  printerId: string;
  action: PhysicalAction;
  /** Người dùng đã xác nhận rõ ràng (UI checkbox / hộp thoại). */
  approved: boolean;
  requestedBy: string;
  payload?: Record<string, unknown>;
}

export type PhysicalActionResult =
  | { status: 'rejected_not_approved'; reason: string }
  | { status: 'conflict'; reason: string; heldBy: string; expiresAt: string }
  | { status: 'planned'; reason: string; leaseId: string | null; executed: false };

export interface PrinterAdapter {
  readonly id: DeviceAdapterInfo['id'];
  info(): DeviceAdapterInfo;
  requestAction(req: PhysicalActionRequest, lock: PrinterLock): PhysicalActionResult;
}

export const START_PRINT_LEASE_MS = 10 * 60 * 1000;

/** Luồng chung: phê duyệt → khoá máy → trả 'planned' (không gửi lệnh tới máy). */
export function gatePhysicalAction(
  req: PhysicalActionRequest,
  lock: PrinterLock,
  capabilities: DeviceCapability[]
): PhysicalActionResult {
  if (req.approved !== true) {
    return { status: 'rejected_not_approved', reason: 'Thao tác vật lý cần người dùng phê duyệt rõ ràng (approved = true).' };
  }
  const cap = capabilities.find((c) => c.action === req.action);
  let leaseId: string | null = null;
  if (req.action === 'start_print') {
    const acquired = lock.acquire(req.printerId, req.requestedBy, 'start_print', START_PRINT_LEASE_MS);
    if (!acquired.ok) {
      return {
        status: 'conflict',
        reason: `Máy ${req.printerId} đang được giữ cho yêu cầu khác.`,
        heldBy: acquired.conflict.holder,
        expiresAt: new Date(acquired.conflict.expiresAt).toISOString(),
      };
    }
    leaseId = acquired.lease.leaseId;
  }
  return {
    status: 'planned',
    reason: cap?.reason ?? 'Chưa triển khai thực thi thật.',
    leaseId,
    executed: false,
  };
}
