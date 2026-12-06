import { createHash } from 'node:crypto';

/**
 * Chuyển profile OrcaSlicer (Flashforge, Snapmaker) sang dạng BambuStudio v02.09.02.62 chạy được — CHỈ dùng khi
 * xuất cho DoTo Slicer (file --load-settings của CLI, vendor bundle). Thông số hiển thị trong DoToApp không đổi.
 *
 * Mỗi thay đổi được ghi lại (BambuAdaptation) với lý do; phát hiện bởi slicer-smoke trên CI (run 47506061318):
 *  1. Máy nhiều đầu: BambuStudio 2.x dùng mô hình "extruder variant" (H2D/P3C). Thiếu extruder_printable_height thì
 *     giá trị mặc định là [0] → mọi đường in bị coi là vượt chiều cao đầu in (lỗi -102). Thêm các khoá theo đầu in từ
 *     chính printable_area / printable_height chính thức (mỗi đầu thay đầu phủ toàn bàn in, như profile gốc khai báo).
 *  2. ooze_prevention + prime tower: BambuStudio từ chối ("Ooze prevention is currently not supported with the prime
 *     tower enabled", lỗi -51). Snapmaker U1 tự xả nhựa khi đổi đầu (SM_PRINT_PREEXTRUDE_FILAMENT) → giữ ooze
 *     prevention, tắt prime tower. Flashforge Creator 5 không có G-code đổi đầu riêng → giữ prime tower để mồi nhựa,
 *     tắt ooze prevention.
 *  3. G-code mẫu U1 viết bằng cú pháp riêng của OrcaSlicer (local, gán position[], temperature[], biến bed mesh
 *     thích ứng) — trình phân tích của BambuStudio không có (lỗi -100). Dịch tương đương; bản dịch chỉ áp khi nội dung
 *     gốc khớp đúng hash đã ghim, để cập nhật upstream không lặng lẽ dùng bản dịch cũ.
 */

export interface BambuAdaptation {
  key: string;
  change: string;
  reason: string;
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);

const asArray = (v: unknown): string[] | null => (Array.isArray(v) ? v.map(String) : null);
const repeat = <T>(n: number, v: T): T[] => Array.from({ length: n }, () => v);

/**
 * Danh sách khoá "theo variant đầu in" của BambuStudio v02.09.02.62 (src/libslic3r/PrintConfig.cpp:
 * print_options_with_variant, printer_options_with_variant_1/2). BambuStudio đọc nhiều khoá này bằng .values[i]
 * không kiểm biên — thiếu phần tử cho đầu 2–4 là đọc ngoài vùng nhớ (page heap + cdb, CI run 47602290668).
 */
