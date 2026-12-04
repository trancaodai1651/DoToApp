import type { BoundingBox, TransformInfo } from '../../../shared/printing/types';

/** Ma trận đơn vị theo thứ tự thuộc tính `transform` của 3MF. */
export const IDENTITY_3MF = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

export function parse3mfTransform(value: string | undefined): number[] {
  if (!value) return [...IDENTITY_3MF];
  const nums = value.trim().split(/\s+/).map(Number);
  if (nums.length !== 12 || nums.some((n) => !Number.isFinite(n))) {
    throw new Error(`transform không hợp lệ: "${value}"`);
  }
  return nums;
}

/** Nhân hai transform 3MF (áp dụng a trước, rồi b) — quy ước vector hàng của 3MF. */
export function compose3mf(a: number[], b: number[]): number[] {
  const A = [
    [a[0], a[1], a[2]],
    [a[3], a[4], a[5]],
    [a[6], a[7], a[8]],
    [a[9], a[10], a[11]],
  ];
  const B = [
    [b[0], b[1], b[2]],
    [b[3], b[4], b[5]],
    [b[6], b[7], b[8]],
  ];
  const out: number[] = [];
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      let v = A[r][0] * B[0][c] + A[r][1] * B[1][c] + A[r][2] * B[2][c];
      if (r === 3) v += b[9 + c];
      out.push(v);
    }
  }
  return out;
}

export function applyTransform(m: number[], x: number, y: number, z: number): [number, number, number] {
  return [
    x * m[0] + y * m[3] + z * m[6] + m[9],
    x * m[1] + y * m[4] + z * m[7] + m[10],
    x * m[2] + y * m[5] + z * m[8] + m[11],
  ];
}

const round = (v: number, d = 6) => Math.round(v * 10 ** d) / 10 ** d;

export function describeTransform(m: number[]): TransformInfo {
  const rows = [
    [m[0], m[1], m[2]],
    [m[3], m[4], m[5]],
    [m[6], m[7], m[8]],
  ];
  const scale = rows.map((r) => Math.hypot(r[0], r[1], r[2])) as [number, number, number];
  // Ma trận quay theo quy ước vector cột: R = transpose(rows chuẩn hoá)
  const n = rows.map((r, i) => r.map((v) => (scale[i] === 0 ? 0 : v / scale[i])));
  const R = [
    [n[0][0], n[1][0], n[2][0]],
    [n[0][1], n[1][1], n[2][1]],
    [n[0][2], n[1][2], n[2][2]],
  ];
  // Euler XYZ (R = Rz * Ry * Rx)
  const sy = -R[2][0];
  const ry = Math.asin(Math.max(-1, Math.min(1, sy)));
  let rx: number;
  let rz: number;
  if (Math.abs(sy) < 0.999999) {
    rx = Math.atan2(R[2][1], R[2][2]);
    rz = Math.atan2(R[1][0], R[0][0]);
  } else {
    rx = Math.atan2(-R[1][2], R[1][1]);
    rz = 0;
  }
  const deg = (r: number) => round((r * 180) / Math.PI, 4);
  return {
    matrix: m.map((v) => round(v, 9)),
    translation: [round(m[9]), round(m[10]), round(m[11])],
    scale: [round(scale[0]), round(scale[1]), round(scale[2])],
    rotationDeg: [deg(rx), deg(ry), deg(rz)],
  };
}

export function transformBBox(bbox: BoundingBox, m: number[]): BoundingBox {
  const [x0, y0, z0] = bbox.min;
  const [x1, y1, z1] = bbox.max;
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const x of [x0, x1]) {
    for (const y of [y0, y1]) {
      for (const z of [z0, z1]) {
        const p = applyTransform(m, x, y, z);
        for (let i = 0; i < 3; i += 1) {
          min[i] = Math.min(min[i], p[i]);
          max[i] = Math.max(max[i], p[i]);
        }
      }
    }
  }
  return { min, max };
}

export function unionBBox(a: BoundingBox | null, b: BoundingBox | null): BoundingBox | null {
  if (!a) return b;
  if (!b) return a;
  return {
    min: [Math.min(a.min[0], b.min[0]), Math.min(a.min[1], b.min[1]), Math.min(a.min[2], b.min[2])],
    max: [Math.max(a.max[0], b.max[0]), Math.max(a.max[1], b.max[1]), Math.max(a.max[2], b.max[2])],
  };
}
