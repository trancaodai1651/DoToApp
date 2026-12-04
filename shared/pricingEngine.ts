import type {
  AdsPlatform,
  AudienceTargeting,
  PricingInput,
  PricingOptimizationResult,
  PricingTierRecommendation,
} from './types';

function roundToRetailVnd(rawPrice: number): number {
  if (rawPrice <= 0) return 19000;
  const roundedThousand = Math.ceil(rawPrice / 1000) * 1000;
  const remainderTenThousand = roundedThousand % 10000;
  if (remainderTenThousand >= 7000 || remainderTenThousand === 0) {
    return Math.max(9000, Math.floor(roundedThousand / 10000) * 10000 + 9000);
  }
  if (remainderTenThousand >= 3000 && remainderTenThousand <= 6000) {
    return Math.floor(roundedThousand / 10000) * 10000 + 5000;
  }
  return roundedThousand;
}

export function estimateTargetingBenchmarks(
  platforms: AdsPlatform[],
  targeting: AudienceTargeting
): {
  estimatedCpcVnd: number;
  estimatedBaseCvrPercent: number;
  platformFeePercent: number;
  audienceReachEstimate: number;
} {
  const activePlatforms: AdsPlatform[] = platforms.length > 0 ? platforms : ['facebook'];

  const platformProfiles: Record<
    AdsPlatform,
    { cpc: number; cvr: number; fee: number; baseReach: number }
  > = {
    facebook: { cpc: 2450, cvr: 2.35, fee: 3.5, baseReach: 420000 },
    tiktok: { cpc: 1850, cvr: 2.95, fee: 8.5, baseReach: 510000 },
    shopee: { cpc: 1650, cvr: 4.4, fee: 11.5, baseReach: 290000 },
  };

  let avgCpc = 0;
  let avgCvr = 0;
  let avgFee = 0;
  let reachSum = 0;

  for (const p of activePlatforms) {
    avgCpc += platformProfiles[p].cpc;
    avgCvr += platformProfiles[p].cvr;
    avgFee += platformProfiles[p].fee;
    reachSum += platformProfiles[p].baseReach;
  }

  avgCpc /= activePlatforms.length;
  avgCvr /= activePlatforms.length;
  avgFee /= activePlatforms.length;

  // Geo-radius precision effect: tighter local pin increases relevance & CVR
  const radiusKm = Math.max(1, targeting.geoPin.radiusKm);
  const radiusCvrBoost = radiusKm <= 10 ? 1.18 : radiusKm <= 25 ? 1.09 : radiusKm <= 50 ? 1.02 : 0.96;
  const radiusReachFactor = Math.min(1.4, Math.pow(radiusKm / 20, 0.72));

  // Device purchasing power adjustment
  const hasIosOrMac =
    targeting.devices.includes('ios') || targeting.devices.includes('macos_desktop');
  const deviceCpcFactor = hasIosOrMac ? 1.12 : 0.94;
  const deviceCvrFactor = hasIosOrMac ? 1.11 : 1.0;

  // Age span focus adjustment
  const ageSpan = Math.max(5, targeting.ageMax - targeting.ageMin);
  const ageFocusBoost = ageSpan <= 18 ? 1.08 : ageSpan <= 30 ? 1.03 : 0.97;

  // Gender specificity adjustment
  const genderBoost = targeting.genders !== 'all' ? 1.06 : 1.0;

  const regionFactor = Math.max(0.6, Math.min(1.8, targeting.regions.length * 0.45));

  return {
    estimatedCpcVnd: Math.round(avgCpc * deviceCpcFactor),
    estimatedBaseCvrPercent: Number(
      (avgCvr * radiusCvrBoost * deviceCvrFactor * ageFocusBoost * genderBoost).toFixed(2)
    ),
    platformFeePercent: Number(avgFee.toFixed(1)),
    audienceReachEstimate: Math.round(reachSum * radiusReachFactor * regionFactor),
  };
}

interface SimulatedPricePoint {
  priceVnd: number;
  ctrPercent: number;
  cvrPercent: number;
  effectiveCpcVnd: number;
  dailyClicks: number;
  dailyOrders: number;
  cpaVnd: number;
  platformFeesVnd: number;
  netProfitPerUnitVnd: number;
  netMarginPercent: number;
  totalDailyNetProfitVnd: number;
  roas: number;
}

