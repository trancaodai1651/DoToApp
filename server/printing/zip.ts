import { crc32, inflateRawSync } from 'node:zlib';
import { zipSync, type Zippable } from 'fflate';

/**
 * Đọc ZIP an toàn cho 3MF:
 * - Tự phân tích Central Directory (có hỗ trợ ZIP64) để kiểm tra giới hạn TRƯỚC khi giải nén.
 * - Chặn Zip Slip: đường dẫn tuyệt đối, `..`, ký tự ổ đĩa, dấu `\`, ký tự điều khiển.
 * - Giới hạn số entry, tổng dung lượng giải nén, dung lượng từng entry, tỉ lệ nén (bom giải nén).
 * - Từ chối entry mã hoá hoặc phương thức nén không phải Store(0)/Deflate(8).
 * - Giải nén bằng zlib với maxOutputLength và kiểm tra CRC32.
 */

export interface ZipLimits {
  maxEntries: number;
  maxTotalUncompressed: number;
  maxEntryUncompressed: number;
  /** Tỉ lệ nén tối đa cho entry lớn hơn ratioThresholdBytes */
  maxCompressionRatio: number;
  ratioThresholdBytes: number;
}

export const DEFAULT_ZIP_LIMITS: ZipLimits = {
  maxEntries: 5000,
  maxTotalUncompressed: 1024 * 1024 * 1024,
  maxEntryUncompressed: 512 * 1024 * 1024,
  maxCompressionRatio: 200,
  ratioThresholdBytes: 1024 * 1024,
};

export class ZipSecurityError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'ZipSecurityError';
    this.code = code;
  }
}

