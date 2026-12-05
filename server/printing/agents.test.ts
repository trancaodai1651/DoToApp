import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, test } from 'node:test';
import { createTask, getTask } from '../core/taskStore';
import { RUNTIME_DIR } from '../paths';
import { registerHandlers } from '../runtime';
import { createHarness, waitFor, type Harness } from '../testing/harness';
import { PRINTING_HANDLERS } from './agentHandlers';
import { ProjectStore } from './projectStore';
import { build3mf } from './testing/fixtures';

let h: Harness | null = null;
afterEach(async () => {
  await h?.cleanup();
  h = null;
});

test('agent Chuyển đổi 3MF và Chi phí in chạy qua scheduler; file gốc giữ nguyên', async () => {
  registerHandlers(PRINTING_HANDLERS);
  h = await createHarness();
  const store = new ProjectStore(path.join(RUNTIME_DIR, 'printing', 'projects'));
  const original = Buffer.from(build3mf());
  const meta = store.create('a1-project.3mf', original, '3mf', 'bambu_project');
  const convert = createTask({ projectId: 'print', agentId: 'conversion_3mf', title: 'convert', objective: 'x', input: { printingProjectId: meta.id, targetId: 'flashforge_creator_5_pro' } });
  const cost = createTask({ projectId: 'print', agentId: 'print_cost', title: 'cost', objective: 'x', input: { cost: { currency: 'VND', filaments: [{ label: 'PETG', grams: 120, pricePerKg: 250000 }], printHours: 5, powerWatts: 350, electricityPricePerKwh: 3000, machinePrice: 0, machineLifetimeHours: 0, maintenancePerHour: 0, laborHours: 0, laborRatePerHour: 0, failureRatePercent: 5, marginPercent: 30 } } });
  const slice = createTask({ projectId: 'print', agentId: 'slicing', title: 'slice', objective: 'x', input: { printingProjectId: meta.id, convertedFile: 'converted-x.3mf' } });
  h.scheduler.start();
  await waitFor(() => [convert, cost, slice].every((t) => ['COMPLETED', 'FAILED'].includes(getTask(t.id)!.status)), 20_000);
  const done = getTask(convert.id)!;
  assert.equal(done.status, 'COMPLETED', done.error ?? '');
  assert.ok(done.result!.outputs.some((o) => o.endsWith('.3mf')));
  assert.ok(fs.existsSync(path.join(done.workspace!, 'output', 'compatibility-report.md')));
  assert.deepEqual(store.readOriginal(meta.id), original);
  assert.equal(getTask(cost.id)!.status, 'COMPLETED', getTask(cost.id)!.error ?? '');
  // Không có sidecar BambuStudio trong môi trường test → thất bại rõ ràng, không giả lập slicing.
  assert.equal(getTask(slice.id)!.status, 'FAILED');
  assert.match(getTask(slice.id)!.error ?? '', /BambuStudio sidecar/);
});
