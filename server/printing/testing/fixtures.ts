import { zipSync, type Zippable } from 'fflate';

/**
 * Sinh fixture 3MF hợp lệ (và độc hại) bằng code cho test — không dùng file mẫu bên ngoài.
 * Bố cục theo BambuStudio v02.09.02.62 (bbs_3mf.cpp): mesh nằm ở 3D/Objects/object_N.model,
 * 3D/3dmodel.model tham chiếu qua component p:path, thiết lập ở Metadata/*.config.
 *
 * Thông số máy nguồn (printable_area/printable_height/printer_model) lấy từ profile BBL tại
 * bambulab/BambuStudio@23a33758 (resources/profiles/BBL/machine/Bambu Lab A1 0.4 nozzle.json,
 * Bambu Lab P1S 0.4 nozzle.json, Bambu Lab X1 Carbon 0.4 nozzle.json + fdm_bbl_3dp_001_common.json,
 * fdm_machine_common.json). Các giá trị process/filament khác chỉ là DỮ LIỆU ĐẦU VÀO TEST,
 * không khẳng định là mặc định của Bambu.
 */

export type SourceMachine = 'A1' | 'P1S' | 'X1C';

export const SOURCE_MACHINES: Record<SourceMachine, { printer_model: string; printer_settings_id: string; printable_area: string[]; printable_height: string }> = {
  A1: {
    printer_model: 'Bambu Lab A1',
    printer_settings_id: 'Bambu Lab A1 0.4 nozzle',
    printable_area: ['0x0', '256x0', '256x256', '0x256'],
    printable_height: '256',
  },
  P1S: {
    printer_model: 'Bambu Lab P1S',
    printer_settings_id: 'Bambu Lab P1S 0.4 nozzle',
    printable_area: ['0x0', '256x0', '256x256', '0x256'],
    printable_height: '250',
  },
  X1C: {
    printer_model: 'Bambu Lab X1 Carbon',
    printer_settings_id: 'Bambu Lab X1 Carbon 0.4 nozzle',
    printable_area: ['0x0', '256x0', '256x256', '0x256'],
    printable_height: '250',
  },
};

export interface FixtureFilament {
  color: string;
  type: string;
}

export interface FixtureVolume {
  name: string;
  subtype?: 'normal_part' | 'modifier_part' | 'negative_part' | 'support_enforcer' | 'support_blocker';
  size?: [number, number, number];
  offset?: [number, number, number];
  extruder?: number;
  paint?: { color?: boolean; support?: boolean; seam?: boolean };
  settings?: Record<string, string>;
}

export interface FixtureObject {
  name: string;
  position: [number, number, number];
  rotationZDeg?: number;
  scale?: number;
  extruder?: number;
  plate?: number;
  volumes?: FixtureVolume[];
  settings?: Record<string, string>;
  layerRanges?: { minZ: number; maxZ: number; settings: Record<string, string> }[];
  variableLayerHeight?: boolean;
}

export interface FixtureOptions {
  application?: string | null;
  machine?: SourceMachine;
  filaments?: FixtureFilament[];
  objects?: FixtureObject[];
  plates?: number;
  gcodePlates?: number[];
  projectSettings?: boolean;
  extraSettings?: Record<string, string | string[]>;
  extraEntries?: Record<string, string>;
  thumbnails?: boolean;
  /** Mesh nhúng trực tiếp trong 3dmodel.model (3MF chuẩn) */
  inlineMeshes?: boolean;
}

function cubeMesh(size: [number, number, number], offset: [number, number, number] = [0, 0, 0]) {
  const [sx, sy, sz] = size;
  const [ox, oy, oz] = offset;
  const v: [number, number, number][] = [
    [0, 0, 0], [sx, 0, 0], [sx, sy, 0], [0, sy, 0],
    [0, 0, sz], [sx, 0, sz], [sx, sy, sz], [0, sy, sz],
  ].map(([x, y, z]) => [x + ox, y + oy, z + oz] as [number, number, number]);
  const t: [number, number, number][] = [
    [0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7],
    [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5],
    [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7],
  ];
  return { v, t };
}

