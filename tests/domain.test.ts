import assert from 'node:assert/strict';
import test from 'node:test';
import { parseOrders } from '../packages/adapters/orders-csv.js';
import { adsProposal, profit, unallocated } from '../packages/domain/index.js';

test('giữ đơn, chiến dịch và chuyển kho không cấp thêm quyền bán',()=>{
  assert.equal(unallocated({onHand:20,orders:3,campaigns:4,safety:2,allocated:5,transfer:1}),5);
  assert.equal(unallocated({onHand:1,orders:3,campaigns:4,safety:2,allocated:5,transfer:1}),-14);
});

test('doanh thu đã trừ voucher và hoàn giữ nguyên cơ sở tính',()=>{
  const result=profit({revenue:1000,basis:'NET_AFTER_VOUCHERS_AND_REFUNDS',status:'RECONCILED',
    shopVoucher:100,refunds:100,cost:400,platformFees:50,paymentFees:30,affiliate:20,fulfillment:70,ads:120,fixed:90});
  assert.deepEqual([result.netRevenue,result.contribution,result.afterFixed],[1000,310,220]);
});

test('cấm đề xuất tăng ngân sách khi thông tin cũ hoặc thiếu bằng chứng',()=>{
  const decision=adsProposal({currentDaily:100,proposedDaily:110,maxDaily:200,maxMonthly:10000,
    spentThisMonth:0,remainingDays:20,maxIncreasePercent:20,margin:null,minMargin:.1,
    available:100,minAvailable:10,observedAt:'2026-01-01T10:00:00Z',observationHours:50,minObservationHours:24,
    hasVerifiedFeesAndCosts:false,autoBudgetVerifiedDisabled:false},Date.parse('2026-01-04T10:00:00Z'));
  assert.equal(decision.decision,'BLOCKED');
  assert.equal(decision.reasons.length,3);
});

test('CSV từ chối dòng trùng, cột ngoài hợp đồng và tệp rỗng',()=>{
  const header='order_id,status,updated_at,product_id,variant_id,quantity\n';
  const line='D1,OPEN,2026-01-01T00:00:00+07:00,P1,V1,1\n';
  assert.equal(parseOrders(header+line)[0]!.updatedAt,'2025-12-31T17:00:00.000Z');
  assert.throws(()=>parseOrders(header+line+line));
  assert.throws(()=>parseOrders(header.trimEnd()+',customer\n'+line.trimEnd()+',do not store'));
  assert.throws(()=>parseOrders(header));
});
