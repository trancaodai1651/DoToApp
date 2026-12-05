import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { builtinPresets, PresetError, PresetStore, validatePresetValues } from './presets';

describe('thư viện preset', () => {
  it('7 preset dựng sẵn cho mỗi máy, đều "chưa hiệu chuẩn" và nằm trong giới hạn có nguồn', () => {
    for (const target of ['flashforge_creator_5', 'flashforge_creator_5_pro'] as const) {
      const list = builtinPresets(target);
      assert.deepEqual(
        list.map((p) => p.name),
        ['PLA Standard', 'PLA Fast', 'PETG Pro', 'PETG Decor', 'PETG Kỹ thuật', 'ABS', 'TPU']
      );
      for (const p of list) {
        assert.equal(p.calibrated, false);
        assert.deepEqual(validatePresetValues(p), [], p.name);
        assert.ok(p.limits.nozzle_temperature.source?.file.includes('resources/profiles/'), p.name);
      }
    }
  });

  it('giá trị lấy từ profile Flashforge', () => {
    const [pla, plaFast, petg, decor, kt, abs, tpu] = builtinPresets('flashforge_creator_5');
    assert.equal(pla.values.nozzle_temperature, 210);
    assert.equal(plaFast.values.filament_max_volumetric_speed, 21);
    assert.equal(plaFast.values.layer_height, 0.24);
    assert.equal(petg.values.nozzle_temperature, 255);
    assert.equal(decor.values.layer_height, 0.12);
    assert.equal(kt.values.wall_loops, 4);
    assert.equal(abs.values.nozzle_temperature, 270);
    assert.ok(abs.notes.some((n) => n.includes('support_chamber_temp_control = 0')));
    assert.equal(tpu.values.filament_max_volumetric_speed, 3.2);
  });

  it('CRUD + từ chối giá trị ngoài giới hạn', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doto-presets-'));
    try {
      const store = new PresetStore(dir);
      const created = store.create({
        name: 'PLA của tôi',
        targetId: 'flashforge_creator_5',
        baseFilamentProfile: 'Flashforge PLA Basic @FF C5',
        values: { nozzle_temperature: 215, layer_height: 0.16 },
      });
      assert.equal(created.calibrated, false);
      assert.ok(store.list('flashforge_creator_5').some((p) => p.id === created.id));
      const updated = store.update(created.id, { name: 'PLA 2', values: { nozzle_temperature: 220 } });
      assert.equal(updated.name, 'PLA 2');
      assert.throws(() => store.update(created.id, { values: { nozzle_temperature: 300 } }), PresetError);
      assert.throws(() => store.create({ name: 'x', targetId: 'flashforge_creator_5', baseFilamentProfile: 'Bambu PLA Basic @BBL X1C' }), PresetError);
      // sửa preset dựng sẵn rồi khôi phục
      const builtinId = 'builtin-flashforge_creator_5-pla-standard';
      store.update(builtinId, { values: { nozzle_temperature: 205 } });
      assert.equal(store.get(builtinId)?.values.nozzle_temperature, 205);
      store.remove(builtinId);
      assert.equal(store.get(builtinId)?.values.nozzle_temperature, 210);
      store.remove(created.id);
      assert.equal(store.get(created.id), null);
      assert.throws(() => store.remove('../../etc'), PresetError);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
