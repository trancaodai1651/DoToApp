import { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  MapPin,
  Play,
  Rocket,
  Sliders,
  Smartphone,
  Users,
} from 'lucide-react';
import {
  calculateOptimalPricing,
  estimateTargetingBenchmarks,
} from '../../shared/pricingEngine';
import type {
  AdsCampaign,
  AdsPlatform,
  DeviceTarget,
  ExecutionMode,
  GenderTarget,
  ProductItem,
} from '../../shared/types';

interface AdsCampaignStudioProps {
  products: ProductItem[];
  campaigns: AdsCampaign[];
  onCreateCampaign: (
    payload: Omit<AdsCampaign, 'id' | 'createdAt' | 'metrics'>
  ) => Promise<string[]>;
  onJumpToPricing: (productId: string) => void;
}

const REGION_OPTIONS = [
  'TP. Hồ Chí Minh',
  'Hà Nội',
  'Đà Nẵng',
  'Hải Phòng',
  'Cần Thơ',
  'Bình Dương',
  'Đồng Nai',
  'Khánh Hòa',
];

const AGE_SEGMENTS = ['18-24', '25-34', '35-44', '45-54', '55+'];

const GEO_PRESETS = [
  { label: 'Quận 1 — TP.HCM', lat: 10.7769, lng: 106.7009, x: 58, y: 76 },
  { label: 'Thảo Điền — TP. Thủ Đức', lat: 10.8031, lng: 106.7334, x: 66, y: 72 },
  { label: 'Hoàn Kiếm — Hà Nội', lat: 21.0285, lng: 105.8542, x: 48, y: 22 },
  { label: 'Cầu Giấy — Hà Nội', lat: 21.0362, lng: 105.7906, x: 42, y: 25 },
  { label: 'Hải Châu — Đà Nẵng', lat: 16.0544, lng: 108.2022, x: 64, y: 49 },
  { label: 'Ninh Kiều — Cần Thơ', lat: 10.0452, lng: 105.7469, x: 46, y: 84 },
];