function meshXml(size: [number, number, number], offset: [number, number, number] | undefined, paint: FixtureVolume['paint']) {
  const { v, t } = cubeMesh(size, offset);
  const verts = v.map(([x, y, z]) => `     <vertex x="${x}" y="${y}" z="${z}"/>`).join('\n');
  const tris = t
    .map(([a, b, c], i) => {
      const attrs: string[] = [];
      // Chuỗi sơn mẫu (định dạng TriangleSelector hex của BambuStudio); chỉ dùng để phát hiện có/không.
      if (paint?.color && i % 2 === 0) attrs.push('paint_color="8"');
      if (paint?.support && i < 2) attrs.push('paint_supports="4"');
      if (paint?.seam && i >= 10) attrs.push('paint_seam="8"');
      return `     <triangle v1="${a}" v2="${b}" v3="${c}"${attrs.length ? ` ${attrs.join(' ')}` : ''}/>`;
    })
    .join('\n');
  return `   <mesh>\n    <vertices>\n${verts}\n    </vertices>\n    <triangles>\n${tris}\n    </triangles>\n   </mesh>`;
}

export function transformString(position: [number, number, number], rotationZDeg = 0, scale = 1): string {
  const r = (rotationZDeg * Math.PI) / 180;
  const c = Math.cos(r) * scale;
  const s = Math.sin(r) * scale;
  const fmt = (n: number) => String(Math.round(n * 1e9) / 1e9);
  return [c, s, 0, -s, c, 0, 0, 0, scale, ...position].map(fmt).join(' ');
}

const NS = 'http://schemas.microsoft.com/3dmanufacturing/core/2015/02';
const NS_P = 'http://schemas.microsoft.com/3dmanufacturing/production/2015/06';

export function sourceProjectSettings(machine: SourceMachine, filaments: FixtureFilament[]): Record<string, string | string[]> {
  const m = SOURCE_MACHINES[machine];
  const n = filaments.length;
  const rep = (v: string) => Array.from({ length: n }, () => v);
  const tempFor = (t: string) => (t.startsWith('PETG') ? '255' : t.startsWith('ABS') ? '260' : t.startsWith('TPU') ? '230' : '220');
  return {
    from: 'project',
    name: 'project_settings',
    version: '02.09.02.62',
    printer_model: m.printer_model,
    printer_settings_id: m.printer_settings_id,
    print_settings_id: '0.20mm Standard @BBL test',
    printable_area: m.printable_area,
    printable_height: m.printable_height,
    nozzle_diameter: ['0.4'],
    machine_start_gcode: ';test start gcode',
    machine_end_gcode: ';test end gcode',
    gcode_flavor: 'marlin',
    layer_height: '0.2',
    initial_layer_print_height: '0.2',
    wall_loops: '2',
    top_shell_layers: '5',
    bottom_shell_layers: '3',
    sparse_infill_density: '15%',
    sparse_infill_pattern: 'grid',
    seam_position: 'aligned',
    enable_support: '0',
    support_type: 'normal(auto)',
    brim_type: 'auto_brim',
    outer_wall_speed: '200',
    inner_wall_speed: '300',
    travel_speed: '700',
    default_acceleration: '10000',
    travel_acceleration: '25000',
    outer_wall_acceleration: '5000',
    filament_colour: filaments.map((f) => f.color),
    filament_type: filaments.map((f) => f.type),
    filament_settings_id: filaments.map((f) => `Bambu ${f.type} Test @BBL`),
    filament_vendor: rep('Bambu Lab'),
    nozzle_temperature: filaments.map((f) => tempFor(f.type)),
    nozzle_temperature_initial_layer: filaments.map((f) => tempFor(f.type)),
    filament_max_volumetric_speed: rep('25'),
    filament_flow_ratio: rep('0.98'),
    hot_plate_temp: filaments.map((f) => (f.type.startsWith('PETG') ? '70' : '55')),
    flush_volumes_matrix: Array.from({ length: n * n }, (_, i) => (i % (n + 1) === 0 ? '0' : '280')),
    scan_first_layer: '0',
    timelapse_type: '0',
    enable_wrapping_detection: '0',
    ams_filament_load_time_ams: '30',
    doto_unknown_future_key: 'x',
  };
}

