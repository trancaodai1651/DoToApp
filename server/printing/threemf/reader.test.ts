import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { zipSync } from 'fflate';
import { build3mf } from '../testing/fixtures';
import { read3mf, ThreeMfError } from './reader';

const FOUR = [
  { color: '#FF0000', type: 'PLA' },
  { color: '#00FF00', type: 'PLA' },
  { color: '#0000FF', type: 'PLA' },
  { color: '#FFFFFF', type: 'PLA' },
];

describe('đọc 3MF — phân loại', () => {
  it('Bambu Studio project', () => {
    const { analysis } = read3mf(build3mf());
    assert.equal(analysis.kind, 'bambu_project');
    assert.equal(analysis.application, 'BambuStudio-02.09.02.62');
    assert.ok(analysis.projectSettingsPresent);
  });

  it('OrcaSlicer project', () => {
    const { analysis } = read3mf(build3mf({ application: 'OrcaSlicer-2.3.0' }));
    assert.equal(analysis.kind, 'orca_project');
  });

  it('3MF chuẩn (mesh nhúng, không có Metadata)', () => {
    const { analysis } = read3mf(build3mf({ application: null, inlineMeshes: true }));
    assert.equal(analysis.kind, 'standard_3mf');
    assert.equal(analysis.objects.length, 1);
    assert.equal(analysis.filaments.length, 0);
  });

  it('Sliced G-code 3MF', () => {
    const { analysis } = read3mf(build3mf({ gcodePlates: [1] }));
    assert.equal(analysis.kind, 'sliced_gcode_3mf');
    assert.deepEqual(analysis.gcodeEntries, ['Metadata/plate_1.gcode']);
    assert.equal(analysis.plates[0].gcodeFile, 'Metadata/plate_1.gcode');
    assert.equal(analysis.filaments[0].usedGrams, 4.5);
    assert.ok(analysis.warnings.some((w) => w.includes('slice lại')));
  });

  it('dự án không có Application nhưng có bố cục BambuStudio', () => {
    const { analysis } = read3mf(build3mf({ application: null }));
    assert.equal(analysis.kind, 'bambu_project');
    assert.ok(analysis.kindReasons[0].includes('project_settings.config'));
  });
});

