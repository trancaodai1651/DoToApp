/**
 * Bố cục file trong gói 3MF của BambuStudio.
 * Nguồn: bambulab/BambuStudio tag v02.09.02.62 (commit 23a33758933e712c6041e1f8f135f7d6b50004aa),
 * src/libslic3r/Format/bbs_3mf.cpp — các hằng MODEL_FILE, BBS_PROJECT_CONFIG_FILE, BBS_MODEL_CONFIG_FILE,
 * SLICE_INFO_CONFIG_FILE, LAYER_CONFIG_RANGES_FILE, BBS_LAYER_HEIGHTS_PROFILE_FILE, CUSTOM_GCODE_PER_PRINT_Z_FILE,
 * PROJECT_EMBEDDED_*_PRESETS_FILE, THUMBNAIL_FILE, AUXILIARY_DIR...
 */
export const PATHS = {
  contentTypes: '[Content_Types].xml',
  rootRels: '_rels/.rels',
  model: '3D/3dmodel.model',
  modelRels: '3D/_rels/3dmodel.model.rels',
  projectSettings: 'Metadata/project_settings.config',
  modelSettings: 'Metadata/model_settings.config',
  modelSettingsRels: 'Metadata/_rels/model_settings.config.rels',
  sliceInfo: 'Metadata/slice_info.config',
  printProfile: 'Metadata/print_profile.config',
  filamentSequence: 'Metadata/filament_sequence.json',
  layerHeightsProfile: 'Metadata/layer_heights_profile.txt',
  layerConfigRanges: 'Metadata/layer_config_ranges.xml',
  customGcodePerLayer: 'Metadata/custom_gcode_per_layer.xml',
  cutInformation: 'Metadata/cut_information.xml',
  brimEarPoints: 'Metadata/brim_ear_points.txt',
  defaultThumbnail: 'Metadata/plate_1.png',
  conversionInfo: 'Metadata/doto_conversion.json',
  plateGcode: /^Metadata\/plate_\d+\.gcode$/,
  plateGcodeMd5: /^Metadata\/plate_\d+\.gcode\.md5$/,
  embeddedMachinePreset: /^Metadata\/machine_settings_\d+\.config$/,
  embeddedProcessPreset: /^Metadata\/(process_settings|print_setting)_\d+\.config$/,
  embeddedFilamentPreset: /^Metadata\/filament_settings_\d+\.config$/,
} as const;

/** Các entry đã biết (không tính là "unknown"). Entry không khớp vẫn được giữ nguyên khi ghi. */
export const KNOWN_ENTRY_PATTERNS: RegExp[] = [
  /^\[Content_Types\]\.xml$/,
  /^_rels\/\.rels$/,
  /^3D\/3dmodel\.model$/,
  /^3D\/_rels\/3dmodel\.model\.rels$/,
  /^3D\/Objects\/[^/]+\.model$/,
  /^Metadata\/(project_settings|model_settings|slice_info|print_profile)\.config$/,
  /^Metadata\/_rels\/model_settings\.config\.rels$/,
  /^Metadata\/(filament_sequence|assembly_tree|assembly_step|assembly_model)\.json$/,
  /^Metadata\/(layer_heights_profile|brim_ear_points)\.txt$/,
  /^Metadata\/(layer_config_ranges|custom_gcode_per_layer|cut_information)\.xml$/,
  /^Metadata\/plate_\d+\.gcode(\.md5)?$/,
  /^Metadata\/plate_\d+\.json$/,
  /^Metadata\/(plate|plate_no_light|top|pick)_\d+(_small)?\.png$/,
  /^Metadata\/bbl_thumbnail\.png$/,
  /^Metadata\/(machine_settings|process_settings|print_setting|filament_settings)_\d+\.config$/,
  /^Metadata\/calib.*\.json$/,
  /^Metadata\/doto_conversion\.json$/,
  /^Metadata\/[^/]+\.(png|jpe?g)$/,
  /^Auxiliaries\//,
];
