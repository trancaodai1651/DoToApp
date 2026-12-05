import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cubeStl, fourToolArgs, macCrashReport, renderMarkdown, type SmokeCase } from '../../engines/slicing/scripts/slicer-smoke';

/** Phần thuần của script kiểm chứng DoTo Slicer trong CI (engines/slicing/scripts/slicer-smoke.ts). */
describe('slicer-smoke (DoTo Slicer CI)', () => {
  it('STL khối lập phương: 12 tam giác, đúng toạ độ', () => {
    const stl = cubeStl('c', 10, 20, 15);
    assert.equal((stl.match(/facet normal/g) ?? []).length, 12);
    assert.equal((stl.match(/vertex /g) ?? []).length, 36);
    assert.match(stl, /vertex 25 35 15/);
    assert.match(stl, /^solid c\n/);
  });

  it('ca 4 đầu: cờ CLI dạng gạch ngang (ConfigOptionDef::cli_args), gán filament thủ công', () => {
    const a = fourToolArgs(4);
    assert.deepEqual(a.slice(0, 7), ['--load-filament-ids', '1,2,3,4', '--allow-multicolor-oneplate', '--filament-map-mode', 'Manual', '--filament-map', '1,2,3,4']);
    // Có màu filament để CLI tính lại ma trận xả nhựa theo số đầu in
    assert.equal(a[7], '--filament-colour');
    assert.equal(a[8].split(';').length, 4);
    assert.ok(a.filter((x) => x.startsWith('--')).every((x) => !x.includes('_')));
  });

  it('đọc báo cáo crash macOS (.ips): luồng bị crash, tên hàm + thư viện', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doto-ips-'));
    const body = {
      exception: { type: 'EXC_BAD_ACCESS', signal: 'SIGSEGV' },
      threads: [{ frames: [] }, { triggered: true, frames: [{ symbol: 'Slic3r::FilamentGroup::calc', imageIndex: 0 }, { imageOffset: 4096, imageIndex: 1 }] }],
      usedImages: [{ name: 'BambuStudio' }, { name: 'libc++.1.dylib' }],
    };
    fs.writeFileSync(path.join(dir, 'BambuStudio-2026-12-05.ips'), `{"app_name":"BambuStudio"}\n${JSON.stringify(body)}`);
    const r = macCrashReport(Date.now() - 60_000, [dir]);
    assert.match(r, /EXC_BAD_ACCESS SIGSEGV/);
    assert.match(r, /#0 Slic3r::FilamentGroup::calc \(BambuStudio\)/);
    assert.match(r, /#1 0x1000 \(libc\+\+\.1\.dylib\)/);
    assert.equal(macCrashReport(Date.now() + 60_000, [dir]), '');
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('báo cáo ghi rõ ca không đạt kèm log, không khai là đạt', () => {
    const base: Omit<SmokeCase, 'name' | 'passed'> = {
      target: 'snapmaker_u1',
      displayName: 'Snapmaker U1',
      exitCode: 0,
      exitName: 'CLI_SUCCESS',
      gcodeFound: true,
      gcodeBytes: 2048,
      validatorStatus: 'pass',
      errors: [],
      toolsUsed: [0],
      durationMs: 1200,
      logTail: '',
    };
    const md = renderMarkdown('macOS', [
      { ...base, name: 'single', passed: true },
      { ...base, name: 'four_tools', passed: false, toolsUsed: [0, 1], errors: ['invalid_tool: T7'], logTail: 'xx' },
    ]);
    assert.match(md, /\| Snapmaker U1 \| 1 đầu \| ĐẠT \|/);
    assert.match(md, /\| Snapmaker U1 \| 4 đầu \| KHÔNG ĐẠT \|/);
    assert.match(md, /invalid_tool: T7/);
    assert.match(md, /Chưa kiểm chứng: in thật/);
  });
});
