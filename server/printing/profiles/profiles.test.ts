import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { listVendorJson, VENDOR_ROOT } from './generate-vendor-module';
import { loadVendorProfiles, resolveProfile } from './resolver';
import { ORCA_PR13259, ORCA_SNAPMAKER_U1 } from './sources';
import { getPrinterTarget, listPrinterTargets, targetFilamentFor, targetFilamentNames, targetNozzles } from './targets';
import { VENDOR_FILES } from './vendorFiles.generated';
import { flattenProfile } from './export';

describe('profile Flashforge đã ghim', () => {
  it('module nhúng khớp từng byte với file JSON vendor', () => {
    const files = listVendorJson();
    assert.deepEqual(Object.keys(VENDOR_FILES).sort(), files);
    for (const rel of files) {
      assert.equal(VENDOR_FILES[rel], fs.readFileSync(path.join(VENDOR_ROOT, rel), 'utf8'), rel);
    }
  });

  it('không có profile Bambu nào bị đổi tên đưa vào', () => {
    for (const p of loadVendorProfiles()) {
      assert.ok(['Flashforge', 'Snapmaker', 'OrcaFilamentLibrary'].includes(p.vendor), p.path);
      assert.ok(!/bambu|bbl/i.test(p.name), p.name);
    }
  });

  it('Creator 5: thông số lấy từ file nguồn kèm commit', () => {
    const t = getPrinterTarget('flashforge_creator_5');
    assert.equal(t.toolheadCount.value, 4);
    assert.deepEqual(t.printableArea.value, { minX: 0, minY: 0, maxX: 256, maxY: 256 });
    assert.equal(t.printableHeight.value, 256);
    assert.equal(t.maxSpeedX.value, 600);
    assert.equal(t.maxAccelExtruding.value, 30000);
    assert.equal(t.maxAccelTravel.value, 20000);
    assert.equal(t.minLayerHeight.value, 0.08);
    assert.equal(t.maxLayerHeight.value, 0.28);
    assert.equal(t.gcodeFlavor.value, 'klipper');
    assert.equal(t.chamberTemperatureControl.value, false);
    assert.equal(t.standbyTemperatureDelta.value, -80);
    assert.equal(t.oozePrevention.value, true);
    assert.equal(t.printableArea.source?.commit, ORCA_PR13259.commit);
    assert.equal(t.printableArea.source?.file, 'resources/profiles/Flashforge/machine/Flashforge Creator 5 0.4 nozzle.json');
    assert.equal(t.standbyTemperatureDelta.source?.file, 'resources/profiles/Flashforge/process/0.20mm Standard @FF C5.json');
  });

  it('Creator 5 Pro: có điều khiển nhiệt buồng in + lọc khí', () => {
    const t = getPrinterTarget('flashforge_creator_5_pro');
    assert.equal(t.chamberTemperatureControl.value, true);
    assert.equal(t.airFiltration.value, true);
    assert.equal(t.toolheadCount.value, 4);
    assert.equal(t.machineProfileName, 'Flashforge Creator 5 Pro 0.4 nozzle');
  });

  it('giá trị không có nguồn để trống kèm cảnh báo', () => {
    const t = getPrinterTarget('flashforge_creator_5');
    assert.equal(t.maxNozzleTemperature.value, null);
    assert.ok(t.maxNozzleTemperature.warning);
    assert.equal(t.maxBedTemperature.value, null);
    assert.ok(t.maxBedTemperature.warning);
  });

  it('profile filament giải chuỗi kế thừa sang OrcaFilamentLibrary', () => {
    const p = resolveProfile('Flashforge PETG Pro @FF C5');
    assert.equal(p.chain[1].file, 'resources/profiles/OrcaFilamentLibrary/filament/Generic PETG @System.json');
    const t = getPrinterTarget('flashforge_creator_5');
    const petg = t.filamentProfiles.find((f) => f.name === 'Flashforge PETG Pro @FF C5');
    assert.ok(petg);
    assert.equal(petg.nozzleTemperature.value, 255);
    assert.equal(petg.nozzleTemperatureRangeHigh.value, 260);
    assert.equal(petg.maxVolumetricSpeed.value, 10);
    assert.equal(petg.hotPlateTemp.source?.file, 'resources/profiles/Flashforge/filament/Flashforge PETG Pro @FF C5.json');
  });

  it('danh sách máy đích', () => {
    const list = listPrinterTargets();
    assert.deepEqual(
      list.map((t) => t.id),
      ['flashforge_creator_5', 'flashforge_creator_5_pro', 'snapmaker_u1']
    );
    assert.equal(list[0].printableArea, '256 × 256 mm');
  });

  it('làm phẳng profile cho BambuStudio: bỏ inherits và khoá BambuStudio không biết', () => {
    const flat = flattenProfile('Flashforge Creator 5 0.4 nozzle', 'machine');
    assert.equal(flat.json.inherits, '');
    assert.equal(flat.json.type, 'machine');
    assert.deepEqual(flat.json.printable_area, ['0x0', '256x0', '256x256', '0x256']);
    assert.ok(flat.droppedKeys.includes('machine_tool_change_time'));
    assert.ok(!('machine_tool_change_time' in flat.json));
  });
});

