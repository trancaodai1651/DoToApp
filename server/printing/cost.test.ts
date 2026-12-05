import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateCost, CostInputError, parseCostInput } from './cost';

describe('tính giá thành in', () => {
  it('tất định theo công thức', () => {
    const r = calculateCost(
      parseCostInput({
        currency: 'VND',
        filaments: [
          { label: 'PLA đỏ', grams: 120, pricePerKg: 300000 },
          { label: 'PETG', grams: 30, pricePerKg: 400000 },
        ],
        printHours: 5,
        powerWatts: 300,
        electricityPricePerKwh: 3000,
        machinePrice: 30000000,
        machineLifetimeHours: 6000,
        maintenancePerHour: 1000,
        laborHours: 0.5,
        laborRatePerHour: 60000,
        failureRatePercent: 10,
        marginPercent: 30,
      })
    );
    assert.equal(r.filamentCost, 48000); // 0.12×300000 + 0.03×400000
    assert.equal(r.energyKwh, 1.5);
    assert.equal(r.energyCost, 4500);
    assert.equal(r.machineWearCost, 25000); // 30 000 000 / 6000 × 5
    assert.equal(r.maintenanceCost, 5000);
    assert.equal(r.laborCost, 30000);
    assert.equal(r.failureAllowance, 11250); // 10% × 112 500
    assert.equal(r.subtotal, 123750);
    assert.equal(r.margin, 37125);
    assert.equal(r.price, 160875);
  });

  it('kiểm tra đầu vào', () => {
    assert.throws(() => parseCostInput({ filaments: [{ grams: -1, pricePerKg: 1 }] }), CostInputError);
    assert.throws(
      () => parseCostInput({ filaments: [], printHours: 1, powerWatts: 0, electricityPricePerKwh: 0, machinePrice: 10, machineLifetimeHours: 0, maintenancePerHour: 0, laborHours: 0, laborRatePerHour: 0, failureRatePercent: 0, marginPercent: 0 }),
      /machineLifetimeHours/
    );
    assert.throws(() => parseCostInput(null), CostInputError);
  });
});