export function AdsCampaignStudio({
  products,
  campaigns,
  onCreateCampaign,
  onJumpToPricing,
}: AdsCampaignStudioProps) {
  const [selectedProductId, setSelectedProductId] = useState<string>(
    products[0]?.id || ''
  );
  const [campaignName, setCampaignName] = useState<string>(
    'Chiến dịch Đẩy Đơn Đa Sàn — Tối Ưu Bán Kính Địa Lý'
  );
  const [platforms, setPlatforms] = useState<AdsPlatform[]>([
    'facebook',
    'shopee',
    'tiktok',
  ]);
  const [executionMode, setExecutionMode] =
    useState<ExecutionMode>('browser_session');
  const [dailyBudgetVnd, setDailyBudgetVnd] = useState<number>(1500000);
  // Mặc định tắt: robot chỉ điền chiến dịch nháp, người dùng tự bấm Publish trên sàn.
  const [autoPublish, setAutoPublish] = useState<boolean>(false);

  // Granular Targeting States
  const [ageMin, setAgeMin] = useState<number>(22);
  const [ageMax, setAgeMax] = useState<number>(40);
  const [ageSegments, setAgeSegments] = useState<string[]>(['18-24', '25-34', '35-44']);
  const [gender, setGender] = useState<GenderTarget>('all');
  const [femaleWeight, setFemaleWeight] = useState<number>(60);
  const [regions, setRegions] = useState<string[]>(['TP. Hồ Chí Minh', 'Hà Nội']);
  const [devices, setDevices] = useState<DeviceTarget[]>([
    'ios',
    'android',
    'macos_desktop',
  ]);
  const [connectionType, setConnectionType] = useState<
    'all' | 'wifi_only' | 'mobile_4g_5g'
  >('all');

  // Geo-Radius Pin State
  const [pinLabel, setPinLabel] = useState<string>('Quận 1 — TP.HCM');
  const [latitude, setLatitude] = useState<number>(10.7769);
  const [longitude, setLongitude] = useState<number>(106.7009);
  const [pinPercentPos, setPinPercentPos] = useState<{ x: number; y: number }>({
    x: 58,
    y: 76,
  });
  const [radiusKm, setRadiusKm] = useState<number>(12);

  const [customSellingPrice, setCustomSellingPrice] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [latestLogs, setLatestLogs] = useState<string[]>([]);
  const [showApiPreview, setShowApiPreview] = useState(false);

  const activeProduct =
    products.find((p) => p.id === selectedProductId) || products[0];

  const targetingObject = useMemo(
    () => ({
      ageMin,
      ageMax,
      ageSegments,
      genders: gender,
      femaleWeightPercent: gender === 'female' ? 100 : gender === 'male' ? 0 : femaleWeight,
      regions,
      devices,
      connectionType,
      geoPin: {
        label: pinLabel,
        latitude,
        longitude,
        radiusKm,
      },
    }),
    [
      ageMin,
      ageMax,
      ageSegments,
      gender,
      femaleWeight,
      regions,
      devices,
      connectionType,
      pinLabel,
      latitude,
      longitude,
      radiusKm,
    ]
  );

  const benchmarks = useMemo(
    () => estimateTargetingBenchmarks(platforms, targetingObject),
    [platforms, targetingObject]
  );

  const livePricingSuggestion = useMemo(() => {
    if (!activeProduct) return null;
    return calculateOptimalPricing({
      cogsVnd: activeProduct.cogsVnd,
      packagingVnd: activeProduct.packagingCostVnd,
      shippingSubsidyVnd: activeProduct.shippingSubsidyVnd,
      platformFeePercent: benchmarks.platformFeePercent,
      paymentFeePercent: 2.0,
      dailyAdBudgetVnd: dailyBudgetVnd,
      estimatedCpcVnd: benchmarks.estimatedCpcVnd,
      baseConversionRatePercent: benchmarks.estimatedBaseCvrPercent,
      competitorAvgPriceVnd: activeProduct.currentPriceVnd,
      targetMinMarginPercent: 15,
    });
  }, [activeProduct, benchmarks, dailyBudgetVnd]);

  const effectiveSellingPrice =
    customSellingPrice ??
    livePricingSuggestion?.recommendations[1]?.suggestedPriceVnd ??
    activeProduct?.recommendedPriceVnd ??
    250000;

  const togglePlatform = (p: AdsPlatform) => {
    setPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p]
    );
  };

  const toggleRegion = (reg: string) => {
    setRegions((prev) =>
      prev.includes(reg)
        ? prev.length > 1
          ? prev.filter((r) => r !== reg)
          : prev
        : [...prev, reg]
    );
  };

  const toggleDevice = (dev: DeviceTarget) => {
    setDevices((prev) =>
      prev.includes(dev)
        ? prev.length > 1
          ? prev.filter((d) => d !== dev)
          : prev
        : [...prev, dev]
    );
  };

  const toggleAgeSegment = (seg: string) => {
    setAgeSegments((prev) =>
      prev.includes(seg) ? prev.filter((s) => s !== seg) : [...prev, seg]
    );
  };

  const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
    const relY = Math.max(10, Math.min(90, ((e.clientY - rect.top) / rect.height) * 100));

    // Map click percent into Vietnam geographic lat/lng approximation
    const mappedLat = Number((22.5 - (relY / 100) * 13.5).toFixed(4));
    const mappedLng = Number((104.2 + (relX / 100) * 4.8).toFixed(4));

    setPinPercentPos({ x: relX, y: relY });
    setLatitude(mappedLat);
    setLongitude(mappedLng);
    setPinLabel(`Vị trí ghim tùy chọn (${mappedLat}, ${mappedLng})`);
  };

  const handleDeploy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct) return;
    setSubmitting(true);
    try {
      const logs = await onCreateCampaign({
        name: campaignName,
        productId: activeProduct.id,
        platforms,
        executionMode,
        status: 'running',
        autoPublish,
        dailyBudgetVnd,
        sellingPriceVnd: effectiveSellingPrice,
        targeting: targetingObject,
        createdByAgent: 'user',
      });
      setLatestLogs(logs);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header-row" style={{ marginBottom: 22 }}>
        <div>
          <h1 className="page-h1">
            Studio Chạy Ads Đa Kênh (Facebook · Shopee · TikTok)
          </h1>
          <p className="page-lead">
            Nhắm mục tiêu sâu theo lứa tuổi, giới tính, khu vực, thiết bị và{' '}
            <strong>khoảng cách bán kính quanh vị trí người dùng ghim</strong>. Vận hành trực tiếp qua Browser Session không cần API chính thống, chừa sẵn khung nối API về sau.
          </p>
        </div>
        <button
          id="btn-toggle-official-api-spec"
          type="button"
          className="btn btn-secondary"
          onClick={() => setShowApiPreview((v) => !v)}
        >
          <Code2 size={15} />
          {showApiPreview ? 'Ẩn Khung Chờ Official API' : 'Xem Khung Chờ Official API'}
        </button>
      </div>

      {showApiPreview && (
        <div className="surface-panel" style={{ marginBottom: 20 }}>
          <div className="surface-header">
            <div>
              <h2 className="surface-title">
                Cấu Trúc JSON Cổng Chờ Official API (Tự Động Sinh Từ Bộ Nhắm Mục Tiêu Bên Dưới)
              </h2>
              <p className="surface-subtitle">
                Khi bạn đăng ký Meta Marketing API, Shopee Open Platform hoặc TikTok Business API sau này, hệ thống dùng ngay payload chuẩn này mà không phải sửa giao diện
              </p>
            </div>
            <span className="badge badge-amber">Ready for Future Token</span>
          </div>
          <pre className="markdown-viewer" style={{ maxHeight: 230 }}>
            {JSON.stringify(
              {
                platforms,
                current_mode: executionMode,
                future_official_spec: {
                  age_range: [ageMin, ageMax],
                  gender,
                  regions,
                  devices,
                  geo_custom_pin: {
                    label: pinLabel,
                    latitude,
                    longitude,
                    radius_km: radiusKm,
                  },
                  daily_budget_vnd: dailyBudgetVnd,
                  optimized_selling_price_vnd: effectiveSellingPrice,
                },
              },
              null,
              2
            )}
          </pre>
        </div>
      )}

      <form onSubmit={handleDeploy} className="grid-2-col" style={{ marginBottom: 26 }}>
        {/* Left Column: Campaign & Targeting Controls */}
        <div className="surface-panel">
          <div className="surface-header">
            <div>
              <h2 className="surface-title">1. Cấu Hình Chiến Dịch & Nhắm Mục Tiêu Chi Tiết</h2>
              <p className="surface-subtitle">
                Mọi thay đổi targeting sẽ tự động cập nhật ước tính CPC, CVR và giá bán có lãi bên cột phải
              </p>
            </div>
            <Sliders size={18} style={{ color: 'var(--accent-primary)' }} />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="ads-product-select">
              <span>Sản phẩm chạy quảng cáo</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => activeProduct && onJumpToPricing(activeProduct.id)}
              >
                Mở bảng phân tích giá chuyên sâu
              </button>
            </label>
            <select
              id="ads-product-select"
              className="select-box"
              value={selectedProductId}
              onChange={(e) => {
                setSelectedProductId(e.target.value);
                setCustomSellingPrice(null);
              }}
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.sku}] {p.name} — Giá vốn: {p.cogsVnd.toLocaleString('vi-VN')}đ
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="ads-campaign-name">
              Tên chiến dịch
            </label>
            <input
              id="ads-campaign-name"
              className="input-box"
              value={campaignName}
              onChange={(e) => setCampaignName(e.target.value)}
              required
            />
          </div>

          <div className="grid-equal-2">
            <div className="field-group">
              <span className="field-label">Nền tảng chạy Ads</span>
              <div className="chip-row">
                {(
                  [
                    { id: 'facebook', label: 'Facebook Ads' },
                    { id: 'shopee', label: 'Shopee Ads' },
                    { id: 'tiktok', label: 'TikTok Shop Ads' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    id={`chip-ads-platform-${item.id}`}
                    type="button"
                    className={`choice-chip ${
                      platforms.includes(item.id) ? 'selected-accent' : ''
                    }`}
                    onClick={() => togglePlatform(item.id)}
                  >
                    {platforms.includes(item.id) && <Check size={13} />}
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="ads-exec-mode">
                Phương thức kết nối (Dual-Adapter)
              </label>
              <select
                id="ads-exec-mode"
                className="select-box"
                value={executionMode}
                onChange={(e) => setExecutionMode(e.target.value as ExecutionMode)}
              >
                <option value="browser_session">
                  Không dùng API — Tự động qua Phiên Trình Duyệt (Khuyên dùng)
                </option>
                <option value="sandbox_sim">
                  Chế độ Giả lập Sandbox (Kiểm thử kịch bản trên Web)
                </option>
                <option value="official_api_slot">
                  Cổng chờ Official API (Lưu cấu hình chờ gắn khóa API)
                </option>
              </select>
            </div>
          </div>

          {/* Age & Gender */}
          <div
            style={{
              padding: 14,
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-surface-muted)',
              marginBottom: 14,
            }}
          >
            <div className="field-label" style={{ marginBottom: 8 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Users size={15} /> Lứa tuổi & Giới tính mục tiêu
              </span>
              <span className="mono">
                Từ {ageMin} đến {ageMax} tuổi
              </span>
            </div>

            <div className="grid-equal-2" style={{ marginBottom: 10 }}>
              <div>
                <span className="field-hint">Tuổi tối thiểu: {ageMin}</span>
                <input
                  id="slider-age-min"
                  type="range"
                  min={18}
                  max={60}
                  value={ageMin}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setAgeMin(v);
                    if (v >= ageMax) setAgeMax(Math.min(65, v + 4));
                  }}
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <span className="field-hint">Tuổi tối đa: {ageMax}</span>
                <input
                  id="slider-age-max"
                  type="range"
                  min={20}
                  max={65}
                  value={ageMax}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setAgeMax(Math.max(ageMin + 2, v));
                  }}
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            <div className="chip-row" style={{ marginBottom: 12 }}>
              {AGE_SEGMENTS.map((seg) => (
                <button
                  key={seg}
                  type="button"
                  className={`choice-chip ${ageSegments.includes(seg) ? 'selected' : ''}`}
                  onClick={() => toggleAgeSegment(seg)}
                >
                  Nhóm {seg}
                </button>
              ))}
            </div>

            <div className="grid-equal-2">
              <div>
                <span className="field-hint" style={{ display: 'block', marginBottom: 6 }}>
                  Giới tính
                </span>
                <div className="chip-row">
                  {(
                    [
                      { id: 'all', label: 'Tất cả' },
                      { id: 'female', label: 'Nữ' },
                      { id: 'male', label: 'Nam' },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      className={`choice-chip ${gender === g.id ? 'selected-accent' : ''}`}
                      onClick={() => setGender(g.id)}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
              {gender === 'all' && (
                <div>
                  <span className="field-hint">
                    Ưu tiên phân bổ Nữ {femaleWeight}% / Nam {100 - femaleWeight}%
                  </span>
                  <input
                    type="range"
                    min={10}
                    max={90}
                    value={femaleWeight}
                    onChange={(e) => setFemaleWeight(Number(e.target.value))}
                    style={{ width: '100%', marginTop: 6 }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Devices */}
          <div className="field-group">
            <span className="field-label">
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Smartphone size={15} /> Thiết bị & Hệ điều hành người dùng
              </span>
              <select
                aria-label="Loại kết nối mạng"
                value={connectionType}
                onChange={(e) =>
                  setConnectionType(
                    e.target.value as 'all' | 'wifi_only' | 'mobile_4g_5g'
                  )
                }
                style={{
                  fontSize: 12,
                  padding: '3px 8px',
                  borderRadius: 6,
                  border: '1px solid var(--border-strong)',
                }}
              >
                <option value="all">Mọi kết nối (Wi-Fi + 4G/5G)</option>
                <option value="wifi_only">Chỉ người dùng Wi-Fi ổn định</option>
                <option value="mobile_4g_5g">Dữ liệu di động 4G/5G</option>
              </select>
            </span>
            <div className="chip-row">
              {(
                [
                  { id: 'ios', label: 'iPhone / iPad (iOS)' },
                  { id: 'android', label: 'Điện thoại Android' },
                  { id: 'windows_pc', label: 'Máy tính Windows' },
                  { id: 'macos_desktop', label: 'Máy Mac (macOS)' },
                ] as const
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`choice-chip ${devices.includes(d.id) ? 'selected' : ''}`}
                  onClick={() => toggleDevice(d.id)}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* Regions */}
          <div className="field-group">
            <span className="field-label">Khu vực Tỉnh / Thành phố trọng điểm</span>
            <div className="chip-row">
              {REGION_OPTIONS.map((reg) => (
                <button
                  key={reg}
                  type="button"
                  className={`choice-chip ${regions.includes(reg) ? 'selected' : ''}`}
                  onClick={() => toggleRegion(reg)}
                >
                  {reg}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Interactive Geo-Radius Pin + Auto Profit Guard */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="surface-panel">
            <div className="surface-header">
              <div>
                <h2 className="surface-title">
                  2. Khoảng Cách Bán Kính Theo Vị Trí Người Dùng Chọn
                </h2>
                <p className="surface-subtitle">
                  Bấm trực tiếp lên bản đồ hoặc chọn mốc địa điểm để ghim tâm và kéo bán kính phủ sóng (1km – 100km)
                </p>
              </div>
              <MapPin size={18} style={{ color: 'var(--accent-primary)' }} />
            </div>

            <div className="chip-row" style={{ marginBottom: 10 }}>
              {GEO_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className={`choice-chip ${
                    pinLabel === preset.label ? 'selected-accent' : ''
                  }`}
                  onClick={() => {
                    setPinLabel(preset.label);
                    setLatitude(preset.lat);
                    setLongitude(preset.lng);
                    setPinPercentPos({ x: preset.x, y: preset.y });
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Interactive SVG Geo-Radius Canvas */}
            <div
              id="interactive-geo-map"
              className="geo-map-box"
              onClick={handleMapClick}
              title="Bấm vào vị trí bất kỳ để đặt ghim quảng cáo"
            >
              <svg className="geo-map-svg" viewBox="0 0 400 235" preserveAspectRatio="none">
                {/* Subtle topographic contours */}
                <path
                  d="M40,25 Q160,55 190,115 T330,210"
                  fill="none"
                  stroke="rgba(25,35,45,0.09)"
                  strokeWidth="16"
                  strokeLinecap="round"
                />
                <path
                  d="M15,155 Q130,120 245,145 T390,95"
                  fill="none"
                  stroke="rgba(26,99,168,0.14)"
                  strokeWidth="8"
                  strokeLinecap="round"
                />
                <path
                  d="M120,10 L145,225 M265,10 L230,225"
                  stroke="rgba(25,35,45,0.06)"
                  strokeWidth="2"
                />

                {/* Dynamic Radius Circle */}
                <circle
                  cx={(pinPercentPos.x / 100) * 400}
                  cy={(pinPercentPos.y / 100) * 235}
                  r={Math.max(14, Math.min(115, radiusKm * 1.45))}
                  fill="rgba(217, 78, 31, 0.17)"
                  stroke="hsl(15, 76%, 48%)"
                  strokeWidth="2"
                  strokeDasharray="5 3"
                />

                {/* Center Pin */}
                <circle
                  cx={(pinPercentPos.x / 100) * 400}
                  cy={(pinPercentPos.y / 100) * 235}
                  r="6"
                  fill="hsl(15, 76%, 48%)"
                  stroke="#ffffff"
                  strokeWidth="2.5"
                />
              </svg>

              <div className="geo-map-overlay-bar">
                <span>
                  <strong>Tâm ghim:</strong> {pinLabel}
                </span>
                <span className="mono">
                  Bán kính: <strong>{radiusKm} km</strong> ({latitude}, {longitude})
                </span>
              </div>
            </div>

            <div className="field-group" style={{ marginTop: 12, marginBottom: 8 }}>
              <div className="field-label">
                <span>Khoảng cách bán kính từ vị trí chọn</span>
                <strong className="mono" style={{ color: 'var(--accent-primary)' }}>
                  {radiusKm} km
                </strong>
              </div>
              <input
                id="slider-geo-radius-km"
                type="range"
                min={1}
                max={100}
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
              />
            </div>

            <div className="grid-equal-2">
              <div>
                <label className="field-hint" htmlFor="geo-lat-input">
                  Vĩ độ (Latitude)
                </label>
                <input
                  id="geo-lat-input"
                  type="number"
                  step="0.0001"
                  className="input-box mono"
                  value={latitude}
                  onChange={(e) => setLatitude(Number(e.target.value))}
                />
              </div>
              <div>
                <label className="field-hint" htmlFor="geo-lng-input">
                  Kinh độ (Longitude)
                </label>
                <input
                  id="geo-lng-input"
                  type="number"
                  step="0.0001"
                  className="input-box mono"
                  value={longitude}
                  onChange={(e) => setLongitude(Number(e.target.value))}
                />
              </div>
            </div>
          </div>

          {/* Budget & Auto-Linked Profitable Price Guard */}
          <div className="surface-panel">
            <div className="surface-header">
              <div>
                <h2 className="surface-title">
                  3. Ngân Sách & Giá Bán Bảo Vệ Lợi Nhuận Thực
                </h2>
                <p className="surface-subtitle">
                  Quy mô tệp ước tính:{' '}
                  <strong className="mono">
                    {benchmarks.audienceReachEstimate.toLocaleString('vi-VN')} người
                  </strong>{' '}
                  · CPC dự kiến:{' '}
                  <strong className="mono">
                    {benchmarks.estimatedCpcVnd.toLocaleString('vi-VN')}đ
                  </strong>
                </p>
              </div>
              <span className="badge badge-profit">Luôn Có Lãi</span>
            </div>

            {activeProduct && (
              <div className="product-card-row" style={{ marginBottom: 14 }}>
                <img
                  src={activeProduct.imageUrl}
                  alt={activeProduct.name}
                  className="product-thumb"
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                    {activeProduct.name}
                  </div>
                  <div
                    className="mono"
                    style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}
                  >
                    Giá vốn + đóng gói + trợ ship:{' '}
                    {(
                      activeProduct.cogsVnd +
                      activeProduct.packagingCostVnd +
                      activeProduct.shippingSubsidyVnd
                    ).toLocaleString('vi-VN')}
                    đ
                  </div>
                </div>
              </div>
            )}

            <div className="grid-equal-2">
              <div className="field-group">
                <label className="field-label" htmlFor="ads-daily-budget">
                  Ngân sách chạy Ads / ngày (VNĐ)
                </label>
                <input
                  id="ads-daily-budget"
                  type="number"
                  step={100000}
                  min={200000}
                  className="input-box mono"
                  value={dailyBudgetVnd}
                  onChange={(e) => setDailyBudgetVnd(Number(e.target.value))}
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="ads-selling-price">
                  <span>Giá bán áp dụng (VNĐ)</span>
                  <span className="badge badge-profit">Đề xuất AI</span>
                </label>
                <input
                  id="ads-selling-price"
                  type="number"
                  step={1000}
                  className="input-box mono"
                  value={effectiveSellingPrice}
                  onChange={(e) => setCustomSellingPrice(Number(e.target.value))}
                />
              </div>
            </div>

            {livePricingSuggestion && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--semantic-profit-soft)',
                  color: 'var(--semantic-profit)',
                  fontSize: 12.5,
                  marginBottom: 14,
                }}
              >
                <strong>Điểm ngọt AI đề xuất:</strong> Bán mức{' '}
                <span className="mono">
                  {livePricingSuggestion.recommendations[1].suggestedPriceVnd.toLocaleString(
                    'vi-VN'
                  )}
                  đ
                </span>{' '}
                mang lại ước tính{' '}
                <strong className="mono">
                  {livePricingSuggestion.recommendations[1].estimatedDailyOrders} đơn/ngày
                </strong>
                , sau khi trừ toàn bộ tiền Ads & phí sàn vẫn lãi ròng{' '}
                <strong className="mono">
                  +
                  {livePricingSuggestion.recommendations[1].estimatedDailyNetProfitVnd.toLocaleString(
                    'vi-VN'
                  )}
                  đ/ngày
                </strong>
                .
              </div>
            )}

            <label
              className="field-hint"
              style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '12px 0' }}
            >
              <input
                type="checkbox"
                checked={autoPublish}
                disabled={executionMode !== 'browser_session'}
                onChange={(e) => setAutoPublish(e.target.checked)}
              />
              <span>
                Tự bấm Publish trên sàn (tiền quảng cáo sẽ bị trừ theo ngân sách). Mặc định tắt: robot chỉ điền
                chiến dịch nháp để bạn kiểm tra và tự bấm Publish.
              </span>
            </label>

            <button
              id="btn-launch-campaign"
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', padding: '11px 16px' }}
              disabled={submitting}
            >
              <Rocket size={16} />
              {submitting
                ? 'Đang triển khai kịch bản tự động hóa...'
                : `Kích Hoạt Chiến Dịch Trên ${platforms.length} Nền Tảng`}
            </button>

            {latestLogs.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    marginBottom: 6,
                    color: 'var(--text-secondary)',
                  }}
                >
                  Biên nhận thực thi Dual-Adapter vừa chạy:
                </div>
                <div className="markdown-viewer" style={{ maxHeight: 150, padding: 12 }}>
                  {latestLogs.join('\n')}
                </div>
              </div>
            )}
          </div>
        </div>
      </form>

      {/* Active Campaigns List */}
      <section className="surface-panel">
        <div className="surface-header">
          <div>
            <h2 className="surface-title">
              Danh Sách Chiến Dịch Đang Vận Hành ({campaigns.length})
            </h2>
            <p className="surface-subtitle">
              Theo dõi chi phí quảng cáo, tỷ lệ chuyển đổi và lợi nhuận ròng theo từng tệp targeting
            </p>
          </div>
        </div>

        <div className="clean-table-wrap">
          <table className="clean-table">
            <thead>
              <tr>
                <th>Chiến dịch & Kênh</th>
                <th>Tệp khách hàng & Thiết bị</th>
                <th>Vị trí ghim & Bán kính</th>
                <th>Giá bán & Ngân sách</th>
                <th>Đơn hàng & Lãi ròng sau Ads</th>
                <th>Chế độ chạy</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{c.name}</div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 5, flexWrap: 'wrap' }}>
                      {c.platforms.map((p) => (
                        <span key={p} className="badge badge-terracotta">
                          {p.toUpperCase()}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td style={{ fontSize: 12.5 }}>
                    <div>
                      Tuổi: <strong>{c.targeting.ageMin}-{c.targeting.ageMax}</strong> · Giới tính:{' '}
                      <strong>
                        {c.targeting.genders === 'all'
                          ? 'Tất cả'
                          : c.targeting.genders === 'female'
                            ? 'Nữ'
                            : 'Nam'}
                      </strong>
                    </div>
                    <div style={{ color: 'var(--text-tertiary)', marginTop: 2 }}>
                      Thiết bị: {c.targeting.devices.join(', ')}
                    </div>
                  </td>
                  <td style={{ fontSize: 12.5 }}>
                    <div style={{ fontWeight: 600 }}>{c.targeting.geoPin.label}</div>
                    <div className="mono" style={{ color: 'var(--accent-primary)', fontSize: 12 }}>
                      Bán kính: {c.targeting.geoPin.radiusKm} km
                    </div>
                  </td>
                  <td className="mono" style={{ fontSize: 12.5 }}>
                    <div>Giá bán: {c.sellingPriceVnd.toLocaleString('vi-VN')}đ</div>
                    <div style={{ color: 'var(--text-tertiary)' }}>
                      Ads: {c.dailyBudgetVnd.toLocaleString('vi-VN')}đ/ngày
                    </div>
                  </td>
                  <td className="mono">
                    <div style={{ fontWeight: 700, color: 'var(--semantic-profit)' }}>
                      +{c.metrics.netProfitVnd.toLocaleString('vi-VN')}đ
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      {c.metrics.orders} đơn · ROAS {c.metrics.roas}x
                    </div>
                  </td>
                  <td>
                    <span className="badge badge-profit">
                      <Play size={11} />{' '}
                      {c.executionMode === 'browser_session'
                        ? 'Browser Session'
                        : c.executionMode === 'sandbox_sim'
                          ? 'Sandbox'
                          : 'API Slot'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
