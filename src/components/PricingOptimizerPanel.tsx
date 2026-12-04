import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { calculateOptimalPricing } from '../../shared/pricingEngine';
import type {
  PricingInput,
  PricingOptimizationResult,
  ProductItem,
} from '../../shared/types';

interface PricingOptimizerPanelProps {
  products: ProductItem[];
  initialProductId?: string;
  onApplyPrice: (productId: string, newPriceVnd: number) => Promise<void>;
}

export function PricingOptimizerPanel({
  products,
  initialProductId,
  onApplyPrice,
}: PricingOptimizerPanelProps) {
  const [selectedProductId, setSelectedProductId] = useState<string>(
    initialProductId || products[0]?.id || ''
  );

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0],
    [products, selectedProductId]
  );

  const [cogsVnd, setCogsVnd] = useState<number>(selectedProduct?.cogsVnd || 118000);
  const [packagingVnd, setPackagingVnd] = useState<number>(
    selectedProduct?.packagingCostVnd || 14000
  );
  const [shippingSubsidyVnd, setShippingSubsidyVnd] = useState<number>(
    selectedProduct?.shippingSubsidyVnd || 15000
  );
  const [platformFeePercent, setPlatformFeePercent] = useState<number>(8.5);
  const [paymentFeePercent, setPaymentFeePercent] = useState<number>(2.0);
  const [dailyAdBudgetVnd, setDailyAdBudgetVnd] = useState<number>(1500000);
  const [estimatedCpcVnd, setEstimatedCpcVnd] = useState<number>(2050);
  const [baseConversionRatePercent, setBaseConversionRatePercent] =
    useState<number>(3.1);
  const [competitorAvgPriceVnd, setCompetitorAvgPriceVnd] = useState<number>(
    selectedProduct?.currentPriceVnd || 295000
  );
  const [targetMinMarginPercent, setTargetMinMarginPercent] = useState<number>(16);
  const [appliedBanner, setAppliedBanner] = useState<string>('');

  useEffect(() => {
    if (initialProductId) {
      setSelectedProductId(initialProductId);
    }
  }, [initialProductId]);

  useEffect(() => {
    if (!selectedProduct) return;
    setCogsVnd(selectedProduct.cogsVnd);
    setPackagingVnd(selectedProduct.packagingCostVnd);
    setShippingSubsidyVnd(selectedProduct.shippingSubsidyVnd);
    setCompetitorAvgPriceVnd(selectedProduct.currentPriceVnd);
  }, [selectedProduct]);

  const pricingInput: PricingInput = useMemo(
    () => ({
      cogsVnd,
      packagingVnd,
      shippingSubsidyVnd,
      platformFeePercent,
      paymentFeePercent,
      dailyAdBudgetVnd,
      estimatedCpcVnd,
      baseConversionRatePercent,
      competitorAvgPriceVnd,
      targetMinMarginPercent,
    }),
    [
      cogsVnd,
      packagingVnd,
      shippingSubsidyVnd,
      platformFeePercent,
      paymentFeePercent,
      dailyAdBudgetVnd,
      estimatedCpcVnd,
      baseConversionRatePercent,
      competitorAvgPriceVnd,
      targetMinMarginPercent,
    ]
  );

  const result: PricingOptimizationResult = useMemo(
    () => calculateOptimalPricing(pricingInput),
    [pricingInput]
  );

  const maxChartProfit = Math.max(
    1,
    ...result.priceCurvePoints.map((pt) => Math.max(0, pt.totalDailyNetProfitVnd))
  );

  const handleSelectTier = async (price: number, label: string) => {
    if (!selectedProduct) return;
    await onApplyPrice(selectedProduct.id, price);
    setAppliedBanner(
      `Đã áp dụng "${label}" (${price.toLocaleString('vi-VN')}đ) cho "${selectedProduct.name}" và đồng bộ sang Studio Chạy Ads!`
    );
  };

  return (
    <div>
      <div className="page-header-row" style={{ marginBottom: 22 }}>
        <div>
          <h1 className="page-h1">
            Tối Ưu Chi Phí Quảng Cáo & Đề Xuất Giá Bán Có Lời
          </h1>
          <p className="page-lead">
            Mô hình độ co giãn cầu theo giá (Price Elasticity) kết hợp CPA quảng cáo thực tế trên Facebook, Shopee, TikTok: tìm ra mức giá bán{' '}
            <strong>sau khi trừ hết giá vốn + phí sàn + chi phí quảng cáo vẫn lãi ròng</strong> nhưng vẫn đủ sức hút kéo lượng truy cập và tỷ lệ chốt đơn cao.
          </p>
        </div>
      </div>

      {appliedBanner && (
        <div className="toast-banner" style={{ marginBottom: 18 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={16} /> {appliedBanner}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setAppliedBanner('')}
          >
            Đóng
          </button>
        </div>
      )}

      {/* Break-even Summary Strip */}
      <div className="grid-kpi-4" style={{ marginBottom: 22 }}>
        <div className="kpi-tile">
          <div className="kpi-label">Giá sàn hòa vốn (Chưa tính Ads)</div>
          <div className="kpi-value">
            {result.breakEvenMinPriceBeforeAdsVnd.toLocaleString('vi-VN')}đ
          </div>
          <div className="kpi-footnote">Bù đắp Giá vốn + Đóng gói + Phí sàn</div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-label">
            <span>Giá sàn an toàn (Đã tính Ads)</span>
            <ShieldAlert size={14} style={{ color: 'var(--semantic-amber)' }} />
          </div>
          <div className="kpi-value">
            {result.safeFloorPriceWithAdsVnd.toLocaleString('vi-VN')}đ
          </div>
          <div className="kpi-footnote">Bán thấp hơn mức này sẽ âm tiền quảng cáo</div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-label">CPA tối đa cho phép (Điểm ngọt)</div>
          <div className="kpi-value" style={{ color: 'var(--semantic-profit)' }}>
            {result.maxAllowableCpaAtSweetSpotVnd.toLocaleString('vi-VN')}đ
          </div>
          <div className="kpi-footnote">Chi phí Ads tối đa trên 1 đơn hàng để không lỗ</div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-label">ROAS Hòa vốn tối thiểu</div>
          <div className="kpi-value">{result.breakEvenRoas}x</div>
          <div className="kpi-footnote">Mục tiêu vận hành khuyến nghị: &gt; {(result.breakEvenRoas * 1.45).toFixed(2)}x</div>
        </div>
      </div>

      <div className="grid-2-col" style={{ marginBottom: 24 }}>
        {/* Cost & Ad Parameters Form */}
        <div className="surface-panel">
          <div className="surface-header">
            <div>
              <h2 className="surface-title">Thông Số Giá Vốn, Phí Sàn & Hiệu Suất Ads</h2>
              <p className="surface-subtitle">
                Thay đổi bất kỳ con số nào để tính lại ngay lập tức 3 chiến lược giá
              </p>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="opt-product-select">
              Chọn sản phẩm phân tích
            </label>
            <select
              id="opt-product-select"
              className="select-box"
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.sku}] {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid-equal-2">
            <div className="field-group">
              <label className="field-label" htmlFor="inp-cogs">
                Giá vốn nhập / sản xuất (VNĐ)
              </label>
              <input
                id="inp-cogs"
                type="number"
                step={1000}
                className="input-box mono"
                value={cogsVnd}
                onChange={(e) => setCogsVnd(Number(e.target.value))}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="inp-pack">
                Chi phí hộp quà / đóng gói (VNĐ)
              </label>
              <input
                id="inp-pack"
                type="number"
                step={1000}
                className="input-box mono"
                value={packagingVnd}
                onChange={(e) => setPackagingVnd(Number(e.target.value))}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="inp-ship">
                Trợ giá Freeship cho khách (VNĐ)
              </label>
              <input
                id="inp-ship"
                type="number"
                step={1000}
                className="input-box mono"
                value={shippingSubsidyVnd}
                onChange={(e) => setShippingSubsidyVnd(Number(e.target.value))}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="inp-comp-price">
                Giá trung bình đối thủ đang bán (VNĐ)
              </label>
              <input
                id="inp-comp-price"
                type="number"
                step={1000}
                className="input-box mono"
                value={competitorAvgPriceVnd}
                onChange={(e) => setCompetitorAvgPriceVnd(Number(e.target.value))}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="inp-plat-fee">
                Phí sàn TMĐT (%) — Shopee/TikTok/FB
              </label>
              <input
                id="inp-plat-fee"
                type="number"
                step={0.5}
                className="input-box mono"
                value={platformFeePercent}
                onChange={(e) => setPlatformFeePercent(Number(e.target.value))}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="inp-pay-fee">
                Phí thanh toán / hoàn hàng dự phòng (%)
              </label>
              <input
                id="inp-pay-fee"
                type="number"
                step={0.5}
                className="input-box mono"
                value={paymentFeePercent}
                onChange={(e) => setPaymentFeePercent(Number(e.target.value))}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="inp-cpc">
                CPC ước tính mỗi lượt click (VNĐ)
              </label>
              <input
                id="inp-cpc"
                type="number"
                step={100}
                className="input-box mono"
                value={estimatedCpcVnd}
                onChange={(e) => setEstimatedCpcVnd(Number(e.target.value))}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="inp-cvr">
                Tỷ lệ chuyển đổi chuẩn ngành (%)
              </label>
              <input
                id="inp-cvr"
                type="number"
                step={0.1}
                className="input-box mono"
                value={baseConversionRatePercent}
                onChange={(e) => setBaseConversionRatePercent(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="grid-equal-2">
            <div className="field-group" style={{ marginBottom: 0 }}>
              <label className="field-label" htmlFor="inp-budget">
                Ngân sách Ads / ngày (VNĐ)
              </label>
              <input
                id="inp-budget"
                type="number"
                step={100000}
                className="input-box mono"
                value={dailyAdBudgetVnd}
                onChange={(e) => setDailyAdBudgetVnd(Number(e.target.value))}
              />
            </div>

            <div className="field-group" style={{ marginBottom: 0 }}>
              <label className="field-label" htmlFor="inp-target-margin">
                Biên lãi ròng mong muốn tối thiểu (%)
              </label>
              <input
                id="inp-target-margin"
                type="number"
                step={1}
                className="input-box mono"
                value={targetMinMarginPercent}
                onChange={(e) => setTargetMinMarginPercent(Number(e.target.value))}
              />
            </div>
          </div>
        </div>

        {/* Visual Demand & Total Net Profit Curve */}
        <div className="surface-panel">
          <div className="surface-header">
            <div>
              <h2 className="surface-title">
                Đường Cong Cân Bằng: Sản Lượng Đơn vs Tổng Lãi Ròng / Ngày
              </h2>
              <p className="surface-subtitle">
                Giá quá thấp làm mỏng biên lãi; giá quá cao làm tụt CTR/CVR khiến CPA tăng vọt
              </p>
            </div>
            <TrendingUp size={18} style={{ color: 'var(--semantic-profit)' }} />
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              gap: 4,
              height: 235,
              width: '100%',
              overflow: 'hidden',
              padding: '16px 4px 12px',
              borderBottom: '1px solid var(--border-hairline)',
            }}
          >
            {result.priceCurvePoints.map((pt) => {
              const positiveProfit = Math.max(0, pt.totalDailyNetProfitVnd);
              const barHeightPercent = Math.max(
                6,
                Math.round((positiveProfit / maxChartProfit) * 100)
              );
              const isLoss = pt.totalDailyNetProfitVnd <= 0;
              return (
                <div
                  key={pt.priceVnd}
                  style={{
                    flex: '1 1 0%',
                    minWidth: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    height: '100%',
                    justifyContent: 'flex-end',
                    gap: 5,
                  }}
                  title={`Giá ${pt.priceVnd.toLocaleString('vi-VN')}đ → ${pt.dailyOrders} đơn/ngày | Lãi ròng: ${pt.totalDailyNetProfitVnd.toLocaleString('vi-VN')}đ/ngày`}
                >
                  <span
                    className="mono"
                    style={{ fontSize: 9.5, color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}
                  >
                    {Math.round(pt.dailyOrders)}đ
                  </span>
                  <div
                    style={{
                      width: '78%',
                      maxWidth: 26,
                      height: `${barHeightPercent}%`,
                      borderRadius: '5px 5px 2px 2px',
                      background: isLoss
                        ? 'hsl(0, 65%, 72%)'
                        : 'var(--semantic-profit)',
                      transition: 'height 220ms ease',
                    }}
                  />
                  <span
                    className="mono"
                    style={{
                      fontSize: 9.5,
                      color: 'var(--text-secondary)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {Math.round(pt.priceVnd / 1000)}k
                  </span>
                </div>
              );
            })}
          </div>

          <div
            style={{
              marginTop: 18,
              padding: 14,
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-surface-muted)',
              fontSize: 12.5,
              color: 'var(--text-secondary)',
            }}
          >
            <strong>Giải thích thuật toán:</strong> Cột màu xanh thể hiện{' '}
            <strong>Tổng tiền lãi ròng bỏ túi mỗi ngày</strong> sau khi đã trừ toàn bộ giá vốn, đóng gói, phí sàn và ngân sách quảng cáo. Phía trên mỗi cột là sản lượng đơn hàng dự kiến đạt được ở mức giá đó.
          </div>
        </div>
      </div>

      {/* 3 Strategic Recommendations */}
      <div className="grid-3-col">
        {result.recommendations.map((rec) => {
          const isSweet = rec.tierKey === 'optimal_sweet_spot';
          return (
            <div
              key={rec.tierKey}
              className={`pricing-tier-row ${isSweet ? 'recommended' : ''}`}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span
                  className={`badge ${
                    isSweet
                      ? 'badge-terracotta'
                      : rec.tierKey === 'traffic_magnet'
                        ? 'badge-info'
                        : 'badge-profit'
                  }`}
                >
                  {isSweet && <Sparkles size={12} />} {rec.badge}
                </span>
                <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                  ROAS {rec.roas}x
                </span>
              </div>

              <div>
                <h3 style={{ fontSize: 15.5, fontWeight: 700 }}>{rec.label}</h3>
                <div
                  className="mono"
                  style={{
                    fontSize: 28,
                    fontWeight: 700,
                    marginTop: 6,
                    color: isSweet ? 'var(--accent-primary)' : 'var(--text-primary)',
                  }}
                >
                  {rec.suggestedPriceVnd.toLocaleString('vi-VN')}đ
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 2 }}>
                  {rec.discountVsCompetitorPercent >= 0
                    ? `Rẻ hơn trung bình đối thủ ${rec.discountVsCompetitorPercent}% (Rất hút click)`
                    : `Cao hơn trung bình thị trường ${Math.abs(rec.discountVsCompetitorPercent)}%`}
                </div>
              </div>

              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                {rec.rationale}
              </p>

              <div className="pricing-breakdown-list">
                <div className="pricing-breakdown-item">
                  <span>Truy cập / ngày:</span>
                  <strong className="mono">{rec.estimatedDailyClicks} click ({rec.estimatedCtrPercent}%)</strong>
                </div>
                <div className="pricing-breakdown-item">
                  <span>Lượng mua dự kiến:</span>
                  <strong className="mono">{rec.estimatedDailyOrders} đơn ({rec.estimatedCvrPercent}%)</strong>
                </div>
                <div className="pricing-breakdown-item">
                  <span>CPA Ads / 1 đơn:</span>
                  <span className="mono">-{rec.adCostPerOrderVnd.toLocaleString('vi-VN')}đ</span>
                </div>
                <div className="pricing-breakdown-item">
                  <span>Phí sàn / 1 đơn:</span>
                  <span className="mono">-{rec.platformFeesVnd.toLocaleString('vi-VN')}đ</span>
                </div>
                <div
                  className="pricing-breakdown-item"
                  style={{ color: 'var(--semantic-profit)', fontWeight: 700, paddingTop: 4 }}
                >
                  <span>Lãi ròng / đơn:</span>
                  <span className="mono">
                    +{rec.netProfitPerUnitVnd.toLocaleString('vi-VN')}đ ({rec.netMarginPercent}%)
                  </span>
                </div>
                <div
                  className="pricing-breakdown-item"
                  style={{ color: 'var(--text-primary)', fontWeight: 700 }}
                >
                  <span>Lãi ròng 30 ngày:</span>
                  <span className="mono">
                    +{rec.estimatedMonthlyNetProfitVnd.toLocaleString('vi-VN')}đ
                  </span>
                </div>
              </div>

              <button
                id={`btn-apply-tier-${rec.tierKey}`}
                type="button"
                className={`btn ${isSweet ? 'btn-primary' : 'btn-secondary'}`}
                style={{ marginTop: 'auto', width: '100%' }}
                onClick={() => handleSelectTier(rec.suggestedPriceVnd, rec.label)}
              >
                Áp Dụng Mức Giá Này
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