describe('profile Snapmaker U1 đã ghim (OrcaSlicer main @ e20db29)', () => {
  it('thông số máy lấy từ file nguồn kèm commit', () => {
    const t = getPrinterTarget('snapmaker_u1');
    assert.equal(t.displayName, 'Snapmaker U1');
    assert.equal(t.machineProfileName, 'Snapmaker U1 (0.4 nozzle)');
    assert.equal(t.processProfileName, '0.20 Standard @Snapmaker U1 (0.4 nozzle)');
    assert.equal(t.toolheadCount.value, 4);
    assert.deepEqual(t.printableArea.value, { minX: 0.5, minY: 1, maxX: 270.5, maxY: 271 });
    assert.equal(t.printableHeight.value, 270.05);
    assert.equal(t.gcodeFlavor.value, 'klipper');
    assert.equal(t.minLayerHeight.value, 0.08);
    assert.equal(t.maxLayerHeight.value, 0.32);
    assert.equal(t.oozePrevention.value, true);
    assert.equal(t.printableArea.source?.commit, ORCA_SNAPMAKER_U1.commit);
    assert.equal(t.printableArea.source?.file, 'resources/profiles/Snapmaker/machine/Snapmaker U1 (0.4 nozzle).json');
    // Khoá không có trong chuỗi profile → để trống kèm cảnh báo, không tự đặt
    assert.equal(t.chamberTemperatureControl.value, null);
    assert.ok(t.chamberTemperatureControl.warning);
  });

  it('đầu phun theo máy: U1 có 0.2 mm, Flashforge thì không', () => {
    assert.deepEqual(targetNozzles('snapmaker_u1'), [0.2, 0.4, 0.6, 0.8]);
    assert.equal(getPrinterTarget('snapmaker_u1', 0.2).processProfileName, '0.10 Standard @Snapmaker U1 (0.2 nozzle)');
    assert.throws(() => getPrinterTarget('flashforge_creator_5', 0.2), /không có profile đầu phun 0.2/);
  });

  it('filament: chuỗi kế thừa sang OrcaFilamentLibrary của CÙNG nguồn ghim', () => {
    const p = resolveProfile('Generic PLA @U1 0.4 nozzle');
    assert.deepEqual(
      p.chain.map((c) => c.file),
      [
        'resources/profiles/Snapmaker/filament/Generic PLA @U1 0.4 nozzle.json',
        'resources/profiles/OrcaFilamentLibrary/filament/Generic PLA @System.json',
        'resources/profiles/OrcaFilamentLibrary/filament/base/fdm_filament_pla.json',
        'resources/profiles/OrcaFilamentLibrary/filament/base/fdm_filament_common.json',
      ]
    );
    assert.ok(p.chain.every((c) => c.commit === ORCA_SNAPMAKER_U1.commit));
    // Cùng tên "Generic PLA @System" ở nguồn Flashforge vẫn giải theo nguồn của chính nó
    const ff = resolveProfile('Flashforge PETG Pro @FF C5');
    assert.ok(ff.chain.every((c) => c.commit === ORCA_PR13259.commit));
  });

  it('chọn filament theo vật liệu + đầu phun, tôn trọng compatible_printers', () => {
    assert.equal(targetFilamentFor('snapmaker_u1', 'PETG'), 'Generic PETG @U1 0.4 nozzle');
    assert.equal(targetFilamentFor('snapmaker_u1', 'PLA', 0.6), 'Generic PLA @U1 0.6 nozzle');
    assert.equal(targetFilamentFor('snapmaker_u1', 'ABS'), 'Snapmaker ABS @U1');
    // Snapmaker ABS @U1 chỉ khai báo tương thích với đầu phun 0.4; TPU không có bản 0.2
    assert.equal(targetFilamentFor('snapmaker_u1', 'ABS', 0.6), null);
    assert.equal(targetFilamentFor('snapmaker_u1', 'TPU', 0.2), null);
    const names = targetFilamentNames('snapmaker_u1', 0.4);
    assert.equal(names.length, 9);
    const t = getPrinterTarget('snapmaker_u1');
    const petg = t.filamentProfiles.find((f) => f.name === 'Generic PETG @U1 0.4 nozzle');
    assert.ok(petg);
    assert.equal(petg.nozzleTemperature.value, 255);
    assert.equal(petg.nozzleTemperatureRangeHigh.value, 260);
  });

  it('làm phẳng profile máy U1: G-code đổi đầu (đã dịch cho BambuStudio) và 4 đầu phun', () => {
    const flat = flattenProfile('Snapmaker U1 (0.4 nozzle)', 'machine');
    assert.equal(flat.json.inherits, '');
    assert.deepEqual(flat.json.nozzle_diameter, ['0.4', '0.4', '0.4', '0.4']);
    assert.equal(flat.json.printer_model, 'Snapmaker U1');
    // G-code đổi đầu OrcaSlicer được dịch sang cú pháp BambuStudio (bambuCompat.ts), vẫn đổi đầu bằng T<n>
    assert.match(String(flat.json.change_filament_gcode), /^T\{next_extruder\}$/m);
    assert.ok(flat.adaptations.some((a) => a.key === 'change_filament_gcode'));
    assert.ok(flat.droppedKeys.includes('machine_tool_change_time'));
  });
});

