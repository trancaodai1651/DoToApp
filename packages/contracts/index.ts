import { z } from 'zod';

export const id = z.string().trim().min(1).max(80);
const skuPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
export const sku = z.string().trim().regex(skuPattern);
export const quantity = z.number().int().min(0).max(100_000_000);
export const units = quantity.min(1);
export const money = z.number().int().min(0).max(1_000_000_000_000);
export const platform = z.enum(['TIKTOK_SHOP', 'SHOPEE']);
export const orderState = z.enum(['OPEN', 'SHIPPED', 'CANCELLED']);
export const role = z.enum(['ADMIN', 'OPERATOR', 'VIEWER']);
export const isoTime = z.iso.datetime({ offset: true });
export const productInput = z.object({
  sku, name: z.string().trim().min(1).max(200), unit: id, warehouse: id,
  cost: money.nullable(), onHand: quantity, safety: quantity,
  components: z.array(z.object({ sku, quantity: units.max(1000) }).strict()).max(50).default([]),
}).strict();
export const mappingInput = z.object({
  platform, shop: id, product: id, variant: id, sku, warehouse: id, unit: id,
}).strict();
export const stockInput = z.object({
  sku, onHand: quantity, safety: quantity, version: z.number().int().min(1),
  reason: z.string().trim().min(4).max(300),
}).strict();
export const allocationInput = z.object({
  sku, platform, shop: id, quantity, version: z.number().int().min(1),
}).strict();
export const importInput = z.object({
  platform, shop: id, observedAt: isoTime, csv: z.string().min(1).max(900_000),
}).strict();
export const orderEvent = z.object({
  orderId: id, state: orderState, updatedAt: isoTime,
  lines: z.array(z.object({ product: id, variant: id, quantity: units }).strict()).min(1).max(100),
}).strict();
export const campaignInput = z.object({
  sku, platform, shop: id, quantity: units, price: money, feesPerUnit: money,
  startsAt: isoTime, endsAt: isoTime, terms: z.string().trim().min(5).max(2000),
}).strict().refine(value => Date.parse(value.startsAt) < Date.parse(value.endsAt), 'Thời gian kết thúc phải sau giờ bắt đầu.');
export const profitInput = z.object({
  revenue: money, cost: money, platformFees: money, paymentFees: money, affiliate: money,
  shopVoucher: money, fulfillment: money, refunds: money, ads: money, fixed: money,
  basis: z.enum(['GROSS', 'NET_AFTER_VOUCHERS_AND_REFUNDS']),
  status: z.enum(['ESTIMATE', 'RECONCILED']),
}).strict();
const nonnegative = quantity;
export const adsInput = z.object({
  currentDaily: money, proposedDaily: money, maxDaily: money, maxMonthly: money,
  spentThisMonth: money, remainingDays: z.number().int().min(1).max(31),
  maxIncreasePercent: z.number().min(0).max(100),
  margin: z.number().min(-1).max(1).nullable(), minMargin: z.number().min(0).max(1),
  available: nonnegative, minAvailable: nonnegative, observedAt: isoTime,
  observationHours: z.number().min(0).max(8760), minObservationHours: z.number().min(1).max(8760),
  hasVerifiedFeesAndCosts: z.boolean(), autoBudgetVerifiedDisabled: z.boolean(),
}).strict();
export const contentInput = z.object({
  channel: z.enum(['YOUTUBE','TIKTOK','THREADS','FACEBOOK_PAGE','INSTAGRAM']),
  account: id, brief: z.string().trim().min(3).max(4000), copy: z.string().trim().min(3).max(10000),
  mediaRights: z.string().trim().min(3).max(1000), scheduledAt: isoTime.nullable(),
}).strict();
export const providerInput = z.object({
  id, provider: z.enum(['CODEX','CLAUDE','ANTIGRAVITY']),
  plan: id, capabilities: z.array(id).min(1).max(30), method: id,
  nodes: z.array(id).max(20), quota: z.number().int().nonnegative().nullable(),
  concurrency: z.number().int().min(1).max(20), timeoutSeconds: z.number().int().min(1).max(3600),
  status: z.enum(['AVAILABLE','UNAVAILABLE','QUOTA_EXHAUSTED','PAUSED']),
}).strict();
export const seoInput = z.object({
  sku, before: z.string().trim().min(1).max(3000),
  verifiedFacts: z.array(z.string().trim().min(1).max(300)).min(1).max(20),
  after: z.string().trim().min(1).max(3000), baseline: z.string().trim().min(1).max(1000),
}).strict();
const channel = z.object({platform,shop:id}).strict();
export const transferInput = z.object({
  sku, source:channel, destination:channel, quantity:units, evidence:z.string().trim().min(5).max(500),
}).strict().refine(value=>value.source.platform!==value.destination.platform||value.source.shop!==value.destination.shop);
export const transferUpdate = z.object({
  action:z.enum(['SOURCE_CONFIRMED','SOURCE_UNCHANGED','DESTINATION_CONFIRMED','UNCERTAIN']),
  evidence:z.string().trim().min(5).max(500),
}).strict();
export type ProductInput = z.infer<typeof productInput>;
export type MappingInput = z.infer<typeof mappingInput>;
export type StockInput = z.infer<typeof stockInput>;
export type AllocationInput = z.infer<typeof allocationInput>;
export type ImportInput = z.infer<typeof importInput>;
export type OrderEvent = z.infer<typeof orderEvent>;
export type Role = z.infer<typeof role>;
