import type { SettingClass } from '../../../shared/printing/types';
import { BAMBU_CONFIG_KEYS } from './bambuConfigKeys';

/**
 * Phân loại khoá cấu hình BambuStudio khi chuyển sang máy đích:
 *  A_portable   — ý đồ in (hình học lớp, tường, infill, support, seam…) mang sang được.
 *  B_calibrated — giá trị hiệu chuẩn theo máy/vật liệu (nhiệt độ, tốc độ, gia tốc, lưu lượng, PA, quạt, rút sợi):
 *                 chỉ là điểm xuất phát, luôn bị kẹp theo giới hạn máy đích.
 *  C_machine    — đặc thù máy (bàn in, G-code khởi động, giới hạn chuyển động, đầu phun…): thay bằng giá trị máy đích.
 *  D_unsupported— tính năng hệ sinh thái Bambu (AMS, phát hiện lỗi, timelapse, map nhiều nozzle…) hoặc khoá lạ:
 *                 không áp dụng cho máy đích, được liệt kê rõ ràng (không bỏ im lặng).
 * Tên khoá đối chiếu với danh sách khoá thật trong BambuStudio v02.09.02.62 (bambuConfigKeys.ts).
 */

const META_KEYS = new Set(['name', 'from', 'version', 'type', 'setting_id', 'instantiation', 'is_custom_defined']);

const C_EXACT = new Set([
  'printable_area',
  'printable_height',
  'bed_exclude_area',
  'bed_custom_model',
  'bed_custom_texture',
  'machine_start_gcode',
  'machine_end_gcode',
  'before_layer_change_gcode',
  'layer_change_gcode',
  'change_filament_gcode',
  'machine_pause_gcode',
  'template_custom_gcode',
  'time_lapse_gcode',
  'printing_by_object_gcode',
  'change_extrusion_role_gcode',
  'nozzle_diameter',
  'nozzle_type',
  'nozzle_volume',
  'nozzle_height',
  'nozzle_hrc',
  'extruder_offset',
  'extruder_colour',
  'extruder_type',
  'extruder_variant_list',
  'extruder_printable_area',
  'extruder_printable_height',
  'printer_model',
  'printer_variant',
  'printer_settings_id',
  'print_settings_id',
  'filament_settings_id',
  'printer_structure',
  'printer_technology',
  'printer_notes',
  'gcode_flavor',
  'host_type',
  'thumbnails',
  'thumbnails_format',
  'thumbnail_size',
  'use_relative_e_distances',
  'use_firmware_retraction',
  'silent_mode',
  'auxiliary_fan',
  'support_chamber_temp_control',
  'support_air_filtration',
  'best_object_pos',
  'default_print_profile',
  'default_filament_profile',
  'upward_compatible_machine',
  'retract_length_toolchange',
  'retract_restart_extra_toolchange',
  'single_extruder_multi_material',
  'wipe_tower_x',
  'wipe_tower_y',
  'wipe_tower_rotation_angle',
  'default_wipe_tower_pos',
  'machine_load_filament_time',
  'machine_unload_filament_time',
  'machine_tool_change_time',
  'machine_switch_extruder_time',
  'machine_hotend_change_time',
  'machine_prepare_compensation_time',
  'head_wrap_detect_zone',
  'z_offset',
  'inherits',
  'compatible_printers',
  'compatible_printers_condition',
  'compatible_prints',
  'compatible_prints_condition',
  'different_settings_to_system',
  'enable_prime_tower',
  'prime_tower_width',
  'prime_volume',
  'prime_tower_brim_width',
  'ooze_prevention',
  'standby_temperature_delta',
  'emit_machine_limits_to_gcode',
  'disable_m73',
  'bbl_use_printhost',
  'manual_filament_change',
  'purge_in_prime_tower',
  'enable_filament_ramming',
  'printer_extruder_id',
  'printer_extruder_variant',
  'print_extruder_id',
  'print_extruder_variant',
  'filament_extruder_variant',
  'filament_extruder_id',
  'printer_nozzle_diameter_mode',
  'process_nozzle_diameter_mode',
  'multi_nozzle_diameter_mode',
  'curr_bed_type',
  'default_bed_type',
]);

const C_PREFIX = ['machine_max_', 'machine_min_', 'extruder_clearance_', 'print_host', 'printhost_', 'cooling_tube_', 'parking_pos_', 'bed_mesh_'];

const D_EXACT = new Set([
  'extruder_ams_count',
  'default_ams_type',
  'enable_filament_dynamic_map',
  'filament_map',
  'filament_map_2',
  'filament_map_mode',
  'filament_nozzle_map',
  'filament_volume_map',
  'filament_diameter_map',
  'extruder_max_nozzle_count',
  'master_extruder_id',
  'physical_extruder_map',
  'nozzle_flush_dataset',
  'scan_first_layer',
  'spaghetti_detector',
  'timelapse_type',
  'enable_wrapping_detection',
  'wrapping_detection_layers',
  'wrapping_exclude_area',
  'wrapping_detection_gcode',
  'has_filament_switcher',
  'nozzle_volume_type',
  'default_nozzle_volume_type',
  'flush_volumes_matrix',
  'flush_volumes_vector',
  'flush_multiplier',
  'flush_multiplier_fast',
  'filament_flush_temp',
  'filament_flush_temp_fast',
  'filament_flush_volumetric_speed',
  'handle_hotend_as_extruder',
  'hotend_cooling_rate',
  'hotend_cooling_rate_on_rack',
  'hotend_heating_rate',
  'grab_length',
  'enable_pre_heating',
  'filament_pre_heating_enabled',
  'filament_preheat_temperature_delta',
  'ams_nozzle_idx',
  'bed_temperature_formula',
  'farthest_point_timelapse',
]);