// Giá trị = mặc định của BambuStudio (set_default_value trong PrintConfig.cpp). Khoá profile không khai báo thì
// BambuStudio vẫn dùng đúng giá trị này, nhưng chỉ 1 phần tử → điền đủ 1 giá trị/variant để không đọc ngoài vùng nhớ.
const PRINT_VARIANT_DEFAULTS: Record<string, string> = {
  initial_layer_speed: '30', initial_layer_infill_speed: '60', outer_wall_speed: '60', inner_wall_speed: '60',
  small_perimeter_speed: '50%', small_perimeter_threshold: '0', sparse_infill_speed: '100', internal_solid_infill_speed: '100',
  vertical_shell_speed: '80%', top_surface_speed: '100', enable_overhang_speed: '1', overhang_1_4_speed: '0',
  overhang_2_4_speed: '0', overhang_3_4_speed: '0', overhang_4_4_speed: '0', overhang_totally_speed: '10',
  enable_height_slowdown: '0', slowdown_start_height: '0', slowdown_start_speed: '1000', slowdown_start_acc: '100000',
  slowdown_end_height: '400', slowdown_end_speed: '1000', slowdown_end_acc: '100000', bridge_speed: '25',
  gap_infill_speed: '30', support_speed: '80', support_interface_speed: '80', travel_speed: '120', travel_speed_z: '0',
  default_acceleration: '500', travel_acceleration: '500', travel_short_distance_acceleration: '250',
  initial_layer_travel_acceleration: '500', initial_layer_acceleration: '300', outer_wall_acceleration: '500',
  inner_wall_acceleration: '0', sparse_infill_acceleration: '100%', top_surface_acceleration: '500',
  top_solid_infill_flow_ratio: '1',
};
const PRINTER_VARIANT_DEFAULTS: Record<string, string> = {
  nozzle_volume: '0', retraction_length: '0.8', z_hop: '0.4', retract_lift_above: '0', retract_lift_below: '0',
  z_hop_types: 'Spiral Lift', retraction_speed: '30', deretraction_speed: '0', retraction_minimum_travel: '2',
  retract_when_changing_layer: '0', wipe: '0', wipe_distance: '2', retract_before_wipe: '100%',
  retract_length_toolchange: '10', retract_restart_extra: '0', retract_restart_extra_toolchange: '0',
  long_retractions_when_cut: '0', retraction_distances_when_cut: '18', hotend_cooling_rate: '2',
  hotend_cooling_rate_on_rack: '2', hotend_heating_rate: '2', nozzle_flush_dataset: '0',
};
/** Mỗi variant 2 giá trị (thường / stealth). */
const PRINTER_VARIANT_PAIR_KEYS = [
  'machine_max_acceleration_x', 'machine_max_acceleration_y', 'machine_max_acceleration_z', 'machine_max_acceleration_e',
  'machine_max_acceleration_extruding', 'machine_max_acceleration_retracting', 'machine_max_acceleration_travel',
  'machine_max_speed_x', 'machine_max_speed_y', 'machine_max_speed_z', 'machine_max_speed_e', 'machine_max_jerk_x',
  'machine_max_jerk_y', 'machine_max_jerk_z', 'machine_max_jerk_e',
];

/**
 * Mọi khoá theo filament (Preset.cpp s_Preset_filament_options, dạng vector) với giá trị mặc định của BambuStudio
 * v02.09.02.62 (set_default_value trong PrintConfig.cpp; khoá override theo đầu in = "nil" như
 * resources/profiles/BBL/filament/fdm_filament_common.json). Khi profile không khai báo, BambuStudio vẫn dùng đúng giá trị
 * này, nhưng chỉ cho 1 filament: các filament 2–N bị đọc .values[filament_id] ngoài vùng nhớ (Print::_make_wipe_tower,
 * WipeTower::plan_toolchange — page heap + cdb, CI run 47602290668, 47617002292). Điền khoá còn thiếu = giữ nguyên hành vi.
 * Ngoại lệ (đã cân nhắc): filament_enable_overhang_speed = 0 (override tốc độ overhang theo filament tắt); filament_printable
 * tính theo số đầu in (xem adaptForBambuStudio).
 */
