import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import type { PrintingProjectSummary, ThreeMfKind } from '../../shared/printing/types';

/**
 * Lưu dự án in tại <baseDir>/<projectId>/:
 *   project.json  — thông tin
 *   original.<ext> — file người dùng tải lên (ghi một lần với cờ 'wx', KHÔNG BAO GIỜ ghi đè)
 *   outputs/      — file 3MF đã chuyển đổi, báo cáo JSON/Markdown, preset, kết quả slice
 * ID và tên file đều được kiểm tra chặt để chống path traversal.
 */

export const PROJECT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const OUTPUT_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;

export class ProjectStoreError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type UploadKind = '3mf' | 'stl' | 'obj';

interface ProjectMeta {
  id: string;
  fileName: string;
  createdAt: string;
  sizeBytes: number;
  sha256: string;
  uploadKind: UploadKind;
  kind: ThreeMfKind | 'stl' | 'obj';
}

export function sanitizeFileName(name: string): string {
  const base = name.replace(/\\/g, '/').split('/').pop() ?? 'file';
  const cleaned = base.replace(/[^\p{L}\p{N} ._()-]/gu, '_').replace(/^\.+/, '').slice(0, 120);
  return cleaned || 'file';
}

export function detectUploadKind(fileName: string, data: Buffer): UploadKind {
  const ext = path.extname(fileName).toLowerCase();
  const isZip = data.length >= 4 && data.readUInt32LE(0) === 0x04034b50;
  if (ext === '.3mf') {
    if (!isZip) throw new ProjectStoreError(400, 'File .3mf không phải gói ZIP hợp lệ');
    return '3mf';
  }
  if (ext === '.stl') return 'stl';
  if (ext === '.obj') return 'obj';
  throw new ProjectStoreError(400, 'Chỉ hỗ trợ .3mf, .stl, .obj');
}

export class ProjectStore {
  readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = baseDir;
  }

  private dir(id: string): string {
    if (!PROJECT_ID_RE.test(id)) throw new ProjectStoreError(400, 'projectId không hợp lệ');
    const dir = path.join(this.baseDir, id);
    if (path.relative(this.baseDir, dir).startsWith('..')) throw new ProjectStoreError(400, 'projectId không hợp lệ');
    return dir;
  }

  create(fileName: string, data: Buffer, uploadKind: UploadKind, kind: ProjectMeta['kind'], now = new Date()): ProjectMeta {
    const id = randomUUID();
    const dir = this.dir(id);
    fs.mkdirSync(path.join(dir, 'outputs'), { recursive: true });
    const meta: ProjectMeta = {
      id,
      fileName: sanitizeFileName(fileName),
      createdAt: now.toISOString(),
      sizeBytes: data.length,
      sha256: createHash('sha256').update(data).digest('hex'),
      uploadKind,
      kind,
    };
    fs.writeFileSync(path.join(dir, `original.${uploadKind}`), data, { flag: 'wx' });
    fs.chmodSync(path.join(dir, `original.${uploadKind}`), 0o444);
    fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify(meta, null, 2));
    return meta;
  }

  meta(id: string): ProjectMeta {
    const file = path.join(this.dir(id), 'project.json');
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8')) as ProjectMeta;
    } catch {
      throw new ProjectStoreError(404, 'Không tìm thấy dự án');
    }
  }

  readOriginal(id: string): Buffer {
    const meta = this.meta(id);
    return fs.readFileSync(path.join(this.dir(id), `original.${meta.uploadKind}`));
  }

  outputPath(id: string, name: string): string {
    if (!OUTPUT_NAME_RE.test(name) || name.includes('..')) throw new ProjectStoreError(400, 'Tên file không hợp lệ');
    return path.join(this.dir(id), 'outputs', name);
  }

  /** Ghi file đầu ra mới; không cho ghi đè. */
  writeOutput(id: string, name: string, data: Uint8Array | string): string {
    this.meta(id);
    const p = this.outputPath(id, name);
    fs.writeFileSync(p, data, { flag: 'wx' });
    return p;
  }

  readOutput(id: string, name: string): Buffer {
    const p = this.outputPath(id, name);
    try {
      return fs.readFileSync(p);
    } catch {
      throw new ProjectStoreError(404, 'Không tìm thấy file');
    }
  }

  listOutputs(id: string): string[] {
    try {
      return fs.readdirSync(path.join(this.dir(id), 'outputs')).filter((n) => OUTPUT_NAME_RE.test(n)).sort();
    } catch {
      return [];
    }
  }

  workDir(id: string, sub: string): string {
    if (!/^[a-z0-9-]{1,64}$/.test(sub)) throw new ProjectStoreError(400, 'Thư mục làm việc không hợp lệ');
    const p = path.join(this.dir(id), 'work', sub);
    fs.mkdirSync(p, { recursive: true });
    return p;
  }

  list(): PrintingProjectSummary[] {
    let ids: string[] = [];
    try {
      ids = fs.readdirSync(this.baseDir).filter((n) => PROJECT_ID_RE.test(n));
    } catch {
      return [];
    }
    const out: PrintingProjectSummary[] = [];
    for (const id of ids) {
      try {
        const m = this.meta(id);
        out.push({ id, fileName: m.fileName, createdAt: m.createdAt, sizeBytes: m.sizeBytes, sha256: m.sha256, kind: m.kind, outputs: this.listOutputs(id) });
      } catch {
        // bỏ qua thư mục hỏng
      }
    }
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}