export interface ZipEntry {
  name: string;
  method: number;
  flags: number;
  crc: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

export interface ZipArchive {
  entries: ZipEntry[];
  byName: Map<string, ZipEntry>;
  read(name: string): Uint8Array;
  readText(name: string): string;
}

const SIG_EOCD = 0x06054b50;
const SIG_ZIP64_EOCD = 0x06064b50;
const SIG_ZIP64_LOCATOR = 0x07064b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;

/** Kiểm tra tên entry; trả về lý do nếu không an toàn. */
export function unsafeEntryNameReason(name: string): string | null {
  if (name.length === 0) return 'tên entry rỗng';
  if (name.length > 1024) return 'tên entry quá dài';
  for (let i = 0; i < name.length; i += 1) {
    if (name.charCodeAt(i) < 0x20) return 'tên entry chứa ký tự điều khiển';
  }
  if (name.includes('\\')) return 'tên entry chứa dấu gạch ngược (\\)';
  if (name.startsWith('/')) return 'đường dẫn tuyệt đối';
  if (/^[a-zA-Z]:/.test(name)) return 'đường dẫn có ký tự ổ đĩa';
  const parts = name.split('/');
  if (parts.some((p) => p === '..')) return 'đường dẫn chứa ".."';
  if (parts.some((p, i) => p === '' && i < parts.length - 1)) return 'đường dẫn chứa đoạn rỗng (//)';
  if (parts.some((p) => p === '.')) return 'đường dẫn chứa "."';
  return null;
}

function findEocd(buf: Buffer): number {
  const minPos = Math.max(0, buf.length - (0xffff + 22));
  for (let i = buf.length - 22; i >= minPos; i -= 1) {
    if (buf.readUInt32LE(i) === SIG_EOCD) return i;
  }
  return -1;
}

function readUInt64(buf: Buffer, offset: number): number {
  const v = buf.readBigUInt64LE(offset);
  if (v > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new ZipSecurityError('zip64_too_large', 'Giá trị ZIP64 vượt giới hạn an toàn');
  }
  return Number(v);
}

export function openZip(data: Uint8Array, limits: ZipLimits = DEFAULT_ZIP_LIMITS): ZipArchive {
  const buf = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  if (buf.length < 22) throw new ZipSecurityError('malformed', 'File quá nhỏ để là ZIP/3MF');
  const eocd = findEocd(buf);
  if (eocd < 0) throw new ZipSecurityError('malformed', 'Không tìm thấy End Of Central Directory — file ZIP hỏng');

  let entryCount = buf.readUInt16LE(eocd + 10);
  let cdSize = buf.readUInt32LE(eocd + 12);
  let cdOffset = buf.readUInt32LE(eocd + 16);
  const diskNo = buf.readUInt16LE(eocd + 4);
  if (diskNo !== 0) throw new ZipSecurityError('unsupported', 'ZIP nhiều phần (multi-disk) không được hỗ trợ');

  if (entryCount === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    const locator = eocd - 20;
    if (locator < 0 || buf.readUInt32LE(locator) !== SIG_ZIP64_LOCATOR) {
      throw new ZipSecurityError('malformed', 'Thiếu ZIP64 locator');
    }
    const z64 = readUInt64(buf, locator + 8);
    if (z64 + 56 > buf.length || buf.readUInt32LE(z64) !== SIG_ZIP64_EOCD) {
      throw new ZipSecurityError('malformed', 'ZIP64 EOCD không hợp lệ');
    }
    entryCount = readUInt64(buf, z64 + 32);
    cdSize = readUInt64(buf, z64 + 40);
    cdOffset = readUInt64(buf, z64 + 48);
  }

  if (entryCount > limits.maxEntries) {
    throw new ZipSecurityError('too_many_entries', `Gói có ${entryCount} entry, vượt giới hạn ${limits.maxEntries}`);
  }
  if (cdOffset + cdSize > buf.length) throw new ZipSecurityError('malformed', 'Central Directory nằm ngoài file');

  const entries: ZipEntry[] = [];
  const byName = new Map<string, ZipEntry>();
  let total = 0;
  let p = cdOffset;
  for (let i = 0; i < entryCount; i += 1) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== SIG_CENTRAL) {
      throw new ZipSecurityError('malformed', `Central Directory hỏng tại entry ${i}`);
    }
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    let compressedSize = buf.readUInt32LE(p + 20);
    let uncompressedSize = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    let localHeaderOffset = buf.readUInt32LE(p + 42);
    if (p + 46 + nameLen + extraLen + commentLen > buf.length) {
      throw new ZipSecurityError('malformed', 'Central Directory entry vượt quá file');
    }
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);

    // ZIP64 extended information extra field (0x0001)
    let e = p + 46 + nameLen;
    const eEnd = e + extraLen;
    while (e + 4 <= eEnd) {
      const id = buf.readUInt16LE(e);
      const size = buf.readUInt16LE(e + 2);
      if (id === 0x0001) {
        let q = e + 4;
        if (uncompressedSize === 0xffffffff && q + 8 <= e + 4 + size) {
          uncompressedSize = readUInt64(buf, q);
          q += 8;
        }
        if (compressedSize === 0xffffffff && q + 8 <= e + 4 + size) {
          compressedSize = readUInt64(buf, q);
          q += 8;
        }
        if (localHeaderOffset === 0xffffffff && q + 8 <= e + 4 + size) {
          localHeaderOffset = readUInt64(buf, q);
        }
      }
      e += 4 + size;
    }

    if (flags & 0x1) throw new ZipSecurityError('encrypted', `Entry "${name}" được mã hoá — không hỗ trợ`);
    if (flags & 0x40) throw new ZipSecurityError('encrypted', `Entry "${name}" dùng strong encryption — không hỗ trợ`);
    const isDir = name.endsWith('/');
    const reason = unsafeEntryNameReason(isDir ? name.slice(0, -1) : name);
    if (reason) throw new ZipSecurityError('unsafe_path', `Entry "${name}" không an toàn: ${reason}`);
    if (method !== 0 && method !== 8) {
      throw new ZipSecurityError('unsupported_compression', `Entry "${name}" dùng phương thức nén ${method} — chỉ hỗ trợ Store/Deflate`);
    }
    if (method === 0 && compressedSize !== uncompressedSize) {
      throw new ZipSecurityError('malformed', `Entry "${name}" (Store) có kích thước không khớp`);
    }
    if (uncompressedSize > limits.maxEntryUncompressed) {
      throw new ZipSecurityError('entry_too_large', `Entry "${name}" giải nén ${uncompressedSize} byte, vượt giới hạn`);
    }
    if (
      uncompressedSize > limits.ratioThresholdBytes &&
      uncompressedSize / Math.max(1, compressedSize) > limits.maxCompressionRatio
    ) {
      throw new ZipSecurityError('compression_ratio', `Entry "${name}" có tỉ lệ nén bất thường (nghi bom giải nén)`);
    }
    total += uncompressedSize;
    if (total > limits.maxTotalUncompressed) {
      throw new ZipSecurityError('total_too_large', 'Tổng dung lượng giải nén vượt giới hạn');
    }
    if (byName.has(name)) throw new ZipSecurityError('duplicate_entry', `Entry trùng tên "${name}"`);
    const entry: ZipEntry = { name, method, flags, crc, compressedSize, uncompressedSize, localHeaderOffset };
    if (!isDir) {
      entries.push(entry);
      byName.set(name, entry);
    }
    p += 46 + nameLen + extraLen + commentLen;
  }

  const read = (name: string): Uint8Array => {
    const entry = byName.get(name);
    if (!entry) throw new Error(`Không có entry "${name}"`);
    const lh = entry.localHeaderOffset;
    if (lh + 30 > buf.length || buf.readUInt32LE(lh) !== SIG_LOCAL) {
      throw new ZipSecurityError('malformed', `Local header của "${name}" hỏng`);
    }
    const start = lh + 30 + buf.readUInt16LE(lh + 26) + buf.readUInt16LE(lh + 28);
    const end = start + entry.compressedSize;
    if (end > buf.length) throw new ZipSecurityError('malformed', `Dữ liệu "${name}" vượt quá file`);
    const raw = buf.subarray(start, end);
    let out: Buffer;
    if (entry.method === 0) {
      out = Buffer.from(raw);
    } else {
      try {
        out = inflateRawSync(raw, { maxOutputLength: Math.max(1, entry.uncompressedSize) });
      } catch (error) {
        throw new ZipSecurityError(
          'inflate_failed',
          `Giải nén "${name}" thất bại hoặc vượt kích thước khai báo: ${error instanceof Error ? error.message : String(error)}`
        );
      }
    }
    if (out.length !== entry.uncompressedSize) {
      throw new ZipSecurityError('size_mismatch', `Kích thước giải nén của "${name}" không khớp khai báo`);
    }
    if ((crc32(out) >>> 0) !== entry.crc >>> 0) {
      throw new ZipSecurityError('crc_mismatch', `CRC32 của "${name}" không khớp — dữ liệu hỏng`);
    }
    return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
  };

  return {
    entries,
    byName,
    read,
    readText: (name) => Buffer.from(read(name)).toString('utf8'),
  };
}

/** Ghi ZIP mới (Deflate, entry theo đúng thứ tự truyền vào). */
export function writeZip(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const zippable: Zippable = {};
  for (const file of files) {
    const reason = unsafeEntryNameReason(file.name);
    if (reason) throw new ZipSecurityError('unsafe_path', `Không ghi entry "${file.name}": ${reason}`);
    if (Object.prototype.hasOwnProperty.call(zippable, file.name)) {
      throw new ZipSecurityError('duplicate_entry', `Entry trùng tên "${file.name}"`);
    }
    zippable[file.name] = [file.data, { level: 6 }];
  }
  return zipSync(zippable);
}
