import type { DeviceAdapterInfo, DeviceCapability } from '../../../shared/printing/types';
import { resolvedMachine } from '../profiles/targets';
import type { PrinterLock } from './lock';
import { gatePhysicalAction, type PhysicalActionRequest, type PhysicalActionResult, type PrinterAdapter } from './types';

function hostTypeNote(): string {
  try {
    const m = resolvedMachine('flashforge_creator_5');
    const host = m.values.host_type;
    const src = m.provenance.host_type?.file ?? '?';
    return `Profile chính thức đặt host_type = "${String(host)}" (${src}); việc máy Creator 5 có API tương thích hay không CHƯA được xác minh.`;
  } catch {
    return 'Không đọc được host_type từ profile.';
  }
}

const REASON =
  'Chưa xác minh được tài liệu API mạng công khai chính thức của Flashforge Creator 5 / 5 Pro có thể kiểm thử; ' +
  'không gửi lệnh tới máy dựa trên giao thức suy đoán. Trạng thái: planned.';

const CAPABILITIES: DeviceCapability[] = [
  { action: 'discover', status: 'planned', reason: REASON, requiresApproval: false },
  { action: 'status', status: 'planned', reason: REASON, requiresApproval: false },
  { action: 'upload', status: 'planned', reason: REASON, requiresApproval: true },
  { action: 'start_print', status: 'planned', reason: REASON, requiresApproval: true },
  { action: 'heat', status: 'planned', reason: REASON, requiresApproval: true },
  { action: 'move', status: 'planned', reason: REASON, requiresApproval: true },
];

export class FlashforgeAdapter implements PrinterAdapter {
  readonly id = 'flashforge' as const;

  info(): DeviceAdapterInfo {
    return {
      id: 'flashforge',
      displayName: 'Flashforge Creator 5 / 5 Pro',
      connection: 'not_connected',
      capabilities: CAPABILITIES,
      documentation: [hostTypeNote(), 'Có thể in thủ công: chép file G-code đã slice + kiểm tra sang máy theo hướng dẫn của Flashforge.'],
    };
  }

  requestAction(req: PhysicalActionRequest, lock: PrinterLock): PhysicalActionResult {
    return gatePhysicalAction(req, lock, CAPABILITIES);
  }
}