describe('đọc 3MF — nội dung', () => {
  it('một màu, một object: đếm đỉnh/tam giác + hash', () => {
    const { analysis } = read3mf(build3mf());
    assert.equal(analysis.totals.objects, 1);
    assert.equal(analysis.totals.vertices, 8);
    assert.equal(analysis.totals.triangles, 12);
    assert.match(analysis.geometryHash, /^[0-9a-f]{64}$/);
    assert.equal(analysis.filaments.length, 1);
    assert.equal(analysis.filaments[0].color, '#FFFFFF');
    assert.equal(analysis.sourceMachine.printerModel, 'Bambu Lab A1');
  });

  it('bốn màu', () => {
    const { analysis } = read3mf(build3mf({ filaments: FOUR }));
    assert.deepEqual(
      analysis.filaments.map((f) => f.color),
      FOUR.map((f) => f.color)
    );
  });

  it('nhiều plate, nhiều object, transform (xoay + tỉ lệ)', () => {
    const { analysis } = read3mf(
      build3mf({
        objects: [
          { name: 'A', position: [50, 50, 0] },
          { name: 'B', position: [150, 60, 0], rotationZDeg: 90, scale: 2, plate: 2 },
          { name: 'C', position: [100, 150, 0], plate: 3 },
        ],
      })
    );
    assert.equal(analysis.plates.length, 3);
    assert.equal(analysis.objects.length, 3);
    const b = analysis.objects.find((o) => o.name === 'B');
    assert.ok(b);
    assert.deepEqual(b.buildTransforms[0].translation, [150, 60, 0]);
    assert.deepEqual(b.buildTransforms[0].scale, [2, 2, 2]);
    assert.equal(b.buildTransforms[0].rotationDeg[2], 90);
    assert.deepEqual(analysis.plates[1].objectIds, [b.id]);
    // hộp bao thế giới: cạnh 20 mm × tỉ lệ 2
    assert.ok(b.worldBBox);
    assert.equal(Math.round(b.worldBBox.max[2] - b.worldBBox.min[2]), 40);
  });

  it('object sơn màu + support/seam', () => {
    const { analysis } = read3mf(
      build3mf({ objects: [{ name: 'P', position: [100, 100, 0], volumes: [{ name: 'P', paint: { color: true, support: true, seam: true } }] }] })
    );
    assert.equal(analysis.paint.color, true);
    assert.equal(analysis.paint.support, true);
    assert.equal(analysis.paint.seam, true);
    assert.equal(analysis.paint.colorTriangles, 6);
    assert.equal(analysis.paint.supportTriangles, 2);
    assert.equal(analysis.paint.seamTriangles, 2);
  });

  it('modifier mesh + thiết lập theo object/part', () => {
    const { analysis } = read3mf(
      build3mf({
        objects: [
          {
            name: 'M',
            position: [100, 100, 0],
            settings: { wall_loops: '4' },
            volumes: [
              { name: 'body' },
              { name: 'mod', subtype: 'modifier_part', size: [5, 5, 5], settings: { sparse_infill_density: '50%' } },
              { name: 'block', subtype: 'support_blocker', size: [3, 3, 3] },
            ],
          },
        ],
      })
    );
    const o = analysis.objects[0];
    assert.equal(o.modifierCount, 2);
    assert.equal(o.settings.wall_loops, '4');
    assert.equal(o.volumes[1].subtype, 'modifier_part');
    assert.equal(o.volumes[1].settings.sparse_infill_density, '50%');
    // mesh của object chỉ tính normal_part
    assert.equal(o.mesh.triangleCount, 12);
    assert.equal(analysis.totals.triangles, 36);
  });

  it('PETG và vật liệu hỗn hợp', () => {
    const { analysis } = read3mf(build3mf({ filaments: [{ color: '#111111', type: 'PETG' }, { color: '#EEEEEE', type: 'ABS' }, { color: '#00AAFF', type: 'TPU' }] }));
    assert.deepEqual(
      analysis.filaments.map((f) => f.type),
      ['PETG', 'ABS', 'TPU']
    );
  });

  it('layer ranges + layer height biến thiên + thumbnail + entry lạ', () => {
    const { analysis } = read3mf(
      build3mf({
        objects: [
          {
            name: 'L',
            position: [100, 100, 0],
            layerRanges: [{ minZ: 5, maxZ: 10, settings: { layer_height: '0.1' } }],
            variableLayerHeight: true,
          },
        ],
        extraEntries: { 'Metadata/custom_vendor_blob.dat': 'giữ nguyên tôi' },
      })
    );
    const o = analysis.objects[0];
    assert.equal(o.layerRanges.length, 1);
    assert.equal(o.layerRanges[0].settings.layer_height, '0.1');
    assert.equal(o.variableLayerHeight, true);
    assert.ok(analysis.layerConfigRangesPresent && analysis.layerHeightProfilePresent);
    assert.ok(analysis.thumbnails.includes('Metadata/plate_1.png'));
    assert.deepEqual(analysis.unknownEntries, ['Metadata/custom_vendor_blob.dat']);
  });

  it('hash hình học ổn định và nhạy với thay đổi mesh', () => {
    const a = read3mf(build3mf()).analysis.geometryHash;
    const b = read3mf(build3mf()).analysis.geometryHash;
    const c = read3mf(build3mf({ objects: [{ name: 'Cube', position: [128, 128, 0], volumes: [{ name: 'x', size: [21, 20, 20] }] }] })).analysis.geometryHash;
    assert.equal(a, b);
    assert.notEqual(a, c);
  });
});

describe('đọc 3MF — file hỏng', () => {
  it('thiếu 3D/3dmodel.model', () => {
    const z = zipSync({ 'readme.txt': new TextEncoder().encode('hi') });
    assert.throws(() => read3mf(z), (e: unknown) => e instanceof ThreeMfError && e.code === 'missing_model');
  });

  it('XML mô hình hỏng', () => {
    const z = zipSync({ '3D/3dmodel.model': new TextEncoder().encode('<model><resources><object id="1"></resources>') });
    assert.throws(() => read3mf(z), (e: unknown) => e instanceof ThreeMfError && e.code === 'malformed_model');
  });

  it('tam giác tham chiếu đỉnh ngoài phạm vi', () => {
    const xml =
      '<model unit="millimeter"><resources><object id="1" type="model"><mesh><vertices><vertex x="0" y="0" z="0"/></vertices><triangles><triangle v1="0" v2="1" v3="2"/></triangles></mesh></object></resources><build><item objectid="1"/></build></model>';
    const z = zipSync({ '3D/3dmodel.model': new TextEncoder().encode(xml) });
    assert.throws(() => read3mf(z), (e: unknown) => e instanceof ThreeMfError && e.code === 'malformed_model');
  });
});