const FILAMENT_DEFAULTS: Record<string, string> = {
  default_filament_colour: '', required_nozzle_HRC: '0', filament_diameter: '1.75', volumetric_speed_coefficients: '',
  filament_type: 'PLA', filament_soluble: '0', filament_is_support: '0', filament_extruder_compatibility: '0',
  filament_scarf_seam_type: 'none', filament_scarf_height: '10%', filament_scarf_gap: '0', filament_scarf_length: '10',
  filament_max_volumetric_speed: '2', impact_strength_z: '0', filament_ramming_volumetric_speed: '-1',
  filament_ramming_volumetric_speed_nc: '-1', filament_adaptive_volumetric_speed: '0',
  filament_prime_tower_speed_factor_curve: '', filament_flow_ratio: '1', filament_density: '0',
  filament_adhesiveness_category: '0', filament_metal_stickiness: 'None', filament_cost: '0',
  filament_minimal_purge_on_wipe_tower: '15', nozzle_temperature: '200', nozzle_temperature_initial_layer: '200',
  cool_plate_temp: '35', eng_plate_temp: '45', hot_plate_temp: '45', textured_plate_temp: '45',
  cool_plate_temp_initial_layer: '35', eng_plate_temp_initial_layer: '45', hot_plate_temp_initial_layer: '45',
  textured_plate_temp_initial_layer: '45', supertack_plate_temp_initial_layer: '35', supertack_plate_temp: '35',
  effect_plate_temp_initial_layer: '45', effect_plate_temp: '45', circle_compensation_speed: '200',
  counter_coef_1: '0', counter_coef_2: '0.025', counter_coef_3: '-0.11', hole_coef_1: '0', hole_coef_2: '-0.025',
  hole_coef_3: '0.28', counter_limit_min: '-0.04', counter_limit_max: '0.05', hole_limit_min: '0.08',
  hole_limit_max: '0.25', diameter_limit: '50', temperature_vitrification: '100', reduce_fan_stop_start_freq: '0',
  slow_down_for_layer_cooling: '1', no_slow_down_for_cooling_on_outwalls: '0',
  cooling_slowdown_logic: 'uniform_cooling', cooling_perimeter_transition_distance: '10', fan_min_speed: '20',
  filament_ramming_travel_time: '0', filament_pre_cooling_temperature: '0', filament_ramming_travel_time_nc: '0',
  filament_pre_cooling_temperature_nc: '0', fan_max_speed: '100', enable_overhang_bridge_fan: '1',
  overhang_fan_speed: '100', ironing_fan_speed: '-1', pre_start_fan_time: '0', overhang_fan_threshold: '95%',
  overhang_threshold_participating_cooling: '95%', close_fan_the_first_x_layers: '1',
  first_x_layer_part_fan_speed: '0', close_additional_fan_first_x_layers: '1', close_optional_fan_first_x_layers: '1',
  first_x_layer_fan_speed: '0', first_x_layer_optional_fan_speed: '0', full_fan_speed_layer: '0',
  additional_fan_full_speed_layer: '0', optional_fan_full_speed_layer: '0', fan_cooling_layer_time: '60',
  slow_down_layer_time: '5', slow_down_min_speed: '10', filament_start_gcode: ' ', filament_end_gcode: ' ',
  activate_air_filtration: '0', during_print_exhaust_fan_speed: '60', complete_print_exhaust_fan_speed: '80',
  filament_retraction_length: 'nil', filament_z_hop: 'nil', filament_z_hop_types: 'nil',
  filament_retraction_speed: 'nil', filament_deretraction_speed: 'nil', filament_retract_length_nc: '10',
  filament_retract_length_toolchange: 'nil', filament_retract_restart_extra_toolchange: 'nil',
  filament_retract_restart_extra: 'nil', filament_retraction_minimum_travel: 'nil',
  filament_retract_when_changing_layer: 'nil', filament_wipe: 'nil', filament_retract_before_wipe: 'nil',
  filament_wipe_distance: 'nil', additional_cooling_fan_speed: '0', optional_cooling_fan_speed: '0',
  nozzle_temperature_range_low: '190', nozzle_temperature_range_high: '240',
  filament_extruder_variant: 'Direct Drive Standard', enable_pressure_advance: '0', pressure_advance: '0.02',
  chamber_temperatures: '0', fins_extrude_safe_temp: '0', filament_long_retractions_when_cut: 'nil',
  filament_retraction_distances_when_cut: 'nil', filament_shrink: '100%', filament_velocity_adaptation_factor: '1',
  filament_change_length: '10', filament_change_length_nc: '10', filament_idle_travel_cooling_enabled: '1',
  filament_prime_volume: '45', filament_prime_volume_nc: '60', filament_flush_volumetric_speed: '0',
  filament_flush_temp: '0', filament_flush_temp_fast: '0', long_retractions_when_ec: '0',
  retraction_distances_when_ec: '10', filament_enable_overhang_speed: '0', filament_bridge_speed: '25',
  filament_overhang_1_4_speed: '0', filament_overhang_2_4_speed: '0', filament_overhang_3_4_speed: '0',
  filament_overhang_4_4_speed: '0', filament_overhang_totally_speed: '10', override_process_overhang_speed: '0',
  filament_pre_heating_enabled: '1', filament_preheat_temperature_delta: '0', filament_cooling_before_tower: '10',
  filament_tower_interface_pre_extrusion_dist: '10', filament_tower_interface_pre_extrusion_length: '0',
  filament_tower_ironing_area: '4', filament_tower_interface_purge_volume: '20',
  filament_tower_interface_print_temp: '-1', min_temperature_when_ec: '-1',
  filament_dev_ams_drying_ams_limitations: '', filament_dev_ams_drying_temperature: '0',
  filament_dev_ams_drying_time: '0', filament_dev_ams_drying_heat_distortion_temperature: '0',
  filament_dev_chamber_drying_bed_temperature: '0', filament_dev_chamber_drying_time: '0',
  filament_dev_drying_softening_temperature: '0', filament_dev_drying_cooling_temperature: '0',
};