function evaluatePricePoint(priceVnd: number, input: PricingInput): SimulatedPricePoint {
  const fixedUnitCost = input.cogsVnd + input.packagingVnd + input.shippingSubsidyVnd;
  const totalFeeRate = Math.min(0.45, (input.platformFeePercent + input.paymentFeePercent) / 100);
  const referenceMarketPrice = Math.max(fixedUnitCost * 1.35, input.competitorAvgPriceVnd);

  const relativePrice = priceVnd / referenceMarketPrice;

  // Price elasticity: attractive pricing lifts both CTR & Checkout CVR
  const ctrMultiplier = Math.max(0.52, Math.min(1.85, Math.pow(relativePrice, -0.92)));
  const cvrMultiplier = Math.max(0.32, Math.min(2.25, Math.pow(relativePrice, -1.88)));

  const ctrPercent = 2.5 * ctrMultiplier;
  const cvrPercent = input.baseConversionRatePercent * cvrMultiplier;

  // Better CTR lowers auction CPC on Meta/TikTok/Shopee Ads
  const effectiveCpcVnd = input.estimatedCpcVnd * Math.pow(2.5 / ctrPercent, 0.32);

  const dailyClicks = input.dailyAdBudgetVnd / Math.max(300, effectiveCpcVnd);
  const dailyOrders = dailyClicks * (cvrPercent / 100);
  const cpaVnd = effectiveCpcVnd / Math.max(0.002, cvrPercent / 100);
  const platformFeesVnd = priceVnd * totalFeeRate;

  const netProfitPerUnitVnd = priceVnd - fixedUnitCost - platformFeesVnd - cpaVnd;
  const netMarginPercent = (netProfitPerUnitVnd / priceVnd) * 100;
  const totalDailyNetProfitVnd = dailyOrders * netProfitPerUnitVnd;
  const dailyRevenue = dailyOrders * priceVnd;
  const roas = dailyRevenue / Math.max(1, input.dailyAdBudgetVnd);

  return {
    priceVnd,
    ctrPercent,
    cvrPercent,
    effectiveCpcVnd,
    dailyClicks,
    dailyOrders,
    cpaVnd,
    platformFeesVnd,
    netProfitPerUnitVnd,
    netMarginPercent,
    totalDailyNetProfitVnd,
    roas,
  };
}

