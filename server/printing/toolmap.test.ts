import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { FilamentInfo } from '../../shared/printing/types';
import { buildToolMap } from './toolmap';

const fil = (index: number, type: string, color: string): FilamentInfo => ({
  index,
  type,
  color,
  settingsId: null,
  vendor: null,
  usedGrams: null,
  usedMeters: null,
});

describe('ánh xạ đầu in T0–T3', () => {
  it('4 filament → T0..T3 theo thứ tự, nhiệt in/chờ có nguồn', () => {
    const m = buildToolMap(
      [fil(1, 'PLA', '#FF0000'), fil(2, 'PLA', '#00FF00'), fil(3, 'PETG', '#0000FF'), fil(4, 'TPU', '#000000')],
      { targetId: 'flashforge_creator_5_pro' }
    );
    assert.equal(m.status, 'ok');
    assert.equal(m.toolheadCount, 4);
    assert.deepEqual(
      m.assignments.map((a) => a.tool),
      [0, 1, 2, 3]
    );
    assert.equal(m.tools[2].targetFilamentProfile, 'Flashforge PETG Pro @FF C5P');
    assert.equal(m.tools[2].nozzleTemperature.value, 255);
    assert.equal(m.tools[2].standbyTemperature.value, 175);
    assert.equal(m.tools[2].standbyTemperature.source?.file, 'resources/profiles/Flashforge/process/0.20mm Standard @FF C5.json');
    assert.equal(m.tools[3].targetFilamentProfile, 'Flashforge TPU-95A @FF C5P');
  });

  it('> 4 filament: bắt buộc remap, không tự bỏ màu', () => {
    const five = [1, 2, 3, 4, 5].map((i) => fil(i, 'PLA', `#00000${i}`));
    const m = buildToolMap(five, { targetId: 'flashforge_creator_5' });
    assert.equal(m.status, 'needs_remap');
    assert.ok(m.errors[0].includes('5 filament'));
    assert.ok(m.assignments.every((a) => a.tool === -1));
  });

  it('remap có chủ đích: gộp màu được liệt kê', () => {
    const five = [1, 2, 3, 4, 5].map((i) => fil(i, 'PLA', `#00000${i}`));
    const m = buildToolMap(five, {
      targetId: 'flashforge_creator_5',
      assignments: [
        { sourceFilament: 1, tool: 0 },
        { sourceFilament: 2, tool: 1 },
        { sourceFilament: 3, tool: 2 },
        { sourceFilament: 4, tool: 3 },
        { sourceFilament: 5, tool: 3 },
      ],
    });
    assert.equal(m.status, 'ok');
    assert.deepEqual(m.mergedColors, [{ tool: 3, colors: ['#000004', '#000005'] }]);
  });

  it('remap thiếu filament hoặc đầu in T4 → lỗi', () => {
    const two = [fil(1, 'PLA', '#1'), fil(2, 'PLA', '#2')];
    const missing = buildToolMap(two, { targetId: 'flashforge_creator_5', assignments: [{ sourceFilament: 1, tool: 0 }] });
    assert.equal(missing.status, 'error');
    assert.ok(missing.errors.some((e) => e.includes('filament 2')));
    const bad = buildToolMap(two, {
      targetId: 'flashforge_creator_5',
      assignments: [
        { sourceFilament: 1, tool: 0 },
        { sourceFilament: 2, tool: 4 },
      ],
    });
    assert.equal(bad.status, 'error');
    assert.ok(bad.errors.some((e) => e.includes('T4')));
  });

  it('một đầu in nhận hai vật liệu → lỗi', () => {
    const m = buildToolMap([fil(1, 'PLA', '#1'), fil(2, 'PETG', '#2')], {
      targetId: 'flashforge_creator_5',
      assignments: [
        { sourceFilament: 1, tool: 0 },
        { sourceFilament: 2, tool: 0 },
      ],
    });
    assert.equal(m.status, 'error');
  });

  it('cảnh báo tương thích vật liệu (PLA + ABS trên Creator 5 không có buồng nhiệt)', () => {
    const m = buildToolMap([fil(1, 'PLA', '#1'), fil(2, 'ABS', '#2')], { targetId: 'flashforge_creator_5' });
    assert.equal(m.status, 'ok');
    assert.ok(m.warnings.some((w) => w.includes('nhiệt cao và thấp')));
    assert.ok(m.warnings.some((w) => w.includes('support_chamber_temp_control = 0')));
  });

  it('vật liệu không có profile → cần chọn thủ công', () => {
    const m = buildToolMap([fil(1, 'PVA', '#1')], { targetId: 'flashforge_creator_5' });
    assert.equal(m.tools[0].targetFilamentProfile, null);
    assert.ok(m.tools[0].warnings.some((w) => w.includes('chọn thủ công')));
  });
});
