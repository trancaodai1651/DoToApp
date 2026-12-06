import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BAMBU_CONFIG_KEYS } from '../settings/bambuConfigKeys';
import { flattenProfile } from './export';
import { machineProfileName, processProfileName, PRINTER_TARGET_IDS, targetFilamentFor, targetNozzles } from './targets';

/**
 * Biến runtime mà BambuStudio v02.09.02.62 đặt cho G-code mẫu (đã đối chiếu mã nguồn: GCode.cpp / Print.cpp,
 * m_placeholder_parser.set / config.set_key_value). Không có trong danh sách khoá cấu hình.
 */
const RUNTIME_PLACEHOLDERS = new Set([
  'layer_num', 'layer_z', 'max_layer_z', 'previous_extruder', 'next_extruder', 'initial_extruder', 'initial_tool',
  'initial_no_support_extruder', 'total_layer_count', 'bed_temperature_initial_layer_single', 'max_print_height',
  'min_vitrification_temperature', 'first_layer_temperature', 'toolchange_z', 'z_after_toolchange',
  'z_offset', // GCode.cpp: m_placeholder_parser.set("z_offset", 0)
]);
/** Từ khoá của PlaceholderParser BambuStudio (keywords.add trong PlaceholderParser.cpp). */
const PARSER_KEYWORDS = new Set([
  'and', 'digits', 'zdigits', 'if', 'int', 'else', 'elsif', 'endif', 'false', 'min', 'max', 'random', 'filament_change',
  'round', 'floor', 'ceil', 'not', 'or', 'true',
]);
const GCODE_KEYS = ['machine_start_gcode', 'machine_end_gcode', 'change_filament_gcode', 'before_layer_change_gcode', 'layer_change_gcode', 'machine_pause_gcode'];