export function build3mf(options: FixtureOptions = {}): Uint8Array {
  const filaments = options.filaments ?? [{ color: '#FFFFFF', type: 'PLA' }];
  const objects = options.objects ?? [{ name: 'Cube', position: [128, 128, 0] as [number, number, number] }];
  const plates = options.plates ?? Math.max(1, ...objects.map((o) => o.plate ?? 1));
  const application = options.application === undefined ? 'BambuStudio-02.09.02.62' : options.application;
  const enc = new TextEncoder();
  const files: Zippable = {};
  const put = (name: string, text: string) => {
    files[name] = enc.encode(text);
  };

  put(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n <Default Extension="png" ContentType="image/png"/>\n <Default Extension="gcode" ContentType="text/x.gcode"/>\n</Types>\n'
  );
  put(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n</Relationships>\n'
  );

  const resources: string[] = [];
  const build: string[] = [];
  const subModels: string[] = [];
  const msObjects: string[] = [];
  let nextId = 1;
  objects.forEach((obj, objIndex) => {
    const volumes = obj.volumes ?? [{ name: obj.name, size: [20, 20, 20] as [number, number, number] }];
    const subIds: number[] = [];
    const subObjects: string[] = [];
    for (const vol of volumes) {
      const id = nextId++;
      subIds.push(id);
      subObjects.push(`  <object id="${id}" type="model">\n${meshXml(vol.size ?? [20, 20, 20], vol.offset, vol.paint)}\n  </object>`);
    }
    const parentId = nextId++;
    const transform = transformString(obj.position, obj.rotationZDeg, obj.scale);
    if (options.inlineMeshes) {
      resources.push(...subObjects);
      resources.push(
        `  <object id="${parentId}" type="model">\n   <components>\n${subIds.map((id) => `    <component objectid="${id}"/>`).join('\n')}\n   </components>\n  </object>`
      );
    } else {
      const path = `/3D/Objects/object_${objIndex + 1}.model`;
      subModels.push(path);
      put(
        path.slice(1),
        `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="${NS}" xmlns:p="${NS_P}" requiredextensions="p">\n <resources>\n${subObjects.join('\n')}\n </resources>\n <build/>\n</model>\n`
      );
      resources.push(
        `  <object id="${parentId}" p:UUID="0000000${objIndex + 1}-61cb-4c03-9d28-80fed5dfa1dc" type="model">\n   <components>\n${subIds
          .map((id) => `    <component p:path="${path}" objectid="${id}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>`)
          .join('\n')}\n   </components>\n  </object>`
      );
    }
    build.push(`  <item objectid="${parentId}" transform="${transform}" printable="1"/>`);

    const parts = volumes
      .map((vol, i) => {
        const meta = [
          `      <metadata key="name" value="${vol.name}"/>`,
          '      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>',
          ...(vol.extruder ? [`      <metadata key="extruder" value="${vol.extruder}"/>`] : []),
          ...Object.entries(vol.settings ?? {}).map(([k, v]) => `      <metadata key="${k}" value="${v}"/>`),
        ];
        return `    <part id="${subIds[i]}" subtype="${vol.subtype ?? 'normal_part'}">\n${meta.join('\n')}\n      <mesh_stat face_count="12" edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/>\n    </part>`;
      })
      .join('\n');
    msObjects.push(
      `  <object id="${parentId}">\n    <metadata key="name" value="${obj.name}"/>\n    <metadata key="extruder" value="${obj.extruder ?? 1}"/>\n${Object.entries(
        obj.settings ?? {}
      )
        .map(([k, v]) => `    <metadata key="${k}" value="${v}"/>\n`)
        .join('')}${parts}\n  </object>`
    );
    (obj as FixtureObject & { __id?: number }).__id = parentId;
  });

  put(
    '3D/3dmodel.model',
    `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="${NS}" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="${NS_P}" requiredextensions="p">\n${
      application ? ` <metadata name="Application">${application}</metadata>\n` : ''
    } <metadata name="BambuStudio:3mfVersion">1</metadata>\n <metadata name="Title">Fixture</metadata>\n <resources>\n${resources.join('\n')}\n </resources>\n <build>\n${build.join('\n')}\n </build>\n</model>\n`
  );
  if (!options.inlineMeshes && subModels.length > 0) {
    put(
      '3D/_rels/3dmodel.model.rels',
      `<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n${subModels
        .map((p, i) => ` <Relationship Target="${p}" Id="rel-${i + 1}" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>`)
        .join('\n')}\n</Relationships>\n`
    );
  }

  if (options.projectSettings !== false && !options.inlineMeshes) {
    const ps = { ...sourceProjectSettings(options.machine ?? 'A1', filaments), ...(options.extraSettings ?? {}) };
    put('Metadata/project_settings.config', `${JSON.stringify(ps, null, 4)}\n`);

    const plateXml: string[] = [];
    for (let p = 1; p <= plates; p += 1) {
      const instances = objects
        .filter((o) => (o.plate ?? 1) === p)
        .map(
          (o) =>
            `    <model_instance>\n      <metadata key="object_id" value="${(o as FixtureObject & { __id?: number }).__id}"/>\n      <metadata key="instance_id" value="0"/>\n      <metadata key="identify_id" value="${100 + p}"/>\n    </model_instance>`
        )
        .join('\n');
      const gcode = options.gcodePlates?.includes(p) ? `Metadata/plate_${p}.gcode` : '';
      plateXml.push(
        `  <plate>\n    <metadata key="plater_id" value="${p}"/>\n    <metadata key="plater_name" value=""/>\n    <metadata key="locked" value="false"/>\n    <metadata key="thumbnail_file" value="Metadata/plate_${p}.png"/>\n    <metadata key="gcode_file" value="${gcode}"/>\n${instances}\n  </plate>`
      );
    }
    put(
      'Metadata/model_settings.config',
      `<?xml version="1.0" encoding="UTF-8"?>\n<config>\n${msObjects.join('\n')}\n${plateXml.join('\n')}\n</config>\n`
    );

    const ranges = objects
      .filter((o) => o.layerRanges && o.layerRanges.length > 0)
      .map(
        (o) =>
          ` <object id="${(o as FixtureObject & { __id?: number }).__id}">\n${(o.layerRanges ?? [])
            .map(
              (r) =>
                `  <range min_z="${r.minZ}" max_z="${r.maxZ}">\n${Object.entries(r.settings)
                  .map(([k, v]) => `   <option opt_key="${k}">${v}</option>`)
                  .join('\n')}\n  </range>`
            )
            .join('\n')}\n </object>`
      );
    if (ranges.length > 0) put('Metadata/layer_config_ranges.xml', `<?xml version="1.0" encoding="utf-8"?>\n<objects>\n${ranges.join('\n')}\n</objects>\n`);
    const vlh = objects.filter((o) => o.variableLayerHeight);
    if (vlh.length > 0) {
      put(
        'Metadata/layer_heights_profile.txt',
        vlh.map((o) => `object_id=${(o as FixtureObject & { __id?: number }).__id}|0;0.2;10;0.12;20;0.2`).join('\n') + '\n'
      );
    }
  }

  if (options.thumbnails !== false && !options.inlineMeshes) {
    // PNG 1x1 hợp lệ
    const png = Uint8Array.from(
      Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
    );
    for (let p = 1; p <= plates; p += 1) files[`Metadata/plate_${p}.png`] = png;
  }

  for (const p of options.gcodePlates ?? []) {
    put(
      `Metadata/plate_${p}.gcode`,
      `; HEADER_BLOCK_START\n; generated by BambuStudio fixture\n; HEADER_BLOCK_END\nM104 S220\nG28\nG1 X10 Y10 Z0.2 F3000\nG1 X50 Y10 E2 F1500\nM104 S0\n`
    );
    put(`Metadata/plate_${p}.gcode.md5`, '00000000000000000000000000000000');
    files['Metadata/_rels/model_settings.config.rels'] = enc.encode(
      `<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n${(options.gcodePlates ?? [])
        .map((q) => ` <Relationship Target="/Metadata/plate_${q}.gcode" Id="rel-${q}" Type="http://schemas.bambulab.com/package/2021/gcode"/>`)
        .join('\n')}\n</Relationships>\n`
    );
    put(
      'Metadata/slice_info.config',
      `<?xml version="1.0" encoding="UTF-8"?>\n<config>\n  <header>\n    <header_item key="X-BBL-Client-Type" value="slicer"/>\n  </header>\n  <plate>\n    <metadata key="index" value="${p}"/>\n${filaments
        .map((f, i) => `    <filament id="${i + 1}" type="${f.type}" color="${f.color}" used_m="1.5" used_g="4.5"/>`)
        .join('\n')}\n  </plate>\n</config>\n`
    );
  }

  for (const [name, text] of Object.entries(options.extraEntries ?? {})) put(name, text);
  return zipSync(files);
}

// ---------------------------------------------------------------------------
// ZIP độc hại (tự ghi header để tạo dữ liệu mà fflate không cho tạo)
// ---------------------------------------------------------------------------

function u16(n: number) {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n);
  return b;
}
function u32(n: number) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0);
  return b;
}

/** Tạo ZIP thô với tên entry/kích thước khai báo tuỳ ý. */
export function rawZip(entries: { name: string; data: Buffer; method?: number; declaredSize?: number; flags?: number; crc?: number }[]): Uint8Array {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const method = e.method ?? 0;
    const flags = e.flags ?? 0;
    const crc = e.crc ?? 0;
    const usize = e.declaredSize ?? e.data.length;
    const local = Buffer.concat([
      u32(0x04034b50), u16(20), u16(flags), u16(method), u16(0), u16(0), u32(crc), u32(e.data.length), u32(usize), u16(name.length), u16(0), name, e.data,
    ]);
    const central = Buffer.concat([
      u32(0x02014b50), u16(20), u16(20), u16(flags), u16(method), u16(0), u16(0), u32(crc), u32(e.data.length), u32(usize), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name,
    ]);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.concat([u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(cd.length), u32(offset), u16(0)]);
  return new Uint8Array(Buffer.concat([...locals, cd, eocd]));
}