describe('file profile cho BambuStudio CLI (--load-settings / --load-filaments)', () => {
  it('đúng quy tắc tương thích của CLI: process.compatible_printers chứa system name của máy', async () => {
    const os = await import('node:os');
    const { writeSlicerProfileFiles } = await import('./export');
    for (const id of ['flashforge_creator_5', 'flashforge_creator_5_pro', 'snapmaker_u1'] as const) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doto-cli-profiles-'));
      const pla = targetFilamentFor(id, 'PLA');
      assert.ok(pla);
      const files = writeSlicerProfileFiles(dir, id, 0.4, [pla, pla]);
      const read = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8')) as Record<string, unknown>;
      const machine = read(files.settingsFiles[0]);
      const process = read(files.settingsFiles[1]);
      // Mô phỏng src/BambuStudio.cpp: system name = name khi from == "system", ngược lại = inherits
      const systemName = (c: Record<string, unknown>) => (c.from === 'system' ? c.name : c.inherits);
      assert.equal(machine.type, 'machine');
      assert.equal(process.type, 'process');
      assert.ok(systemName(machine), `${id}: system name của máy rỗng`);
      assert.ok((process.compatible_printers as string[]).includes(systemName(machine) as string), id);
      for (const f of files.filamentFiles.map(read)) {
        const compat = (f.compatible_printers as string[] | undefined) ?? [];
        assert.ok(compat.length === 0 || compat.includes(systemName(machine) as string), `${id}: ${String(f.name)}`);
      }
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
