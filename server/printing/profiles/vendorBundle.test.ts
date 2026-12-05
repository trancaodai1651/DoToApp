import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { BUNDLES, planBundle } from '../../../engines/slicing/scripts/install-vendor-profiles';

/** Vendor bundle cài vào BambuStudio khi build DoTo Slicer (engines/slicing/scripts/install-vendor-profiles.ts). */
describe('vendor bundle DoTo Slicer', () => {
  it('có đúng hai bundle: Flashforge và Snapmaker', () => {
    assert.deepEqual(Object.keys(BUNDLES), ['Flashforge', 'Snapmaker']);
  });

  it('Flashforge: Creator 5 / 5 Pro, không kèm asset (chưa vendor STL/texture)', () => {
    const plan = planBundle('Flashforge');
    const machines = (plan.index.machine_list as { name: string }[]).map((m) => m.name);
    assert.ok(machines.includes('Flashforge Creator 5 0.4 nozzle'));
    assert.ok(machines.includes('Flashforge Creator 5 Pro 0.4 nozzle'));
    assert.ok(machines.every((m) => /Creator 5/.test(m)));
    assert.equal(plan.assets.length, 0);
  });

  it('Snapmaker: 4 biến thể đầu phun U1 (bỏ 0.4+0.6), kèm bed STL/texture/cover', () => {
    const plan = planBundle('Snapmaker');
    const machines = (plan.index.machine_list as { name: string }[]).map((m) => m.name).sort();
    assert.deepEqual(machines, [
      'Snapmaker U1 (0.2 nozzle)',
      'Snapmaker U1 (0.4 nozzle)',
      'Snapmaker U1 (0.6 nozzle)',
      'Snapmaker U1 (0.8 nozzle)',
    ]);
    const model = plan.files.find((f) => f.rel === 'Snapmaker/machine/Snapmaker U1.json');
    assert.ok(model);
    assert.equal(model.json.nozzle_diameter, '0.2;0.4;0.6;0.8');
    assert.equal(model.json.bed_model, 'Snapmaker U1_bed.stl');
    assert.deepEqual(plan.assets.map((a) => a.rel).sort(), [
      'Snapmaker/Snapmaker U1_bed.stl',
      'Snapmaker/Snapmaker U1_cover.png',
      'Snapmaker/Snapmaker U1_texture.svg',
    ]);
    for (const a of plan.assets) assert.ok(fs.statSync(a.from).size > 0, a.from);
    // Mọi profile đã làm phẳng: không còn inherits, đúng loại
    for (const f of plan.files) {
      if (f.json.type === 'machine_model') continue;
      assert.equal(f.json.inherits, '', f.rel);
      assert.equal(f.json.from, 'system', f.rel);
    }
    assert.match(String(plan.index.description), /e20db290c41acd72df61a58591706f24c2b05640/);
  });

  it('bundle lạ → lỗi', () => {
    assert.throws(() => planBundle('Bambu'), /Không có bundle/);
  });
});
