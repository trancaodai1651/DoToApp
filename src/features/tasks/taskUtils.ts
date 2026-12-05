import { live } from '../../api/events';
import type { TaskAction } from '../../api/runtime';
import type { TaskContract } from '../../api/types';
import { canTransition } from '../../../shared/contracts/tasks';

/** Bước hiện tại lấy từ sự kiện `task.step` (không hiển thị phần trăm giả). */
export function currentStep(task: TaskContract): string | null {
  return live.steps.get(task.id) ?? null;
}

/** Thao tác hợp lệ theo bảng chuyển trạng thái dùng chung; server vẫn kiểm tra lại. */
export function availableActions(task: TaskContract): TaskAction[] {
  const out: TaskAction[] = [];
  if (task.status === 'PAUSED') out.push('resume');
  else if (canTransition(task.status, 'PAUSED')) out.push('pause');
  if (task.status === 'FAILED' || task.status === 'INTERRUPTED' || task.status === 'BLOCKED') out.push('retry');
  if (canTransition(task.status, 'CANCELLED')) out.push('cancel');
  return out;
}
