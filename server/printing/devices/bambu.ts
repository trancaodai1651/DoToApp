import type { DeviceAdapterInfo, DeviceCapability } from '../../../shared/printing/types';
import type { PrinterLock } from './lock';
import { gatePhysicalAction, type PhysicalActionRequest, type PhysicalActionResult, type PrinterAdapter } from './types';

const REASON =
  'Chưa xác minh được tài liệu giao thức điều khiển máy Bambu Lab công khai, chính thức và kiểm thử được trong môi trường này; ' +
  'không tích hợp dựa trên giao thức suy đoán. Trạng thái: planned.';

const CAPABILITIES: DeviceCapability[] = [
  { action: 'discover', status: 'planned', reason: REASON, requiresApproval: false },
  { action: 'status', status: 'planned', reason: REASON, requiresApproval: false },
  { action: 'upload', status: 'planned', reason: REASON, requiresApproval: true },
  { action: 'start_print', status: 'planned', reason: REASON, requiresApproval: true },
  { action: 'heat', status: 'planned', reason: REASON, requiresApproval: true },
  { action: 'move', status: 'planned', reason: REASON, requiresApproval: true },
];

export class BambuAdapter implements PrinterAdapter {
  readonly id = 'bambu' as const;

  info(): DeviceAdapterInfo {
    return {
      id: 'bambu',
      displayName: 'Bambu Lab (máy nguồn)',
      connection: 'not_connected',
      capabilities: CAPABILITIES,
      documentation: ['Chỉ triển khai khi có tài liệu giao thức công khai chính thức và thiết bị để kiểm thử.'],
    };
  }

  requestAction(req: PhysicalActionRequest, lock: PrinterLock): PhysicalActionResult {
    return gatePhysicalAction(req, lock, CAPABILITIES);
  }
}
