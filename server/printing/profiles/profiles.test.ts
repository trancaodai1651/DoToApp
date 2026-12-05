import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { listVendorJson, VENDOR_ROOT } from './generate-vendor-module';
import { loadVendorProfiles, resolveProfile } from './resolver';
import { ORCA_PR13259 } from './sources';
import { getPrinterTarget, listPrinterTargets } from './targets';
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
      assert.ok(p.vendor === 'Flashforge' || p.vendor === 'OrcaFilamentLibrary', p.path);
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
      ['flashforge_creator_5', 'flashforge_creator_5_pro']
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
