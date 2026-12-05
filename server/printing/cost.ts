import type { CostBreakdown, CostInput } from '../../shared/printing/types';

/**
 * Tính giá thành in (tất định, không ước đoán ẩn):
 *   filament   = Σ gram/1000 × giá mỗi kg
 *   điện       = công suất (W) × giờ / 1000 × giá mỗi kWh
 *   hao mòn    = giá máy / tuổi thọ (giờ) × giờ in
 *   bảo trì    = chi phí bảo trì mỗi giờ × giờ in
 *   nhân công  = giờ công × đơn giá
 *   dự phòng hỏng = (tổng trên) × tỉ lệ hỏng %
 *   giá bán    = (tổng + dự phòng) × (1 + biên lợi nhuận %)
 * Làm tròn 2 chữ số thập phân ở từng dòng hiển thị; tổng tính trên giá trị chưa làm tròn.
 */

export class CostInputError extends Error {}

const round2 = (n: number) => Math.round(n * 100) / 100;

function nonNegative(name: string, v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n < 0) throw new CostInputError(`${name} phải là số ≥ 0`);
  return n;
}

export function parseCostInput(body: unknown): CostInput {
  if (!body || typeof body !== 'object') throw new CostInputError('Thiếu dữ liệu');
  const b = body as Record<string, unknown>;
  const filamentsRaw = Array.isArray(b.filaments) ? b.filaments : [];
  if (filamentsRaw.length > 16) throw new CostInputError('Tối đa 16 dòng filament');
  const filaments = filamentsRaw.map((f, i) => {
    const r = (f ?? {}) as Record<string, unknown>;
    return {
      label: typeof r.label === 'string' && r.label.trim() ? r.label.slice(0, 60) : `Filament ${i + 1}`,
      grams: nonNegative(`filaments[${i}].grams`, r.grams),
      pricePerKg: nonNegative(`filaments[${i}].pricePerKg`, r.pricePerKg),
    };
  });
  const lifetime = nonNegative('machineLifetimeHours', b.machineLifetimeHours);
  const input: CostInput = {
    currency: typeof b.currency === 'string' && /^[A-Z]{3}$/.test(b.currency) ? b.currency : 'VND',
    filaments,
    printHours: nonNegative('printHours', b.printHours),
    powerWatts: nonNegative('powerWatts', b.powerWatts),
    electricityPricePerKwh: nonNegative('electricityPricePerKwh', b.electricityPricePerKwh),
    machinePrice: nonNegative('machinePrice', b.machinePrice),
    machineLifetimeHours: lifetime,
    maintenancePerHour: nonNegative('maintenancePerHour', b.maintenancePerHour),
    laborHours: nonNegative('laborHours', b.laborHours),
    laborRatePerHour: nonNegative('laborRatePerHour', b.laborRatePerHour),
    failureRatePercent: nonNegative('failureRatePercent', b.failureRatePercent),
    marginPercent: nonNegative('marginPercent', b.marginPercent),
  };
  if (input.machinePrice > 0 && input.machineLifetimeHours === 0) {
    throw new CostInputError('machineLifetimeHours phải > 0 khi có giá máy');
  }
  if (input.failureRatePercent >= 100) throw new CostInputError('failureRatePercent phải < 100');
  return input;
}

export function calculateCost(input: CostInput): CostBreakdown {
  const filamentLines = input.filaments.map((f) => ({ label: f.label, grams: f.grams, cost: (f.grams / 1000) * f.pricePerKg }));
  const filamentCost = filamentLines.reduce((s, l) => s + l.cost, 0);
  const energyKwh = (input.powerWatts * input.printHours) / 1000;
  const energyCost = energyKwh * input.electricityPricePerKwh;
  const machineWearCost = input.machineLifetimeHours > 0 ? (input.machinePrice / input.machineLifetimeHours) * input.printHours : 0;
  const maintenanceCost = input.maintenancePerHour * input.printHours;
  const laborCost = input.laborHours * input.laborRatePerHour;
  const base = filamentCost + energyCost + machineWearCost + maintenanceCost + laborCost;
  const failureAllowance = base * (input.failureRatePercent / 100);
  const subtotal = base + failureAllowance;
  const margin = subtotal * (input.marginPercent / 100);
  return {
    currency: input.currency,
    filamentCost: round2(filamentCost),
    filamentLines: filamentLines.map((l) => ({ ...l, cost: round2(l.cost) })),
    energyKwh: Math.round(energyKwh * 1000) / 1000,
    energyCost: round2(energyCost),
    machineWearCost: round2(machineWearCost),
    maintenanceCost: round2(maintenanceCost),
    laborCost: round2(laborCost),
    failureAllowance: round2(failureAllowance),
    subtotal: round2(subtotal),
    margin: round2(margin),
    price: round2(subtotal + margin),
  };
}
