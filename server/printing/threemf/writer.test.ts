import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PrinterTargetId } from '../../../shared/printing/types';
import { build3mf, type FixtureOptions } from '../testing/fixtures';
import { renderReportMarkdown } from '../report';
import { openZip } from '../zip';
import { read3mf } from './reader';
import { convert3mf } from './writer';

function convert(opts: FixtureOptions, targetId: PrinterTargetId, extra: Partial<Parameters<typeof convert3mf>[2]> = {}) {
  const src = build3mf(opts);
  const copy = Uint8Array.from(src);
  const result = convert3mf(src, null, { targetId, sourceFileName: 'nguon.3mf', now: new Date('2026-12-04T00:00:00Z'), ...extra });
  assert.deepEqual(Buffer.from(src), Buffer.from(copy), 'file gốc không được thay đổi');
  return { src, result };
}

function assertGeometryPreserved(result: ReturnType<typeof convert3mf>) {
  const r = result.report;
  assert.equal(r.verdict, 'converted_requires_slicing');
  assert.equal(r.geometryHashEqual, true);
  assert.equal(r.transformsEqual, true);
  assert.equal(r.paintPreserved, true);
  assert.equal(r.counts.objectsAfter, r.counts.objectsBefore);
  assert.equal(r.counts.volumesAfter, r.counts.volumesBefore);
  assert.equal(r.counts.platesAfter, r.counts.platesBefore);
  assert.equal(r.counts.trianglesAfter, r.counts.trianglesBefore);
  assert.equal(r.counts.verticesAfter, r.counts.verticesBefore);
  assert.deepEqual(r.colorsAfter, r.colorsBefore);
}

const MULTI = [
  { color: '#E53935', type: 'PLA' },
  { color: '#1E88E5', type: 'PLA' },
  { color: '#FDD835', type: 'PETG' },
  { color: '#212121', type: 'PETG' },
];