/** Kéo dài mảng (hoặc giá trị đơn) tới `len` phần tử bằng cách lặp phần tử cuối. */
function padTo(value: unknown, len: number): string[] | null {
  const arr = Array.isArray(value) ? value.map(String) : value === undefined || value === null ? null : [String(value)];
  if (!arr || arr.length === 0 || arr.length >= len) return null;
  return [...arr, ...repeat(len - arr.length, arr[arr.length - 1])];
}

/** Mỗi khoá theo variant có đủ `len` giá trị: kéo dài giá trị của profile, hoặc điền mặc định BambuStudio nếu thiếu. */
function fillVariantKeys(json: Record<string, unknown>, defaults: Record<string, string>, len: number, reason: string, out: BambuAdaptation[]): void {
  for (const [key, def] of Object.entries(defaults)) {
    if (json[key] === undefined) {
      json[key] = repeat(len, def);
      out.push({ key, change: `thêm ${len} × ${def} (mặc định BambuStudio, 1/variant)`, reason });
      continue;
    }
    const padded = padTo(json[key], len);
    if (padded) {
      json[key] = padded;
      out.push({ key, change: `kéo dài tới ${len} giá trị (1/variant)`, reason });
    }
  }
}

/** Thêm khoá đầu in theo mô hình variant của BambuStudio cho máy nhiều đầu (chỉ khi profile chưa có). */
function adaptMultiExtruderMachine(json: Record<string, unknown>, out: BambuAdaptation[]): void {
  const nozzles = asArray(json.nozzle_diameter);
  const n = nozzles?.length ?? 0;
  if (n < 2) return;
  const reason = 'BambuStudio cần khoá theo từng đầu in cho máy nhiều đầu; lấy từ thông số chính thức của profile';
  const set = (key: string, value: unknown, change: string) => {
    if (json[key] !== undefined) return;
    json[key] = value;
    out.push({ key, change, reason });
  };
  const area = asArray(json.printable_area);
  const height = json.printable_height;
  if (area) set('extruder_printable_area', repeat(n, area.join(',')), `${n} × printable_area`);
  if (height !== undefined) set('extruder_printable_height', repeat(n, String(height)), `${n} × printable_height (${String(height)} mm)`);
  set('extruder_type', repeat(n, 'Direct Drive'), `${n} × Direct Drive`);
  set('nozzle_volume_type', repeat(n, 'Standard'), `${n} × Standard`);
  set('default_nozzle_volume_type', repeat(n, 'Standard'), `${n} × Standard`);
  set('physical_extruder_map', Array.from({ length: n }, (_, i) => String(i)), 'đầu logic i = đầu vật lý i');
  // Mỗi đầu thay đầu có đúng 1 vòi phun. Mặc định của BambuStudio là [1] (một phần tử) → thuật toán nhóm vòi phun
  // (FilamentGroup) chỉ thấy 1 vòi cho 4 đầu và CLI crash khi slice nhiều đầu (CI run 47534480747, cả Windows/macOS).
  set('extruder_max_nozzle_count', repeat(n, '1'), `${n} × 1 vòi phun mỗi đầu`);
  set('extruder_nozzle_count', repeat(n, '1'), `${n} × 1 vòi phun mỗi đầu`);
  // BambuStudio chỉ tự đặt nhiệt đầu in mới sau khi đổi đầu với máy 1 đầu nhiều nhựa (GCode::set_extruder); với máy
  // nhiều đầu, việc gia nhiệt do change_filament_gcode đảm nhận (như H2D). OrcaSlicer tự gia nhiệt khi đổi đầu nên profile
  // Flashforge để trống → G-code BambuStudio đùn bằng T1–T3 khi chưa gia nhiệt (slicer-smoke, CI run 47566652551).
  const change = typeof json.change_filament_gcode === 'string' ? json.change_filament_gcode.trim() : '';
  if (!change) {
    json.change_filament_gcode = [
      '; DoToApp: gia nhiệt và chờ đầu in mới trước khi đổi đầu (BambuStudio không tự làm với máy nhiều đầu; OrcaSlicer có)',
      'M109 S{if layer_num < 1}{nozzle_temperature_initial_layer[next_extruder]}{else}{nozzle_temperature[next_extruder]}{endif} T{next_extruder}',
      'T{next_extruder}',
      '',
    ].join('\n');
    out.push({ key: 'change_filament_gcode', change: 'thêm: M109 S<nhiệt filament> T<đầu mới>, rồi T<đầu mới>', reason: 'BambuStudio không tự gia nhiệt đầu in mới khi đổi đầu ở máy nhiều đầu' });
  }
  // Các khoá theo đầu in khác mà profile H2D (fdm_bbl_3dp_002_common) khai báo đủ N phần tử: kéo dài theo số đầu.
  for (const key of ['grab_length', 'machine_min_extruding_rate', 'machine_min_travel_rate']) {
    const cur = asArray(json[key]);
    if (cur && cur.length >= n) continue;
    const value = repeat(n, cur?.[0] ?? '0');
    json[key] = value;
    out.push({ key, change: `${n} × ${value[0]}`, reason });
  }
  if (json.printer_extruder_id === undefined) {
    set('printer_extruder_id', Array.from({ length: n }, (_, i) => String(i + 1)), `1…${n}, mỗi đầu một variant`);
    set('printer_extruder_variant', repeat(n, 'Direct Drive Standard'), `${n} × Direct Drive Standard`);
    set('extruder_variant_list', repeat(n, 'Direct Drive Standard'), `${n} × Direct Drive Standard`);
  }
  // Mỗi khoá theo variant phải đủ phần tử cho mọi variant (printer_extruder_variant)
  const variants = asArray(json.printer_extruder_variant)?.length ?? n;
  fillVariantKeys(json, PRINTER_VARIANT_DEFAULTS, variants, reason, out);
  for (const key of PRINTER_VARIANT_PAIR_KEYS) {
    const cur = asArray(json[key]);
    if (!cur || cur.length >= variants * 2) continue;
    const pair = cur.length >= 2 ? cur.slice(0, 2) : [cur[0], cur[0]];
    json[key] = Array.from({ length: variants }, () => pair).flat();
    out.push({ key, change: `lặp cặp (thường, stealth) cho ${variants} variant`, reason });
  }
}