export function calculateOptimalPricing(input: PricingInput): PricingOptimizationResult {
  const fixedUnitCost = input.cogsVnd + input.packagingVnd + input.shippingSubsidyVnd;
  const totalFeeRate = Math.min(0.45, (input.platformFeePercent + input.paymentFeePercent) / 100);

  // Minimum price before ads just to cover COGS + packaging + platform fees
  const breakEvenMinPriceBeforeAdsVnd = Math.ceil(fixedUnitCost / Math.max(0.2, 1 - totalFeeRate));

  const scanMin = Math.max(15000, Math.floor((breakEvenMinPriceBeforeAdsVnd * 1.05) / 1000) * 1000);
  const scanMax = Math.max(
    scanMin + 120000,
    Math.ceil((Math.max(input.competitorAvgPriceVnd, breakEvenMinPriceBeforeAdsVnd * 2.2) * 1.65) / 1000) *
      1000
  );
  const step = Math.max(1000, Math.round((scanMax - scanMin) / 90 / 1000) * 1000);

  const points: SimulatedPricePoint[] = [];
  for (let p = scanMin; p <= scanMax; p += step) {
    points.push(evaluatePricePoint(p, input));
  }

  const profitablePoints = points.filter((pt) => pt.netProfitPerUnitVnd > 0);
  const safeFloorPriceWithAdsVnd =
    profitablePoints.length > 0
      ? roundToRetailVnd(profitablePoints[0].priceVnd)
      : roundToRetailVnd(
          (fixedUnitCost + input.estimatedCpcVnd / Math.max(0.005, input.baseConversionRatePercent / 100)) /
            Math.max(0.2, 1 - totalFeeRate) *
            1.08
        );

  // 1. Optimal Sweet-Spot: Maximizes total daily net profit while meeting target margin if feasible
  const targetCandidates = profitablePoints.filter(
    (pt) => pt.netMarginPercent >= Math.max(5, input.targetMinMarginPercent * 0.75)
  );
  const poolForSweetSpot = targetCandidates.length > 0 ? targetCandidates : profitablePoints;

  let sweetRawPrice = safeFloorPriceWithAdsVnd + 20000;
  if (poolForSweetSpot.length > 0) {
    const best = poolForSweetSpot.reduce((acc, cur) =>
      cur.totalDailyNetProfitVnd > acc.totalDailyNetProfitVnd ? cur : acc
    );
    sweetRawPrice = roundToRetailVnd(best.priceVnd);
  }

  // 2. Traffic Magnet: Lower price than Sweet-Spot, still strictly profitable (>6% net margin), highest order volume
  const trafficPool = profitablePoints.filter(
    (pt) => pt.netMarginPercent >= Math.max(5, Math.min(10, input.targetMinMarginPercent * 0.55))
  );
  let trafficRawPrice = Math.max(safeFloorPriceWithAdsVnd, sweetRawPrice - 20000);
  if (trafficPool.length > 0) {
    const highestVolume = trafficPool.reduce((acc, cur) =>
      cur.dailyOrders > acc.dailyOrders ? cur : acc
    );
    trafficRawPrice = roundToRetailVnd(highestVolume.priceVnd);
  }
  if (trafficRawPrice >= sweetRawPrice) {
    const fallbackTraffic = roundToRetailVnd(sweetRawPrice * 0.91);
    const checkFallback = evaluatePricePoint(fallbackTraffic, input);
    if (checkFallback.netProfitPerUnitVnd > 0) {
      trafficRawPrice = fallbackTraffic;
    }
  }

  // 3. Margin Shield: Higher unit profit & buffer against CPA spikes (~12-16% above Sweet-Spot)
  const shieldRawPrice = roundToRetailVnd(Math.max(sweetRawPrice + 20000, sweetRawPrice * 1.14));

  const buildTier = (
    tierKey: PricingTierRecommendation['tierKey'],
    label: string,
    badge: string,
    priceVnd: number,
    rationale: string
  ): PricingTierRecommendation => {
    const sim = evaluatePricePoint(priceVnd, input);
    const discountVsComp =
      ((input.competitorAvgPriceVnd - priceVnd) / Math.max(1, input.competitorAvgPriceVnd)) * 100;

    return {
      tierKey,
      label,
      badge,
      suggestedPriceVnd: priceVnd,
      discountVsCompetitorPercent: Number(discountVsComp.toFixed(1)),
      estimatedCtrPercent: Number(sim.ctrPercent.toFixed(2)),
      estimatedCvrPercent: Number(sim.cvrPercent.toFixed(2)),
      estimatedDailyClicks: Math.round(sim.dailyClicks),
      estimatedDailyOrders: Number(sim.dailyOrders.toFixed(1)),
      adCostPerOrderVnd: Math.round(sim.cpaVnd),
      platformFeesVnd: Math.round(sim.platformFeesVnd),
      netProfitPerUnitVnd: Math.round(sim.netProfitPerUnitVnd),
      netMarginPercent: Number(sim.netMarginPercent.toFixed(1)),
      estimatedDailyNetProfitVnd: Math.round(sim.totalDailyNetProfitVnd),
      estimatedMonthlyNetProfitVnd: Math.round(sim.totalDailyNetProfitVnd * 30),
      roas: Number(sim.roas.toFixed(2)),
      rationale,
    };
  };

  const trafficTier = buildTier(
    'traffic_magnet',
    'Giá Mồi Hút Traffic & Đơn Đầu Phễu',
    'Tối đa lượt click & đơn hàng',
    trafficRawPrice,
    'Giữ biên lãi mỏng an toàn sau khi trừ hết giá vốn, phí sàn và CPA để kéo CTR cao, đẩy thuật toán phân phối mạnh trên Shopee/TikTok/Facebook.'
  );

  const sweetSpotTier = buildTier(
    'optimal_sweet_spot',
    'Giá Điểm Ngọt Tối Ưu Tổng Lợi Nhuận',
    'Đề xuất bởi AI Optimizer',
    sweetRawPrice,
    'Điểm cân bằng tối ưu trên đường cong cầu: tỷ lệ chuyển đổi vẫn cao hơn mặt bằng đối thủ nhưng tổng tiền lãi ròng thu về mỗi ngày đạt cực đại.'
  );

  const marginShieldTier = buildTier(
    'margin_shield',
    'Giá Bảo Vệ Biên Lãi & Tệp Cao Cấp',
    'An toàn khi giá thầu Ads tăng',
    shieldRawPrice,
    'Dành cho chiến dịch nhắm bán kính gần hoặc tệp iOS/macOS có sức mua cao, tạo đệm lợi nhuận dày để chịu biến động CPM mùa cao điểm.'
  );

  const maxAllowableCpaAtSweetSpotVnd = Math.max(
    0,
    Math.round(
      sweetSpotTier.suggestedPriceVnd * (1 - totalFeeRate) - fixedUnitCost
    )
  );

  const breakEvenRoas = Number(
    (
      sweetSpotTier.suggestedPriceVnd /
      Math.max(1, maxAllowableCpaAtSweetSpotVnd)
    ).toFixed(2)
  );

  // Sample 12 clean curve points for visual chart
  const curveStep = Math.max(1, Math.floor(points.length / 12));
  const priceCurvePoints = points
    .filter((_, idx) => idx % curveStep === 0)
    .slice(0, 12)
    .map((pt) => ({
      priceVnd: pt.priceVnd,
      dailyOrders: Number(pt.dailyOrders.toFixed(1)),
      netProfitPerOrderVnd: Math.round(pt.netProfitPerUnitVnd),
      totalDailyNetProfitVnd: Math.round(pt.totalDailyNetProfitVnd),
    }));

  return {
    breakEvenMinPriceBeforeAdsVnd,
    safeFloorPriceWithAdsVnd,
    breakEvenRoas,
    maxAllowableCpaAtSweetSpotVnd,
    recommendations: [trafficTier, sweetSpotTier, marginShieldTier],
    priceCurvePoints,
  };
}
