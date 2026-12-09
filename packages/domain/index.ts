import type { z } from 'zod';
import type { adsInput, profitInput } from '../contracts/index.js';

export function unallocated(stock: {
  onHand: number; orders: number; campaigns: number; safety: number; allocated: number; transfer: number;
}) {
  return stock.onHand - stock.orders - stock.campaigns - stock.safety - stock.allocated - stock.transfer;
}

export function profit(value: z.infer<typeof profitInput>) {
  const adjustments = value.basis === 'GROSS' ? value.shopVoucher + value.refunds : 0;
  const netRevenue = value.revenue - adjustments;
  const beforeAds = netRevenue - value.cost - value.platformFees - value.paymentFees - value.affiliate - value.fulfillment;
  return {
    status: value.status, netRevenue, beforeAds, contribution: beforeAds - value.ads,
    afterFixed: beforeAds - value.ads - value.fixed,
    breakEvenRoas: netRevenue > 0 && beforeAds > 0 ? netRevenue / beforeAds : null,
  };
}

export function adsProposal(value: z.infer<typeof adsInput>, now = Date.now()) {
  const reasons: string[] = [];
  if (value.proposedDaily > value.maxDaily) reasons.push('Vượt trần ngân sách ngày.');
  if (value.spentThisMonth + value.proposedDaily * value.remainingDays > value.maxMonthly)
    reasons.push('Dự chi vượt trần tháng.');
  if (value.proposedDaily > value.currentDaily) {
    if (value.proposedDaily > value.currentDaily * (1 + value.maxIncreasePercent / 100))
      reasons.push('Mức tăng vượt chính sách.');
    if (value.margin === null || value.margin < value.minMargin || !value.hasVerifiedFeesAndCosts)
      reasons.push('Biên lợi nhuận, giá vốn hoặc phí thiếu bằng chứng.');
    if (value.available < value.minAvailable) reasons.push('Tồn khả dụng thấp.');
    const age = now - Date.parse(value.observedAt);
    if (age < 0 || age > 86_400_000 || value.observationHours < value.minObservationHours)
      reasons.push('Dữ liệu cũ hoặc chưa đủ thời gian quan sát.');
    if (!value.autoBudgetVerifiedDisabled) reasons.push('Chưa xác nhận sàn đã tắt tự tăng ngân sách.');
  }
  return { decision: reasons.length ? 'BLOCKED' : 'READY_FOR_REVIEW', reasons };
}
