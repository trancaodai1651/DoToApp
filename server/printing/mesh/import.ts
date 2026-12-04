import { zipSync } from 'fflate';

/**
 * Nhập STL (ASCII/nhị phân) và OBJ (chỉ v/f) thành mesh đánh chỉ số,
 * rồi đóng gói thành 3MF chuẩn (lõi 3MF, không có thiết lập slicer) để dùng chung luồng chuyển đổi.
 */

export interface IndexedMesh {
  positions: Float64Array;
  indices: Uint32Array;
}

export class MeshImportError extends Error {}

const MAX_TRIANGLES = 5_000_000;

class Builder {
  private map = new Map<string, number>();
  private pos: number[] = [];
  private idx: number[] = [];

  vertex(x: number, y: number, z: number): number {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) throw new MeshImportError('Toạ độ đỉnh không hợp lệ');
    const key = `${x},${y},${z}`;
    let i = this.map.get(key);
    if (i === undefined) {
      i = this.pos.length / 3;
      this.pos.push(x, y, z);
      this.map.set(key, i);
    }
    return i;
  }

  tri(a: number, b: number, c: number) {
    if (a === b || b === c || a === c) return; // tam giác suy biến
    this.idx.push(a, b, c);
    if (this.idx.length / 3 > MAX_TRIANGLES) throw new MeshImportError(`Quá ${MAX_TRIANGLES} tam giác`);
  }

  build(): IndexedMesh {
    if (this.idx.length === 0) throw new MeshImportError('Mesh không có tam giác nào');
    return { positions: Float64Array.from(this.pos), indices: Uint32Array.from(this.idx) };
  }
}

export function isBinaryStl(buf: Buffer): boolean {
  if (buf.length < 84) return false;
  const count = buf.readUInt32LE(80);
  return 84 + count * 50 === buf.length;
}

export function parseStl(buf: Buffer): IndexedMesh {
  const b = new Builder();
  if (isBinaryStl(buf)) {
    const count = buf.readUInt32LE(80);
    if (count > MAX_TRIANGLES) throw new MeshImportError(`Quá ${MAX_TRIANGLES} tam giác`);
    for (let i = 0; i < count; i += 1) {
      const o = 84 + i * 50 + 12;
      const v = [0, 1, 2].map((k) => b.vertex(buf.readFloatLE(o + k * 12), buf.readFloatLE(o + k * 12 + 4), buf.readFloatLE(o + k * 12 + 8)));
      b.tri(v[0], v[1], v[2]);
    }
    return b.build();
  }
  const text = buf.toString('utf8');
  if (!/^\s*solid/i.test(text)) throw new MeshImportError('Không phải STL hợp lệ (thiếu "solid" hoặc kích thước nhị phân không khớp)');
  const re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi;
  let m: RegExpExecArray | null;
  const verts: number[] = [];
  while ((m = re.exec(text)) !== null) {
    verts.push(b.vertex(Number(m[1]), Number(m[2]), Number(m[3])));
    if (verts.length === 3) {
      b.tri(verts[0], verts[1], verts[2]);
      verts.length = 0;
    }
  }
  return b.build();
}

export function parseObj(text: string): IndexedMesh {
  const b = new Builder();
  const local: number[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('v ')) {
      const [, x, y, z] = line.split(/\s+/);
      local.push(b.vertex(Number(x), Number(y), Number(z)));
    } else if (line.startsWith('f ')) {
      const refs = line
        .split(/\s+/)
        .slice(1)
        .map((t) => {
          const n = Number(t.split('/')[0]);
          const i = n < 0 ? local.length + n : n - 1;
          if (!Number.isInteger(i) || i < 0 || i >= local.length) throw new MeshImportError(`Mặt OBJ tham chiếu đỉnh không tồn tại: ${t}`);
          return local[i];
        });
      for (let k = 1; k + 1 < refs.length; k += 1) b.tri(refs[0], refs[k], refs[k + 1]);
    }
  }
  return b.build();
}

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Đóng gói mesh thành 3MF lõi (không có Metadata/*.config). Không di chuyển toạ độ gốc. */
export function meshTo3mf(name: string, mesh: IndexedMesh): Uint8Array {
  const parts: string[] = [];
  parts.push(
    '<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n',
    ` <metadata name="Title">${escapeXml(name)}</metadata>\n <resources>\n  <object id="1" type="model" name="${escapeXml(name)}">\n   <mesh>\n    <vertices>\n`
  );
  for (let i = 0; i < mesh.positions.length; i += 3) {
    parts.push(`     <vertex x="${mesh.positions[i]}" y="${mesh.positions[i + 1]}" z="${mesh.positions[i + 2]}"/>\n`);
  }
  parts.push('    </vertices>\n    <triangles>\n');
  for (let i = 0; i < mesh.indices.length; i += 3) {
    parts.push(`     <triangle v1="${mesh.indices[i]}" v2="${mesh.indices[i + 1]}" v3="${mesh.indices[i + 2]}"/>\n`);
  }
  parts.push('    </triangles>\n   </mesh>\n  </object>\n </resources>\n <build>\n  <item objectid="1"/>\n </build>\n</model>\n');
  const enc = new TextEncoder();
  return zipSync({
    '[Content_Types].xml': enc.encode(
      '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n</Types>\n'
    ),
    '_rels/.rels': enc.encode(
      '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n</Relationships>\n'
    ),
    '3D/3dmodel.model': enc.encode(parts.join('')),
  });
}
