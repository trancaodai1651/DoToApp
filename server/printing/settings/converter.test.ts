import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sourceProjectSettings } from '../testing/fixtures';
import { classifySettingKey } from './classify';
import { buildTargetProjectSettings, buildUniversalPreset, compareSettings } from './converter';

const PLA = 'Flashforge PLA Basic @FF C5';
const PETG = 'Flashforge PETG Pro @FF C5';

describe('phân loại khoá cấu hình (tên khoá BambuStudio thật)', () => {
  const cases: [string, string][] = [
    ['layer_height', 'A_portable'],
    ['wall_loops', 'A_portable'],
    ['sparse_infill_density', 'A_portable'],
    ['seam_position', 'A_portable'],
    ['filament_colour', 'A_portable'],
    ['nozzle_temperature', 'B_calibrated'],
    ['outer_wall_speed', 'B_calibrated'],
    ['travel_acceleration', 'B_calibrated'],
    ['filament_max_volumetric_speed', 'B_calibrated'],
    ['pressure_advance', 'B_calibrated'],
    ['hot_plate_temp', 'B_calibrated'],
    ['printable_area', 'C_machine'],
    ['machine_start_gcode', 'C_machine'],
    ['machine_max_speed_x', 'C_machine'],
    ['nozzle_diameter', 'C_machine'],
    ['printer_model', 'C_machine'],
    ['ams_filament_load_time_ams', 'D_unsupported'],
    ['scan_first_layer', 'D_unsupported'],
    ['timelapse_type', 'D_unsupported'],
    ['flush_volumes_matrix', 'D_unsupported'],
    ['doto_unknown_future_key', 'D_unsupported'],
  ];
  for (const [key, cls] of cases) {
    it(`${key} → ${cls}`, () => {
      assert.equal(classifySettingKey(key).settingClass, cls);
    });
  }
  it('khoá lạ được đánh dấu không có trong BambuStudio', () => {
    assert.equal(classifySettingKey('doto_unknown_future_key').knownBambuKey, false);
    assert.equal(classifySettingKey('wall_loops').knownBambuKey, true);
  });
});

describe('so sánh & chuyển đổi thiết lập', () => {
  const source = sourceProjectSettings('A1', [
    { color: '#FF0000', type: 'PLA' },
    { color: '#00FF00', type: 'PETG' },
  ]);
  const ctx = { targetId: 'flashforge_creator_5' as const, filamentProfiles: [PLA, PETG] };

  it('C: thay bằng giá trị máy đích có nguồn', () => {
    const cmp = compareSettings(source, ctx);
    const row = cmp.rows.find((r) => r.key === 'printer_model');
    assert.equal(row?.target, 'Flashforge Creator 5');
    assert.equal(row?.status, 'replaced');
    assert.equal(row?.targetDefaultSource?.file, 'resources/profiles/Flashforge/machine/Flashforge Creator 5 0.4 nozzle.json');
    const gc = cmp.rows.find((r) => r.key === 'machine_start_gcode');
    assert.ok(String(gc?.target).startsWith(';start_gcode'));
  });

  it('B: kẹp tốc độ/gia tốc theo giới hạn máy', () => {
    const cmp = compareSettings(source, ctx);
    const travel = cmp.rows.find((r) => r.key === 'travel_speed');
    assert.equal(travel?.original, '700');
    assert.equal(travel?.target, '600');
    assert.equal(travel?.status, 'clamped');
    const acc = cmp.rows.find((r) => r.key === 'travel_acceleration');
    assert.equal(acc?.target, '20000');
    assert.equal(acc?.status, 'clamped');
  });

  it('B auto: nhiệt độ/lưu lượng lấy theo profile filament đích', () => {
    const cmp = compareSettings(source, ctx);
    assert.deepEqual(cmp.rows.find((r) => r.key === 'nozzle_temperature')?.target, ['210', '255']);
    assert.deepEqual(cmp.rows.find((r) => r.key === 'filament_max_volumetric_speed')?.target, ['18', '10']);
  });

  it('override bị kẹp theo dải nhiệt filament và layer height', () => {
    const cmp = compareSettings(source, {
      ...ctx,
      decisions: [
        { key: 'nozzle_temperature', action: 'override', value: ['250', '300'] },
        { key: 'layer_height', action: 'override', value: '0.4' },
        { key: 'filament_max_volumetric_speed', action: 'keep' },
      ],
    });
    const t = cmp.rows.find((r) => r.key === 'nozzle_temperature');
    assert.deepEqual(t?.target, ['240', '260']);
    assert.equal(t?.status, 'clamped');
    assert.equal(cmp.rows.find((r) => r.key === 'layer_height')?.target, '0.28');
    // giữ 25 mm³/s của nguồn → kẹp về 18 / 10 theo profile đích
    assert.deepEqual(cmp.rows.find((r) => r.key === 'filament_max_volumetric_speed')?.target, ['18', '10']);
  });

  it('A: giữ nguyên màu và thông số in', () => {
    const cmp = compareSettings(source, ctx);
    assert.deepEqual(cmp.rows.find((r) => r.key === 'filament_colour')?.target, ['#FF0000', '#00FF00']);
    assert.equal(cmp.rows.find((r) => r.key === 'wall_loops')?.status, 'kept');
  });

  it('D: không cho "keep", bị loại có lý do; khoá lạ được liệt kê', () => {
    const cmp = compareSettings(source, { ...ctx, decisions: [{ key: 'ams_filament_load_time_ams', action: 'keep' }] });
    const ams = cmp.rows.find((r) => r.key === 'ams_filament_load_time_ams');
    assert.equal(ams?.target, null);
    assert.equal(ams?.status, 'removed_unsupported');
    assert.ok(ams?.warning?.includes('Không thể giữ'));
    const unknown = cmp.rows.find((r) => r.key === 'doto_unknown_future_key');
    assert.equal(unknown?.status, 'removed_unsupported');
    assert.equal(unknown?.knownBambuKey, false);
  });

  it('project_settings đích không chứa khoá D/khoá lạ và có tên profile Flashforge', () => {
    const ps = buildTargetProjectSettings(compareSettings(source, ctx));
    assert.equal(ps.printer_settings_id, 'Flashforge Creator 5 0.4 nozzle');
    assert.equal(ps.print_settings_id, '0.20mm Standard @FF C5');
    assert.deepEqual(ps.filament_settings_id, [PLA, PETG]);
    assert.ok(!('ams_filament_load_time_ams' in ps));
    assert.ok(!('doto_unknown_future_key' in ps));
    assert.ok(!('machine_tool_change_time' in ps), 'khoá riêng Orca không ghi cho BambuStudio');
    assert.deepEqual(ps.printable_area, ['0x0', '256x0', '256x256', '0x256']);
  });

  it('preset phổ dụng có 5 tầng kế thừa, calibrated = false', () => {
    const cmp = compareSettings(source, ctx);
    const preset = buildUniversalPreset('test', cmp, ctx, [
      { tool: 0, nozzleTemperature: 210, standbyTemperature: 130 },
      { tool: 1, nozzleTemperature: 255, standbyTemperature: 175 },
    ]);
    assert.deepEqual(
      preset.layers.map((l) => l.level),
      ['printer', 'nozzle', 'filament', 'toolhead', 'quality']
    );
    assert.equal(preset.calibrated, false);
    assert.equal(preset.resolved['T1.standby_temperature'], '175');
    assert.deepEqual(preset.resolved.printable_area, ['0x0', '256x0', '256x256', '0x256']);
  });
});
