import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { read3mf } from '../threemf/reader';
import { buildPreview } from '../preview';
import { build3mf } from '../testing/fixtures';
import { meshTo3mf, MeshImportError, parseObj, parseStl } from './import';

const ASCII_STL = `solid t
facet normal 0 0 1
 outer loop
  vertex 0 0 0
  vertex 10 0 0
  vertex 0 10 0
 endloop
endfacet
facet normal 0 0 1
 outer loop
  vertex 10 0 0
  vertex 10 10 0
  vertex 0 10 0
 endloop
endfacet
endsolid t`;

function binaryStl(): Buffer {
  const tris = [
    [0, 0, 0, 10, 0, 0, 0, 10, 0],
    [10, 0, 0, 10, 10, 0, 0, 10, 0],
  ];
  const b = Buffer.alloc(84 + tris.length * 50);
  b.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => t.forEach((v, k) => b.writeFloatLE(v, 84 + i * 50 + 12 + k * 4)));
  return b;
}

describe('nhập STL / OBJ', () => {
  it('STL ASCII và nhị phân → mesh khử đỉnh trùng', () => {
    for (const m of [parseStl(Buffer.from(ASCII_STL)), parseStl(binaryStl())]) {
      assert.equal(m.positions.length / 3, 4);
      assert.equal(m.indices.length / 3, 2);
    }
  });

  it('OBJ (đa giác được chia tam giác, chỉ số âm)', () => {
    const m = parseObj('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1 2 3 4\nf -4 -3 -2');
    assert.equal(m.indices.length / 3, 3);
    assert.throws(() => parseObj('v 0 0 0\nf 1 2 3'), MeshImportError);
  });

  it('STL hỏng bị từ chối', () => {
    assert.throws(() => parseStl(Buffer.from('xin chào, không phải STL')), MeshImportError);
  });

  it('đóng gói thành 3MF chuẩn đọc được', () => {
    const { analysis } = read3mf(meshTo3mf('tam.stl', parseStl(Buffer.from(ASCII_STL))));
    assert.equal(analysis.kind, 'standard_3mf');
    assert.equal(analysis.totals.triangles, 2);
  });
});

describe('xem trước 3D', () => {
  it('trả hình học toạ độ thế giới thật', () => {
    const p = buildPreview(build3mf({ objects: [{ name: 'A', position: [100, 50, 0] }] }));
    assert.equal(p.available, true);
    if (!p.available) return;
    assert.equal(p.objects.length, 1);
    const xs = p.objects[0].positions.filter((_, i) => i % 3 === 0);
    assert.equal(Math.min(...xs), 100);
    assert.equal(Math.max(...xs), 120);
    assert.equal(p.objects[0].color, '#FFFFFF');
  });

  it('vượt giới hạn tam giác → không khả dụng kèm lý do', () => {
    const p = buildPreview(build3mf(), 5);
    assert.equal(p.available, false);
  });
});
