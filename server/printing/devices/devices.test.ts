import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BambuAdapter } from './bambu';
import { FlashforgeAdapter } from './flashforge';
import { SnapmakerAdapter } from './snapmaker';
import { InMemoryPrinterLock } from './lock';

describe('khoá máy in', () => {
  it('hai yêu cầu trên cùng máy xung đột; hết hạn thì giải phóng', () => {
    let now = 1000;
    const lock = new InMemoryPrinterLock(() => now);
    const a = lock.acquire('ff-1', 'user-a', 'start_print', 5000);
    assert.ok(a.ok);
    const b = lock.acquire('ff-1', 'user-b', 'start_print', 5000);
    assert.equal(b.ok, false);
    if (!b.ok) assert.equal(b.conflict.holder, 'user-a');
    assert.ok(lock.acquire('ff-2', 'user-b', 'start_print', 5000).ok, 'máy khác không bị ảnh hưởng');
    now += 5001;
    assert.ok(lock.acquire('ff-1', 'user-b', 'start_print', 5000).ok);
  });

  it('release/renew đúng lease', () => {
    const lock = new InMemoryPrinterLock();
    const a = lock.acquire('p', 'x', 'start_print', 1000);
    assert.ok(a.ok);
    if (!a.ok) return;
    assert.equal(lock.release('p', 'sai-id'), false);
    assert.ok(lock.renew('p', a.lease.leaseId, 2000));
    assert.equal(lock.release('p', a.lease.leaseId), true);
    assert.equal(lock.current('p'), null);
  });
});

describe('adapter thiết bị', () => {
  for (const adapter of [new BambuAdapter(), new FlashforgeAdapter(), new SnapmakerAdapter()]) {
    it(`${adapter.id}: mọi khả năng là planned, không giả kết nối`, () => {
      const info = adapter.info();
      assert.equal(info.connection, 'not_connected');
      assert.ok(info.capabilities.every((c) => c.status === 'planned'));
      assert.ok(info.capabilities.filter((c) => ['start_print', 'heat', 'move'].includes(c.action)).every((c) => c.requiresApproval));
    });

    it(`${adapter.id}: cần phê duyệt; yêu cầu in thứ hai xung đột; không thực thi thật`, () => {
      const lock = new InMemoryPrinterLock();
      const rejected = adapter.requestAction({ printerId: 'm1', action: 'start_print', approved: false, requestedBy: 'a' }, lock);
      assert.equal(rejected.status, 'rejected_not_approved');
      const first = adapter.requestAction({ printerId: 'm1', action: 'start_print', approved: true, requestedBy: 'a' }, lock);
      assert.equal(first.status, 'planned');
      if (first.status === 'planned') assert.equal(first.executed, false);
      const second = adapter.requestAction({ printerId: 'm1', action: 'start_print', approved: true, requestedBy: 'b' }, lock);
      assert.equal(second.status, 'conflict');
    });
  }

  it('Flashforge: ghi chú host_type đọc từ profile chính thức', () => {
    const doc = new FlashforgeAdapter().info().documentation.join(' ');
    assert.ok(doc.includes('host_type = "octoprint"'));
    assert.ok(doc.includes('CHƯA được xác minh'));
  });

  it('in thật trên Flashforge Creator 5 / 5 Pro', { skip: 'KHÔNG CHẠY: hardware test — chưa có máy và tài liệu giao thức công khai' }, () => {});
  it('gia nhiệt / di chuyển trục trên máy thật', { skip: 'KHÔNG CHẠY: hardware test — thao tác vật lý ngoài phạm vi' }, () => {});
});
