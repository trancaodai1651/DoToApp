import { read3mf } from './threemf/reader';
import { parseModelFile } from './threemf/mesh';
import { compose3mf, parse3mfTransform, applyTransform } from './threemf/transform';

/**
 * Dữ liệu xem trước 3D (toạ độ thế giới) cho UI three.js.
 * Chỉ trả hình học thật đọc từ file; vượt giới hạn tam giác → trả trạng thái "không khả dụng" kèm lý do.
 */

export interface PreviewMesh {
  available: true;
  objects: {
    id: string;
    name: string | null;
    color: string | null;
    subtype: string;
    positions: number[];
    indices: number[];
  }[];
  triangleCount: number;
}

export interface PreviewUnavailable {
  available: false;
  reason: string;
}

export function buildPreview(data: Uint8Array, maxTriangles = 300_000): PreviewMesh | PreviewUnavailable {
  const { analysis, archive } = read3mf(data);
  if (analysis.totals.triangles > maxTriangles) {
    return {
      available: false,
      reason: `Mô hình có ${analysis.totals.triangles.toLocaleString('vi-VN')} tam giác, vượt giới hạn xem trước ${maxTriangles.toLocaleString('vi-VN')}.`,
    };
  }
  if (analysis.objects.length === 0) return { available: false, reason: 'Không có mesh để hiển thị.' };
  const geometryFiles = new Map<string, ReturnType<typeof parseModelFile>>();
  const load = (p: string) => {
    let f = geometryFiles.get(p);
    if (!f) {
      f = parseModelFile(archive.readText(p), { keepGeometry: true });
      geometryFiles.set(p, f);
    }
    return f;
  };
  const colors = analysis.filaments.map((f) => f.color);
  const objects: PreviewMesh['objects'] = [];
  for (const obj of analysis.objects) {
    const build = obj.buildTransforms[0]?.matrix ?? parse3mfTransform(undefined);
    for (const vol of obj.volumes) {
      const file = load(vol.meshPath);
      const mesh = file.objects.get(vol.meshObjectId);
      if (!mesh?.positions || !mesh.indices) continue;
      const m = compose3mf(vol.componentTransform?.matrix ?? parse3mfTransform(undefined), build);
      const positions: number[] = new Array(mesh.positions.length);
      for (let i = 0; i < mesh.positions.length; i += 3) {
        const p = applyTransform(m, mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]);
        positions[i] = Math.round(p[0] * 1000) / 1000;
        positions[i + 1] = Math.round(p[1] * 1000) / 1000;
        positions[i + 2] = Math.round(p[2] * 1000) / 1000;
      }
      const extruder = vol.extruder ?? obj.extruder ?? 1;
      objects.push({
        id: `${obj.id}:${vol.index}`,
        name: vol.name ?? obj.name,
        color: colors[extruder - 1] ?? null,
        subtype: vol.subtype,
        positions,
        indices: Array.from(mesh.indices),
      });
    }
  }
  return { available: true, objects, triangleCount: analysis.totals.triangles };
}