describe('chuyển đổi 3MF → Flashforge', () => {
  it('A1 → Creator 5 (một màu)', () => {
    const { result } = convert({ machine: 'A1' }, 'flashforge_creator_5');
    assertGeometryPreserved(result);
    const out = read3mf(result.output as Uint8Array);
    assert.equal(out.projectSettings?.printer_model, 'Flashforge Creator 5');
    assert.equal(out.projectSettings?.printer_settings_id, 'Flashforge Creator 5 0.4 nozzle');
    assert.deepEqual(out.projectSettings?.filament_settings_id, ['Flashforge PLA Basic @FF C5']);
    assert.equal(result.toolMap.tools[0].label, 'T0');
    assert.equal(result.report.bounds.status, 'ok');
    assert.equal(result.report.bounds.targetVolume, '256 × 256 × 256 mm');
  });

  it('A1 → Creator 5 Pro', () => {
    const { result } = convert({ machine: 'A1', filaments: [{ color: '#00FF00', type: 'PETG' }] }, 'flashforge_creator_5_pro');
    assertGeometryPreserved(result);
    const out = read3mf(result.output as Uint8Array);
    assert.equal(out.projectSettings?.printer_model, 'Flashforge Creator 5 Pro');
    assert.equal(out.projectSettings?.support_chamber_temp_control, '1');
    assert.deepEqual(out.projectSettings?.filament_settings_id, ['Flashforge PETG Pro @FF C5P']);
  });

  it('P1S → Creator 5 Pro và X1C → Creator 5 Pro (nhiều plate, nhiều object, sơn, modifier)', () => {
    for (const machine of ['P1S', 'X1C'] as const) {
      const { result } = convert(
        {
          machine,
          filaments: MULTI.slice(0, 2),
          objects: [
            { name: 'A', position: [60, 60, 0], volumes: [{ name: 'A', paint: { color: true, support: true, seam: true } }, { name: 'mod', subtype: 'modifier_part', size: [5, 5, 5] }] },
            { name: 'B', position: [180, 180, 0], rotationZDeg: 30, plate: 2, extruder: 2 },
          ],
        },
        'flashforge_creator_5_pro'
      );
      assertGeometryPreserved(result);
      assert.equal(result.report.counts.platesBefore, 2);
      assert.equal(result.before.sourceMachine.printerModel, machine === 'P1S' ? 'Bambu Lab P1S' : 'Bambu Lab X1 Carbon');
      assert.ok(result.after?.paint.color && result.after.paint.support && result.after.paint.seam);
    }
  });

  it('dự án nhiều đầu in (4 màu, PLA + PETG) → Creator 5 Pro', () => {
    const { result } = convert({ machine: 'X1C', filaments: MULTI }, 'flashforge_creator_5_pro');
    assertGeometryPreserved(result);
    assert.deepEqual(
      result.toolMap.tools.map((t) => t.targetFilamentProfile),
      ['Flashforge PLA Basic @FF C5P', 'Flashforge PLA Basic @FF C5P', 'Flashforge PETG Pro @FF C5P', 'Flashforge PETG Pro @FF C5P']
    );
    const out = read3mf(result.output as Uint8Array);
    assert.deepEqual(out.projectSettings?.filament_map, ['1', '2', '3', '4']);
    // Ma trận xả nhựa theo máy nguồn không được mang sang (BambuStudio tự tính lại cho 4 đầu)
    assert.equal(out.projectSettings?.flush_volumes_matrix, undefined);
    assert.equal(out.projectSettings?.flush_multiplier, undefined);
    assert.deepEqual(out.projectSettings?.nozzle_temperature, ['210', '210', '255', '255']);
    assert.deepEqual(out.projectSettings?.filament_colour, MULTI.map((f) => f.color));
    assert.ok(result.report.settings.counts.D_unsupported > 0);
    assert.ok(result.report.unsupported.some((u) => u.startsWith('flush_volumes_matrix')));
    // kẹp giới hạn máy
    assert.equal(out.projectSettings?.travel_speed, '600');
  });

  it('> 4 filament: bị chặn, không tạo file; remap thì chuyển được', () => {
    const five = [...MULTI, { color: '#FFFFFF', type: 'PLA' }];
    const blocked = convert({ filaments: five }, 'flashforge_creator_5').result;
    assert.equal(blocked.output, null);
    assert.equal(blocked.report.verdict, 'blocked');
    assert.equal(blocked.toolMap.status, 'needs_remap');
    const ok = convert({ filaments: five }, 'flashforge_creator_5', {
      assignments: [
        { sourceFilament: 1, tool: 0 },
        { sourceFilament: 2, tool: 1 },
        { sourceFilament: 3, tool: 2 },
        { sourceFilament: 4, tool: 3 },
        { sourceFilament: 5, tool: 0 },
      ],
    }).result;
    assertGeometryPreserved(ok);
    assert.equal(ok.report.counts.filamentsAfter, 5, 'không bỏ filament nào');
    assert.deepEqual(ok.report.toolMap.mergedColors, [{ tool: 0, colors: ['#E53935', '#FFFFFF'] }]);
    const out = read3mf(ok.output as Uint8Array);
    assert.deepEqual(out.projectSettings?.filament_map, ['1', '2', '3', '4', '1']);
  });

  it('Sliced G-code 3MF: loại G-code của máy nguồn, giữ hình học', () => {
    const { result } = convert({ gcodePlates: [1], extraEntries: { 'Metadata/custom_vendor_blob.dat': 'giữ' } }, 'flashforge_creator_5');
    assertGeometryPreserved(result);
    const names = openZip(result.output as Uint8Array).entries.map((e) => e.name);
    assert.ok(!names.some((n) => n.endsWith('.gcode') || n.endsWith('.gcode.md5')));
    assert.ok(!names.includes('Metadata/slice_info.config'));
    assert.ok(!names.includes('Metadata/_rels/model_settings.config.rels'));
    assert.ok(names.includes('Metadata/doto_conversion.json'));
    assert.equal(openZip(result.output as Uint8Array).readText('Metadata/custom_vendor_blob.dat'), 'giữ');
    assert.equal(result.after?.kind, 'bambu_project');
    assert.equal(result.after?.plates[0].gcodeFile, null);
    assert.ok(result.report.removedEntries.some((e) => e.startsWith('Metadata/plate_1.gcode')));
    assert.ok(result.report.unsupported.some((u) => u.includes('bắt buộc slice lại')));
  });

  it('file 3D và thumbnail giữ nguyên từng byte', () => {
    const { src, result } = convert({ filaments: MULTI.slice(0, 2) }, 'flashforge_creator_5');
    const a = openZip(src);
    const b = openZip(result.output as Uint8Array);
    for (const name of ['3D/3dmodel.model', '3D/Objects/object_1.model', 'Metadata/plate_1.png']) {
      assert.deepEqual(Buffer.from(b.read(name)), Buffer.from(a.read(name)), name);
    }
  });

  it('object quá khổ bị chặn theo vùng in có nguồn', () => {
    const { result } = convert({ objects: [{ name: 'Big', position: [0, 0, 0], volumes: [{ name: 'Big', size: [300, 50, 50] }] }] }, 'flashforge_creator_5');
    assert.equal(result.report.verdict, 'blocked');
    assert.equal(result.report.bounds.status, 'exceeds');
    assert.equal(result.output, null);
  });

  it('3MF chuẩn không có filament: chuyển đổi với cảnh báo, chọn profile cho T0', () => {
    const { result } = convert({ application: null, inlineMeshes: true }, 'flashforge_creator_5', { toolProfiles: { 0: 'Flashforge PLA Basic @FF C5' } });
    assertGeometryPreserved({ ...result, report: { ...result.report, colorsBefore: result.report.colorsAfter ?? [] } });
    const out = read3mf(result.output as Uint8Array);
    assert.equal(out.analysis.kind, 'bambu_project');
    assert.deepEqual(out.projectSettings?.filament_settings_id, ['Flashforge PLA Basic @FF C5']);
    assert.ok(result.report.warnings.some((w) => w.includes('không khai báo filament')));
  });

  it('báo cáo Markdown có đủ các phần', () => {
    const { result } = convert({ filaments: MULTI }, 'flashforge_creator_5_pro');
    const md = renderReportMarkdown(result.report);
    for (const h of ['## Số lượng trước / sau', '## Vùng in', '## Ánh xạ đầu in', '## Thiết lập', '## Không hỗ trợ / bị loại', '## Nguồn profile']) {
      assert.ok(md.includes(h), h);
    }
    assert.ok(md.includes('ab0540662ccfa497413e9e65eb13ea770b318cc4'));
  });
});
