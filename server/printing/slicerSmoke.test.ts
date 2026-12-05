import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cubeStl, renderMarkdown, type SmokeCase } from '../../engines/slicing/scripts/slicer-smoke';

/** Phần thuần của script kiểm chứng DoTo Slicer trong CI (engines/slicing/scripts/slicer-smoke.ts). */
describe('slicer-smoke (DoTo Slicer CI)', () => {
  it('STL khối lập phương: 12 tam giác, đúng toạ độ', () => {
    const stl = cubeStl('c', 10, 20, 15);
    assert.equal((stl.match(/facet normal/g) ?? []).length, 12);
    assert.equal((stl.match(/vertex /g) ?? []).length, 36);
    assert.match(stl, /vertex 25 35 15/);
    assert.match(stl, /^solid c\n/);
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
