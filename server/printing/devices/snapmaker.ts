import type { DeviceAdapterInfo, DeviceCapability } from '../../../shared/printing/types';
import { resolvedMachine } from '../profiles/targets';
import type { PrinterLock } from './lock';
import { gatePhysicalAction, type PhysicalActionRequest, type PhysicalActionResult, type PrinterAdapter } from './types';

/** Ghi chú từ profile chính thức Snapmaker U1 (host_type, gcode_flavor) — không suy đoán giao thức. */
function profileNote(): string {
  try {
    const m = resolvedMachine('snapmaker_u1');
    const src = m.provenance.host_type?.file ?? '?';
    return (
      `Profile chính thức đặt host_type = "${String(m.values.host_type)}", gcode_flavor = "${String(m.values.gcode_flavor)}" (${src}); ` +
      'việc gửi lệnh qua mạng tới Snapmaker U1 CHƯA được xác minh.'
    );
  } catch {
    return 'Không đọc được host_type từ profile Snapmaker U1.';
  }
}

const REASON =
  'Chưa có máy Snapmaker U1 thật để kiểm thử giao thức mạng; không gửi lệnh tới máy dựa trên giao thức suy đoán. Trạng thái: planned.';

const CAPABILITIES: DeviceCapability[] = [
  { action: 'discover', status: 'planned', reason: REASON, requiresApproval: false },
  { action: 'status', status: 'planned', reason: REASON, requiresApproval: false },
  { action: 'upload', status: 'planned', reason: REASON, requiresApproval: true },
  { action: 'start_print', status: 'planned', reason: REASON, requiresApproval: true },
  { action: 'heat', status: 'planned', reason: REASON, requiresApproval: true },
  { action: 'move', status: 'planned', reason: REASON, requiresApproval: true },
];

export class SnapmakerAdapter implements PrinterAdapter {
  readonly id = 'snapmaker' as const;

  info(): DeviceAdapterInfo {
    return {
      id: 'snapmaker',
      displayName: 'Snapmaker U1',
      connection: 'not_connected',
      capabilities: CAPABILITIES,
      documentation: [
        profileNote(),
        'Có thể in thủ công: chép file G-code đã slice bằng DoTo Slicer (đã kiểm tra) sang máy theo hướng dẫn của Snapmaker.',
      ],
    };
  }

  requestAction(req: PhysicalActionRequest, lock: PrinterLock): PhysicalActionResult {
    return gatePhysicalAction(req, lock, CAPABILITIES);
  }
}