/** Tên biến dùng trong [..] và {..} (bỏ chuỗi trong ngoặc kép). */
function identifiers(text: string): string[] {
  const ids = new Set<string>();
  for (const m of text.matchAll(/\[([a-z_][a-z0-9_]*)\]/g)) ids.add(m[1]);
  for (const blk of text.matchAll(/\{([^{}]*)\}/g)) {
    for (const m of blk[1].replace(/"[^"]*"/g, '').matchAll(/\b([a-z_][a-z0-9_]*)\b/g)) ids.add(m[1]);
  }
  return [...ids];
}

describe('profile xuất cho BambuStudio (DoTo Slicer)', () => {
  for (const id of PRINTER_TARGET_IDS) {
    for (const nozzle of targetNozzles(id)) {
      it(`${id} ${nozzle} mm: G-code mẫu chỉ dùng biến BambuStudio có; không còn cú pháp riêng OrcaSlicer`, () => {
        const m = flattenProfile(machineProfileName(id, nozzle), 'machine', { from: 'system' }).json;
        for (const key of GCODE_KEYS) {
          const text = m[key];
          if (typeof text !== 'string') continue;
          const unknown = identifiers(text).filter((x) => !BAMBU_CONFIG_KEYS.has(x) && !RUNTIME_PLACEHOLDERS.has(x) && !PARSER_KEYWORDS.has(x));
          assert.deepEqual(unknown, [], `${key}: ${unknown.join(', ')}`);
          assert.doesNotMatch(text, /^\s*local\s/m, key);
          assert.doesNotMatch(text, /position\[\d\]\s*=/, key);
          assert.doesNotMatch(text, /(?<![a-z_])temperature\[/, key);
        }
      });
    }

    it(`${id}: máy nhiều đầu có đủ khoá theo đầu in cho BambuStudio`, () => {
      const m = flattenProfile(machineProfileName(id), 'machine', { from: 'system' }).json;
      const n = (m.nozzle_diameter as string[]).length;
      assert.equal(n, 4);
      assert.deepEqual(m.extruder_printable_height, Array(4).fill(String(m.printable_height)));
      assert.equal((m.extruder_printable_area as string[]).length, 4);
      assert.equal((m.extruder_type as string[]).length, 4);
      assert.equal((m.nozzle_volume_type as string[]).length, 4);
      // Thiếu → BambuStudio thấy 1 vòi phun cho 4 đầu và crash khi slice nhiều đầu
      assert.deepEqual(m.extruder_max_nozzle_count, ['1', '1', '1', '1']);
      assert.deepEqual(m.extruder_nozzle_count, ['1', '1', '1', '1']);
      for (const k of ['grab_length', 'machine_min_extruding_rate', 'machine_min_travel_rate']) {
        assert.equal((m[k] as string[]).length, 4, k);
      }
      const v = (m.printer_extruder_variant as string[]).length;
      for (const k of ['retraction_length', 'z_hop', 'retraction_speed', 'wipe_distance']) assert.equal((m[k] as string[]).length, v, `${id} ${k}`);
      for (const k of ['machine_max_speed_x', 'machine_max_acceleration_extruding', 'machine_max_jerk_e']) assert.equal((m[k] as string[]).length, 2 * v, `${id} ${k}`);
      const ids = new Set(m.printer_extruder_id as string[]);
      assert.deepEqual([...ids].sort(), ['1', '2', '3', '4']);
    });

    it(`${id}: process không bật đồng thời ooze prevention và prime tower; tắt detect_floating_vertical_shell`, () => {
      const p = flattenProfile(processProfileName(id), 'process', { from: 'system' });
      assert.ok(!(p.json.ooze_prevention === '1' && p.json.enable_prime_tower === '1'));
      // Đường xử lý của tính năng này trong BambuStudio đọc ngoài vùng nhớ (EdgeGrid) → crash khi slice 4 đầu
      assert.equal(p.json.detect_floating_vertical_shell, '0');
      const keys = p.adaptations.map((a) => a.key);
      assert.ok(keys.includes('detect_floating_vertical_shell'));
      assert.ok(keys.includes(p.json.enable_prime_tower === '0' ? 'enable_prime_tower' : 'ooze_prevention'));
      // Mọi khoá theo variant đủ phần tử cho mọi variant đầu in (BambuStudio đọc .values[variant] không kiểm biên)
      const variants = (p.json.print_extruder_variant as string[]).length;
      assert.ok(variants >= 4, `${id}: ${variants} variant`);
      assert.equal((p.json.print_extruder_id as string[]).length, variants);
      for (const k of ['outer_wall_speed', 'inner_wall_speed', 'bridge_speed', 'travel_speed', 'default_acceleration', 'enable_overhang_speed']) {
        assert.equal((p.json[k] as string[]).length, variants, `${id} ${k}`);
      }
    });
  }

  it('Flashforge: thêm G-code đổi đầu gia nhiệt đầu mới (profile gốc để trống)', () => {
    const m = flattenProfile(machineProfileName('flashforge_creator_5'), 'machine');
    const t = String(m.json.change_filament_gcode);
    assert.match(t, /^M109 S\{if layer_num < 1\}\{nozzle_temperature_initial_layer\[next_extruder\]\}\{else\}\{nozzle_temperature\[next_extruder\]\}\{endif\} T\{next_extruder\}$/m);
    assert.match(t, /^T\{next_extruder\}$/m);
    assert.ok(t.indexOf('M109') < t.indexOf('\nT{next_extruder}'), 'gia nhiệt trước khi đổi đầu');
    assert.ok(m.adaptations.some((a) => a.key === 'change_filament_gcode'));
  });

  it('filament: có các khoá BambuStudio đọc không kiểm biên (mặc định BambuStudio); tắt override overhang theo filament', () => {
    for (const id of PRINTER_TARGET_IDS) {
      const f = flattenProfile(targetFilamentFor(id, 'PLA') as string, 'filament').json;
      assert.deepEqual(f.filament_prime_volume, ['45'], id);
      assert.deepEqual(f.filament_prime_volume_nc, ['60'], id);
      assert.deepEqual(f.filament_printable, ['15'], id); // 4 đầu: bit 0–3
      assert.deepEqual(f.override_process_overhang_speed, ['0'], id);
      assert.deepEqual(f.filament_enable_overhang_speed, ['0'], id);
    }
  });

  it('Snapmaker U1: giữ ooze prevention, tắt prime tower; Flashforge: ngược lại', () => {
    const u1 = flattenProfile(processProfileName('snapmaker_u1'), 'process').json;
    assert.deepEqual([u1.ooze_prevention, u1.enable_prime_tower], ['1', '0']);
    const ff = flattenProfile(processProfileName('flashforge_creator_5'), 'process').json;
    assert.deepEqual([ff.ooze_prevention, ff.enable_prime_tower], ['0', '1']);
  });

  it('Snapmaker U1: G-code đổi đầu giữ các bước của bản gốc, nâng Z tuyệt đối', () => {
    const m = flattenProfile(machineProfileName('snapmaker_u1'), 'machine').json;
    const t = String(m.change_filament_gcode);
    assert.match(t, /^G1 Z\{min\(max_layer_z \+/m);
    assert.match(t, /M109 S\{if layer_num == 0\}\{nozzle_temperature_initial_layer\[next_extruder\]\}/);
    assert.match(t, /^T\{next_extruder\}$/m);
    assert.match(t, /SM_PRINT_PREEXTRUDE_FILAMENT INDEX=\{next_extruder\}/);
    assert.match(String(m.machine_start_gcode), /^BED_MESH_CALIBRATE Z_OFFSET=-0\.07 ;/m);
  });
});
