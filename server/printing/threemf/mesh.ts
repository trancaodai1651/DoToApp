import { createHash, type Hash } from 'node:crypto';
import type { MeshStats, PaintFlags } from '../../../shared/printing/types';
import { scanXml, type XmlAttrs } from '../xml';

/**
 * Quét các <object> trong một file .model (3MF core + production extension).
 * Trả về thống kê mesh, hash hình học và cờ dữ liệu sơn (paint) cho từng object có <mesh>.
 * Tên thuộc tính sơn lấy theo BambuStudio v02.09.02.62 src/libslic3r/Format/bbs_3mf.cpp:
 *   paint_color (MMU_SEGMENTATION_ATTR), paint_supports, paint_seam, paint_fuzzy_skin.
 * Ngoài ra nhận biết thuộc tính PrusaSlicer `slic3rpe:mmu_segmentation`, `slic3rpe:custom_supports`, `slic3rpe:custom_seam`.
 */

export interface ComponentRef {
  objectId: string;
  path: string | null;
  transform: string | undefined;
}

export interface ParsedModelObject {
  id: string;
  name: string | null;
  type: string | null;
  hasMesh: boolean;
  mesh: MeshStats;
  paint: PaintFlags;
  components: ComponentRef[];
  /** Chỉ có khi keepGeometry = true */
  positions?: Float32Array;
  indices?: Uint32Array;
}

export interface ParsedModelFile {
  objects: Map<string, ParsedModelObject>;
  metadata: { name: string; value: string }[];
  buildItems: { objectId: string; transform: string | undefined; printable: boolean; path: string | null }[];
  unit: string | null;
}

export function emptyPaint(): PaintFlags {
  return {
    color: false,
    support: false,
    seam: false,
    fuzzySkin: false,
    colorTriangles: 0,
    supportTriangles: 0,
    seamTriangles: 0,
    fuzzySkinTriangles: 0,
  };
}

export function mergePaint(a: PaintFlags, b: PaintFlags): PaintFlags {
  return {
    color: a.color || b.color,
    support: a.support || b.support,
    seam: a.seam || b.seam,
    fuzzySkin: a.fuzzySkin || b.fuzzySkin,
    colorTriangles: a.colorTriangles + b.colorTriangles,
    supportTriangles: a.supportTriangles + b.supportTriangles,
    seamTriangles: a.seamTriangles + b.seamTriangles,
    fuzzySkinTriangles: a.fuzzySkinTriangles + b.fuzzySkinTriangles,
  };
}

class GrowableF64 {
  buf = new Float64Array(3 * 1024);
  len = 0;
  push3(a: number, b: number, c: number) {
    if (this.len + 3 > this.buf.length) {
      const next = new Float64Array(this.buf.length * 2);
      next.set(this.buf);
      this.buf = next;
    }
    this.buf[this.len++] = a;
    this.buf[this.len++] = b;
    this.buf[this.len++] = c;
  }
}

class GrowableU32 {
  buf = new Uint32Array(3 * 1024);
  len = 0;
  push3(a: number, b: number, c: number) {
    if (this.len + 3 > this.buf.length) {
      const next = new Uint32Array(this.buf.length * 2);
      next.set(this.buf);
      this.buf = next;
    }
    this.buf[this.len++] = a;
    this.buf[this.len++] = b;
    this.buf[this.len++] = c;
  }
}

function hasValue(attrs: XmlAttrs, key: string): boolean {
  const v = attrs[key];
  return v !== undefined && v !== '';
}