const D_PREFIX = ['ams_', 'extruder_nozzle_', 'filament_dev_', 'counter_', 'hole_coef', 'hole_limit', 'circle_compensation', 'filament_mixed_'];

const B_EXACT = new Set([
  'nozzle_temperature',
  'nozzle_temperature_initial_layer',
  'nozzle_temperature_range_low',
  'nozzle_temperature_range_high',
  'chamber_temperatures',
  'temperature_vitrification',
  'filament_flow_ratio',
  'pressure_advance',
  'enable_pressure_advance',
  'filament_max_volumetric_speed',
  'filament_shrink',
  'filament_diameter',
  'initial_layer_flow_ratio',
  'print_flow_ratio',
  'top_solid_infill_flow_ratio',
  'bridge_flow',
  'elefant_foot_compensation',
  'xy_hole_compensation',
  'xy_contour_compensation',
  'retraction_length',
  'retraction_speed',
  'deretraction_speed',
  'retraction_minimum_travel',
  'retract_before_wipe',
  'retract_when_changing_layer',
  'retract_restart_extra',
  'retract_lift_above',
  'retract_lift_below',
  'retract_lift_enforce',
  'retraction_distances_when_cut',
  'long_retractions_when_cut',
  'enable_long_retraction_when_cut',
  'z_hop',
  'z_hop_types',
  'travel_slope',
  'wipe',
  'wipe_distance',
  'wipe_speed',
  'slow_down_for_layer_cooling',
  'slow_down_layer_time',
  'slow_down_min_speed',
  'fan_cooling_layer_time',
  'fan_max_speed',
  'fan_min_speed',
  'full_fan_speed_layer',
  'close_fan_the_first_x_layers',
  'overhang_fan_speed',
  'overhang_fan_threshold',
  'additional_cooling_fan_speed',
  'during_print_exhaust_fan_speed',
  'complete_print_exhaust_fan_speed',
  'activate_air_filtration',
  'reduce_fan_stop_start_freq',
  'max_volumetric_extrusion_rate_slope_positive',
  'max_volumetric_extrusion_rate_slope_negative',
]);

export function isPlateTempKey(key: string): boolean {
  return /_plate_temp(_initial_layer)?$/.test(key);
}

/** Khoá tốc độ chuyển động XY (mm/s) — không gồm quạt, tốc độ đùn E, hệ số. */
export function isMotionSpeedKey(key: string): boolean {
  if (!key.endsWith('_speed')) return false;
  if (key.includes('fan')) return false;
  if (key === 'filament_max_volumetric_speed') return false;
  if (key === 'retraction_speed' || key === 'deretraction_speed') return false;
  if (key.startsWith('filament_') || key.startsWith('machine_') || key.startsWith('slowdown_')) return false;
  if (key === 'slow_down_min_speed' || key === 'smooth_speed') return false;
  return true;
}

export function isAccelerationKey(key: string): boolean {
  return key.endsWith('_acceleration') && !key.startsWith('machine_');
}

export function isJerkKey(key: string): boolean {
  return key.endsWith('_jerk') && !key.startsWith('machine_');
}

export function classifySettingKey(key: string): { settingClass: SettingClass; knownBambuKey: boolean; reason: string } {
  const known = BAMBU_CONFIG_KEYS.has(key) || META_KEYS.has(key);
  if (META_KEYS.has(key)) return { settingClass: 'C_machine', knownBambuKey: true, reason: 'Khoá meta của preset' };
  if (C_EXACT.has(key) || C_PREFIX.some((p) => key.startsWith(p))) {
    return { settingClass: 'C_machine', knownBambuKey: known, reason: 'Đặc thù máy/preset — thay bằng giá trị máy đích' };
  }
  if (D_EXACT.has(key) || D_PREFIX.some((p) => key.startsWith(p))) {
    return { settingClass: 'D_unsupported', knownBambuKey: known, reason: 'Tính năng phần cứng/hệ sinh thái Bambu — không áp dụng cho máy đích' };
  }
  if (!known) {
    return { settingClass: 'D_unsupported', knownBambuKey: false, reason: 'Khoá không có trong BambuStudio v02.09.02.62 — không xác định' };
  }
  if (
    B_EXACT.has(key) ||
    isPlateTempKey(key) ||
    isMotionSpeedKey(key) ||
    isAccelerationKey(key) ||
    isJerkKey(key) ||
    key.startsWith('close_') ||
    key.startsWith('first_x_layer_') ||
    key === 'travel_speed_z'
  ) {
    return { settingClass: 'B_calibrated', knownBambuKey: true, reason: 'Giá trị hiệu chuẩn theo máy/vật liệu' };
  }
  return { settingClass: 'A_portable', knownBambuKey: true, reason: 'Thông số in mang sang được' };
}