// --- Snapmaker U1: G-code mẫu dịch sang cú pháp BambuStudio --------------------------------------------------------

/** hash nội dung gốc (OrcaSlicer @ e20db29) → bản dịch. */
const U1_TEMPLATE_TRANSLATIONS: Record<string, { sourceSha: string; text: string }> = {
  change_filament_gcode: {
    sourceSha: '515a2e6b21430e3b',
    text: [
      ';===== date: 20260607 — DoToApp: dịch từ G-code đổi đầu OrcaSlicer của Snapmaker U1 sang cú pháp BambuStudio =====',
      '; Change Tool[previous_extruder] -> Tool[next_extruder] (layer [layer_num])',
      '; max_layer_z [max_layer_z]',
      '; Nâng Z tuyệt đối (BambuStudio đọc Z cuối của khối này để biết vị trí đầu in): +1.5 mm khi in theo lớp,',
      '; +2 mm khi in từng vật thể (giới hạn bởi max_print_height), như bản gốc.',
      'G1 Z{min(max_layer_z + (print_sequence == "by object" ? 2 : 1.5), max_print_height)} F600',
      'G90',
      '; Tốc độ đổi đầu tối đa 350 mm/s như bản gốc',
      'G1 F21000',
      '{if not (layer_num < 0 and next_extruder == initial_tool)}',
      '; [layer_num]',
      'M109 S{if layer_num == 0}{nozzle_temperature_initial_layer[next_extruder]}{else}{nozzle_temperature[next_extruder]}{endif} T{next_extruder}',
      '{endif}',
      'M400',
      'T{next_extruder}',
      '{if filament_type[next_extruder] == "PVA"}',
      'SET_VELOCITY_LIMIT ACCEL=3000',
      '{endif}',
      '{if previous_extruder != next_extruder and initial_extruder != next_extruder}',
      'SM_PRINT_PREEXTRUDE_FILAMENT INDEX={next_extruder}',
      '{endif}',
      'G90',
      '',
    ].join('\n'),
  },
  machine_end_gcode: {
    sourceSha: 'e6155b6a2b8e41a1',
    text: [
      ';===== date: 20260605 — DoToApp: dịch từ G-code kết thúc OrcaSlicer của Snapmaker U1 sang cú pháp BambuStudio =====',
      '; layer [layer_num]',
      '; max_layer_z [max_layer_z]',
      '; print_sequence [print_sequence]',
      '',
      '{if print_sequence == "by object"}',
      'G91',
      'G1 X2 Y2 Z1 F24000',
      'G90',
      'G1 Z{if max_layer_z < ((max_print_height - z_offset) - 2)}{z_offset + min(((max_layer_z - z_offset) + 2), max_print_height)}{else}{max_print_height}{endif} F600',
      '{endif}',
      '',
      'PRINT_END',
      'TIMELAPSE_STOP',
      '',
      '; Dòng siêu dữ liệu "filament_volume_type" của bản gốc dùng size() và biểu thức chỉ số lồng (OrcaSlicer) — bỏ.',
      '; DoTo Slicer khai báo mọi đầu phun là Standard.',
      '',
    ].join('\n'),
  },
};