export function parseModelFile(xml: string, options: { keepGeometry?: boolean } = {}): ParsedModelFile {
  const objects = new Map<string, ParsedModelObject>();
  const metadata: { name: string; value: string }[] = [];
  const buildItems: ParsedModelFile['buildItems'] = [];
  let unit: string | null = null;

  let current: ParsedModelObject | null = null;
  let verts: GrowableF64 | null = null;
  let tris: GrowableU32 | null = null;
  let metaName: string | null = null;
  let metaText = '';
  let inBuild = false;
  let hash: Hash | null = null;

  scanXml(xml, {
    open(name, attrs) {
      switch (name) {
        case 'model':
          unit = attrs.unit ?? null;
          break;
        case 'metadata':
          if (!current) {
            metaName = attrs.name ?? null;
            metaText = '';
          }
          break;
        case 'object':
          current = {
            id: attrs.id ?? '',
            name: attrs.name ?? null,
            type: attrs.type ?? null,
            hasMesh: false,
            mesh: { vertexCount: 0, triangleCount: 0, geometryHash: '', bbox: null },
            paint: emptyPaint(),
            components: [],
          };
          break;
        case 'mesh':
          if (current) {
            current.hasMesh = true;
            verts = new GrowableF64();
            tris = new GrowableU32();
          }
          break;
        case 'vertex':
          if (verts) {
            const x = Number(attrs.x);
            const y = Number(attrs.y);
            const z = Number(attrs.z);
            if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
              throw new Error(`Đỉnh mesh không hợp lệ trong object ${current?.id ?? '?'}`);
            }
            verts.push3(x, y, z);
          }
          break;
        case 'triangle':
          if (tris && current) {
            const a = Number(attrs.v1);
            const b = Number(attrs.v2);
            const c = Number(attrs.v3);
            if (![a, b, c].every((v) => Number.isInteger(v) && v >= 0)) {
              throw new Error(`Tam giác không hợp lệ trong object ${current.id}`);
            }
            tris.push3(a, b, c);
            const p = current.paint;
            if (hasValue(attrs, 'paint_color') || hasValue(attrs, 'slic3rpe:mmu_segmentation')) {
              p.color = true;
              p.colorTriangles += 1;
            }
            if (hasValue(attrs, 'paint_supports') || hasValue(attrs, 'slic3rpe:custom_supports')) {
              p.support = true;
              p.supportTriangles += 1;
            }
            if (hasValue(attrs, 'paint_seam') || hasValue(attrs, 'slic3rpe:custom_seam')) {
              p.seam = true;
              p.seamTriangles += 1;
            }
            if (hasValue(attrs, 'paint_fuzzy_skin')) {
              p.fuzzySkin = true;
              p.fuzzySkinTriangles += 1;
            }
          }
          break;
        case 'component':
          if (current) {
            current.components.push({
              objectId: attrs.objectid ?? '',
              path: attrs['p:path'] ?? null,
              transform: attrs.transform,
            });
          }
          break;
        case 'build':
          inBuild = true;
          break;
        case 'item':
          if (inBuild) {
            buildItems.push({
              objectId: attrs.objectid ?? '',
              transform: attrs.transform,
              printable: attrs.printable !== '0',
              path: attrs['p:path'] ?? null,
            });
          }
          break;
        default:
          break;
      }
    },
    text(t) {
      if (metaName !== null) metaText += t;
    },
    close(name) {
      if (name === 'metadata' && metaName !== null) {
        metadata.push({ name: metaName, value: metaText.trim() });
        metaName = null;
      } else if (name === 'mesh' && current && verts && tris) {
        const vCount = verts.len / 3;
        const tCount = tris.len / 3;
        for (let i = 0; i < tris.len; i += 1) {
          if (tris.buf[i] >= vCount) throw new Error(`Tam giác tham chiếu đỉnh ngoài phạm vi trong object ${current.id}`);
        }
        hash = createHash('sha256');
        const header = Buffer.alloc(8);
        header.writeUInt32LE(vCount, 0);
        header.writeUInt32LE(tCount, 4);
        hash.update(header);
        hash.update(Buffer.from(verts.buf.buffer, 0, verts.len * 8));
        hash.update(Buffer.from(tris.buf.buffer, 0, tris.len * 4));
        let bbox: MeshStats['bbox'] = null;
        if (vCount > 0) {
          const min: [number, number, number] = [Infinity, Infinity, Infinity];
          const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
          for (let i = 0; i < verts.len; i += 3) {
            for (let k = 0; k < 3; k += 1) {
              const v = verts.buf[i + k];
              if (v < min[k]) min[k] = v;
              if (v > max[k]) max[k] = v;
            }
          }
          bbox = { min, max };
        }
        current.mesh = { vertexCount: vCount, triangleCount: tCount, geometryHash: hash.digest('hex'), bbox };
        if (options.keepGeometry) {
          current.positions = Float32Array.from(verts.buf.subarray(0, verts.len));
          current.indices = tris.buf.slice(0, tris.len);
        }
        verts = null;
        tris = null;
      } else if (name === 'object' && current) {
        objects.set(current.id, current);
        current = null;
      } else if (name === 'build') {
        inBuild = false;
      }
    },
  });

  return { objects, metadata, buildItems, unit };
}

/** Hash tổng hợp (thứ tự xác định) từ danh sách hash con. */
export function combineHashes(parts: string[]): string {
  const h = createHash('sha256');
  for (const p of parts) h.update(p).update('\n');
  return h.digest('hex');
}
