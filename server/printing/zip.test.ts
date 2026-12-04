import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { crc32, deflateRawSync } from 'node:zlib';
import { zipSync } from 'fflate';
import { rawZip } from './testing/fixtures';
import { DEFAULT_ZIP_LIMITS, openZip, unsafeEntryNameReason, writeZip, ZipSecurityError } from './zip';

const code = (fn: () => unknown): string => {
  try {
    fn();
  } catch (error) {
    assert.ok(error instanceof ZipSecurityError, `mong đợi ZipSecurityError, nhận ${String(error)}`);
    return error.code;
  }
  assert.fail('không ném lỗi');
};

describe('zip an toàn', () => {
  it('đọc lại gói hợp lệ (deflate + store) và kiểm tra CRC', () => {
    const data = zipSync({ 'a.txt': [new TextEncoder().encode('xin chào'), { level: 6 }], 'b/c.bin': [new Uint8Array([1, 2, 3]), { level: 0 }] });
    const z = openZip(data);
    assert.deepEqual(z.entries.map((e) => e.name).sort(), ['a.txt', 'b/c.bin']);
    assert.equal(z.readText('a.txt'), 'xin chào');
    assert.deepEqual([...z.read('b/c.bin')], [1, 2, 3]);
  });

  it('từ chối file hỏng (không phải ZIP)', () => {
    assert.equal(code(() => openZip(new TextEncoder().encode('đây không phải zip, chỉ là văn bản dài hơn 22 byte'))), 'malformed');
    assert.equal(code(() => openZip(new Uint8Array(5))), 'malformed');
  });

  it('chặn Zip Slip: .., đường dẫn tuyệt đối, ổ đĩa, gạch ngược', () => {
    for (const name of ['../evil.txt', '3D/../../evil', '/etc/passwd', 'C:/Windows/x.dll', 'c:evil', 'Metadata\\..\\x', 'a//b']) {
      const z = rawZip([{ name, data: Buffer.from('x'), crc: crc32(Buffer.from('x')) }]);
      assert.equal(code(() => openZip(z)), 'unsafe_path', name);
    }
    assert.ok(unsafeEntryNameReason('3D/3dmodel.model') === null);
  });

  it('chặn bom giải nén theo tỉ lệ nén', () => {
    const big = Buffer.alloc(8 * 1024 * 1024);
    const deflated = deflateRawSync(big);
    const z = rawZip([{ name: 'bomb.bin', data: deflated, method: 8, declaredSize: big.length, crc: crc32(big) }]);
    assert.equal(code(() => openZip(z)), 'compression_ratio');
  });

  it('chặn entry khai báo sai kích thước (giải nén vượt khai báo)', () => {
    const big = Buffer.alloc(64 * 1024, 7);
    const deflated = deflateRawSync(big);
    const z = rawZip([{ name: 'lie.bin', data: deflated, method: 8, declaredSize: 100, crc: crc32(big) }]);
    const archive = openZip(z);
    assert.equal(code(() => archive.read('lie.bin')), 'inflate_failed');
  });

  it('giới hạn số entry, tổng dung lượng và dung lượng từng entry', () => {
    const files = Array.from({ length: 6 }, (_, i) => ({ name: `f${i}.txt`, data: Buffer.from('x'), crc: crc32(Buffer.from('x')) }));
    assert.equal(code(() => openZip(rawZip(files), { ...DEFAULT_ZIP_LIMITS, maxEntries: 5 })), 'too_many_entries');
    const payload = Buffer.alloc(1000, 1);
    const two = rawZip([
      { name: 'a', data: payload, crc: crc32(payload) },
      { name: 'b', data: payload, crc: crc32(payload) },
    ]);
    assert.equal(code(() => openZip(two, { ...DEFAULT_ZIP_LIMITS, maxTotalUncompressed: 1500 })), 'total_too_large');
    assert.equal(code(() => openZip(two, { ...DEFAULT_ZIP_LIMITS, maxEntryUncompressed: 999 })), 'entry_too_large');
  });

  it('từ chối entry mã hoá và phương thức nén lạ', () => {
    const d = Buffer.from('secret');
    assert.equal(code(() => openZip(rawZip([{ name: 'x', data: d, flags: 1, crc: crc32(d) }]))), 'encrypted');
    assert.equal(code(() => openZip(rawZip([{ name: 'x', data: d, method: 12, crc: crc32(d) }]))), 'unsupported_compression');
  });

  it('phát hiện CRC sai', () => {
    const d = Buffer.from('dữ liệu');
    const archive = openZip(rawZip([{ name: 'x', data: d, crc: 12345 }]));
    assert.equal(code(() => archive.read('x')), 'crc_mismatch');
  });

  it('từ chối entry trùng tên', () => {
    const d = Buffer.from('a');
    assert.equal(code(() => openZip(rawZip([{ name: 'x', data: d, crc: crc32(d) }, { name: 'x', data: d, crc: crc32(d) }]))), 'duplicate_entry');
  });

  it('writeZip không cho ghi tên không an toàn', () => {
    assert.equal(code(() => writeZip([{ name: '../x', data: new Uint8Array() }])), 'unsafe_path');
    const out = writeZip([{ name: 'Metadata/a.txt', data: new TextEncoder().encode('ok') }]);
    assert.equal(openZip(out).readText('Metadata/a.txt'), 'ok');
  });
});