/** Bỏ tham số bed mesh thích ứng (biến chỉ có ở OrcaSlicer) — máy dùng lưới đo toàn bàn mặc định của firmware. */
function adaptBedMeshLines(text: string): string {
  return text
    .split('\n')
    .map((line) => {
      if (!/^\s*BED_MESH_CALIBRATE\b/.test(line) || !/adaptive_bed_mesh|bed_mesh_algo|bed_mesh_probe_count/.test(line)) return line;
      const kept = line
        .replace(/\s+(mesh_min|mesh_max|ALGORITHM|PROBE_COUNT|ADAPTIVE|ADAPTIVE_MARGIN)=\S+/g, '')
        .replace(/\s+$/, '');
      return `${kept} ; DoToApp: bỏ tham số bed mesh thích ứng của OrcaSlicer (BambuStudio không có biến này)`;
    })
    .join('\n');
}

function adaptSnapmakerTemplates(json: Record<string, unknown>, out: BambuAdaptation[]): void {
  const reason = 'G-code mẫu dùng cú pháp chỉ OrcaSlicer có; dịch tương đương cho BambuStudio';
  for (const [key, tr] of Object.entries(U1_TEMPLATE_TRANSLATIONS)) {
    const original = json[key];
    if (typeof original !== 'string') continue;
    const got = sha(original).slice(0, tr.sourceSha.length);
    if (got !== tr.sourceSha) {
      throw new Error(`${key} của Snapmaker U1 khác bản đã dịch (hash ${got} ≠ ${tr.sourceSha}) — cần dịch lại cho BambuStudio`);
    }
    json[key] = tr.text;
    out.push({ key, change: `thay bằng bản dịch (gốc ${tr.sourceSha})`, reason });
  }
  const start = json.machine_start_gcode;
  if (typeof start === 'string') {
    const adapted = adaptBedMeshLines(start);
    if (adapted !== start) {
      json.machine_start_gcode = adapted;
      out.push({ key: 'machine_start_gcode', change: 'BED_MESH_CALIBRATE không dùng tham số thích ứng', reason });
    }
  }
}

