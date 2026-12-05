import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateGcode } from './validator';

const T = { targetId: 'flashforge_creator_5' as const };
const codes = (r: ReturnType<typeof validateGcode>) => r.issues.map((i) => i.code);

const GOOD = [
  'G90',
  'M83',
  'M140 S65',
  'M104 S210 T0',
  'M104 S255 T1',
  'T0',
  'M109 S210',
  'G28',
  'G1 Z0.2 F600',
  'G1 X10 Y10 F6000',
  'G1 X100 Y10 E5 F1500',
  'T1',
  'M109 S255',
  'G1 X100 Y100 E3',
  'T0',
  'G1 X10 Y100 E3',
  'M104 S0 T0',
  'M104 S0 T1',
].join('\n');

describe('kiểm tra G-code tĩnh', () => {
  it('file hợp lệ: chuỗi đổi đầu in T0→T1→T0, nằm trong vùng in', () => {
    const r = validateGcode(GOOD, T);
    assert.notEqual(r.status, 'fail', JSON.stringify(r.issues));
    assert.deepEqual(r.toolSequence, [0, 1, 0]);
    assert.equal(r.toolChangeCount, 3);
    assert.equal(r.maxNozzleTempSeen, 255);
    assert.equal(r.maxBedTempSeen, 65);
    assert.deepEqual(r.extrudingBounds?.max, [100, 100, 0.2]);
  });

  it('đầu in T4 không tồn tại → lỗi', () => {
    const r = validateGcode('T4\nM104 S200 T5', T);
    assert.equal(r.status, 'fail');
    assert.equal(codes(r).filter((c) => c === 'invalid_tool').length, 2);
  });

  it('đùn ngoài vùng in → lỗi; di chuyển ngoài vùng → cảnh báo', () => {
    const r = validateGcode('M104 S210\nM109 S210\nT0\nG1 X300 Y10 Z1\nG1 X10 Y10 Z0.2\nG1 X10 Y300 E2', T);
    assert.equal(r.status, 'fail');
    assert.ok(codes(r).includes('travel_out_of_bounds'));
    assert.ok(codes(r).includes('extrude_out_of_bounds'));
  });

  it('vượt chiều cao in', () => {
    const r = validateGcode('M109 S210\nT0\nG1 X10 Y10 Z257 E1', T);
    assert.ok(codes(r).includes('extrude_out_of_bounds'));
  });

  it('đùn khi đầu in chưa gia nhiệt → lỗi (mỗi đầu báo một lần)', () => {
    const r = validateGcode('M104 S210 T0\nT1\nG1 X10 Y10 Z0.2 E1\nG1 X20 Y10 E1', T);
    assert.equal(codes(r).filter((c) => c === 'cold_extrusion').length, 1);
  });

  it('lệnh nguy hiểm và lệnh lạ', () => {
    const r = validateGcode('M500\nSAVE_CONFIG\nM9999 S1\nFOO_MACRO', T);
    assert.equal(codes(r).filter((c) => c === 'dangerous_command').length, 2);
    assert.deepEqual(r.unknownCommands.sort(), ['FOO_MACRO', 'M9999']);
  });

  it('nhiệt độ: so với dải filament đã ghim (cảnh báo) và giới hạn người dùng (lỗi)', () => {
    const warn = validateGcode('M104 S290', T);
    assert.ok(codes(warn).includes('nozzle_temp_above_profiles'));
    assert.notEqual(warn.status, 'fail');
    const err = validateGcode('M104 S290\nM140 S120', { ...T, maxNozzleTemp: 280, maxBedTemp: 110 });
    assert.ok(codes(err).includes('nozzle_temp_limit'));
    assert.ok(codes(err).includes('bed_temp_limit'));
    assert.equal(err.status, 'fail');
  });

  it('nhiệt buồng in trên Creator 5 (không có điều khiển) → cảnh báo; Pro → không', () => {
    assert.ok(codes(validateGcode('M141 S50', T)).includes('chamber_unsupported'));
    assert.ok(!codes(validateGcode('M141 S50', { targetId: 'flashforge_creator_5_pro' })).includes('chamber_unsupported'));
  });

  it('toạ độ tương đối (G91) và E tuyệt đối (M82)', () => {
    const r = validateGcode('M109 S210\nT0\nG90\nM82\nG1 X250 Y250 Z0.2\nG91\nG1 X10 E1', T);
    assert.ok(codes(r).includes('extrude_out_of_bounds'));
  });
});

describe('kiểm tra G-code tĩnh — Snapmaker U1', () => {
  const U1 = { targetId: 'snapmaker_u1' as const };
  const U1_GCODE = [
    'PRINT_START',
    'SM_PRINT_AUTO_FEED EXTRUDER=0',
    'G90',
    'M83',
    'M140 S60',
    'M104 S220 T0',
    'M104 S255 T3',
    'T0',
    'M109 S220',
    'G1 Z0.2 F600',
    'G1 X20 Y20 F6000',
    'G1 X260 Y20 E5 F1500',
    'T3',
    'M109 S255',
    'SM_PRINT_PREEXTRUDE_FILAMENT INDEX=3',
    'G1 X260 Y260 E3',
    'PRINT_END',
  ].join('\n');

  it('macro có trong G-code mẫu của profile U1 không bị coi là lệnh lạ; T0–T3 hợp lệ', () => {
    const r = validateGcode(U1_GCODE, U1);
    assert.notEqual(r.status, 'fail', JSON.stringify(r.issues));
    assert.deepEqual(r.unknownCommands, []);
    assert.deepEqual(r.toolSequence, [0, 3]);
    assert.deepEqual(r.extrudingBounds?.max, [260, 260, 0.2]);
  });

  it('cùng macro trên Creator 5 → cảnh báo lệnh lạ (macro thuộc máy khác)', () => {
    const r = validateGcode('PRINT_START\nSM_PRINT_AUTO_FEED EXTRUDER=0', T);
    assert.ok(r.unknownCommands.includes('SM_PRINT_AUTO_FEED'));
  });

  it('U1: T4 không tồn tại; lệnh nguy hiểm vẫn bị chặn', () => {
    const r = validateGcode('T4\nSAVE_CONFIG', U1);
    assert.ok(codes(r).includes('invalid_tool'));
    assert.ok(codes(r).includes('dangerous_command'));
  });
});