/** Chỉnh process: BambuStudio không cho ooze prevention cùng prime tower; tắt tính năng chỉ BambuStudio có bị lỗi. */
function adaptProcess(json: Record<string, unknown>, vendor: string, extruders: number, out: BambuAdaptation[]): void {
  if (extruders > 1) {
    const reason = 'BambuStudio đọc tốc độ/gia tốc process theo variant đầu in; thiếu phần tử cho đầu 2–N là đọc ngoài vùng nhớ';
    if (json.print_extruder_id === undefined) {
      json.print_extruder_id = Array.from({ length: extruders }, (_, i) => String(i + 1));
      json.print_extruder_variant = repeat(extruders, 'Direct Drive Standard');
      out.push({ key: 'print_extruder_id', change: `1…${extruders}, mỗi đầu một variant (Direct Drive Standard)`, reason });
    }
    const variants = asArray(json.print_extruder_variant)?.length ?? extruders;
    fillVariantKeys(json, PRINT_VARIANT_DEFAULTS, variants, reason, out);
  }
  // detect_floating_vertical_shell chỉ có ở BambuStudio (mặc định bật; OrcaSlicer không có tính năng này nên profile
  // chính thức không khai báo). Đường đi của nó (FillFloatingConcentric::resplit_order_loops → EdgeGrid::Grid::
  // has_intersecting_edges) đọc ngoài vùng nhớ — page heap + cdb trên CI (run 47593621575) dừng đúng tại đó; đây là
  // nguyên nhân crash/hỏng heap ngẫu nhiên khi slice 4 đầu. Tắt khi profile không khai báo = đúng hành vi profile gốc.
  if (json.detect_floating_vertical_shell === undefined) {
    json.detect_floating_vertical_shell = '0';
    out.push({
      key: 'detect_floating_vertical_shell',
      change: 'mặc định 1 → 0',
      reason: 'Tính năng chỉ BambuStudio có (OrcaSlicer không có); đường xử lý đọc ngoài vùng nhớ gây crash khi slice nhiều vật thể',
    });
  }
  if (String(json.ooze_prevention) !== '1' || String(json.enable_prime_tower) !== '1') return;
  const reason = 'BambuStudio không hỗ trợ đồng thời ooze prevention và prime tower';
  if (vendor === 'Snapmaker') {
    json.enable_prime_tower = '0';
    out.push({ key: 'enable_prime_tower', change: '1 → 0 (giữ ooze prevention; U1 tự xả nhựa khi đổi đầu)', reason });
  } else {
    json.ooze_prevention = '0';
    out.push({ key: 'ooze_prevention', change: '1 → 0 (giữ prime tower để mồi nhựa sau khi đổi đầu)', reason });
  }
}

export function adaptForBambuStudio(
  json: Record<string, unknown>,
  kind: 'machine' | 'process' | 'filament',
  vendor: string,
  extruders = 1
): BambuAdaptation[] {
  const out: BambuAdaptation[] = [];
  if (kind === 'machine') {
    adaptMultiExtruderMachine(json, out);
    if (vendor === 'Snapmaker') adaptSnapmakerTemplates(json, out);
  } else if (kind === 'process') {
    adaptProcess(json, vendor, extruders, out);
  } else {
    // filament_printable là mặt nạ bit theo đầu in (bit i = in được ở đầu i+1); mặc định BambuStudio là 3 (chỉ
    // đầu 1–2, máy 2 đầu của Bambu) → máy 4 đầu bị CLI từ chối filament ở đầu 3–4 (return_code -68, CI run
    // 47609312902). Profile OrcaSlicer không giới hạn đầu in nào → bật đủ bit cho mọi đầu của máy tương thích.
    if (json.filament_printable === undefined) {
      const n = Math.max(2, extruders);
      const mask = String(2 ** n - 1);
      json.filament_printable = [mask];
      out.push({ key: 'filament_printable', change: `thêm ${mask} (in được ở cả ${n} đầu)`, reason: 'Mặc định BambuStudio (3) chỉ cho đầu 1–2; profile gốc không giới hạn đầu in' });
    }
    for (const [key, value] of Object.entries(FILAMENT_DEFAULTS)) {
      if (json[key] !== undefined) continue;
      json[key] = [value];
      out.push({ key, change: `thêm mặc định BambuStudio ${JSON.stringify(value)}`, reason: 'BambuStudio đọc khoá theo filament này không kiểm biên; profile OrcaSlicer không có' });
    }
  }
  return out;
}

/** Hash 16 ký tự hex dùng để ghim nội dung G-code gốc (xuất cho test). */
export const templateHash = sha;
