import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Cpu,
  Layers,
  PlugZap,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import type {
  AdsCampaign,
  ChannelAdapterSlotStatus,
  FeatureModuleInfo,
  HandoffSnapshot,
  SocialInteractionItem,
  SocialPostItem,
} from '../../shared/types';
import type { NavTabId } from './Sidebar';

interface OverviewDashboardProps {
  features: FeatureModuleInfo[];
  campaigns: AdsCampaign[];
  socialPosts: SocialPostItem[];
  interactions: SocialInteractionItem[];
  adapterSlots: ChannelAdapterSlotStatus[];
  handoff: HandoffSnapshot;
  onNavigate: (tab: NavTabId) => void;
}

export function OverviewDashboard({
  features,
  campaigns,
  socialPosts,
  interactions,
  adapterSlots,
  handoff,
  onNavigate,
}: OverviewDashboardProps) {
  const totalRevenue = campaigns.reduce((sum, c) => sum + c.metrics.revenueVnd, 0);
  const totalAdSpend = campaigns.reduce((sum, c) => sum + c.metrics.adSpendVnd, 0);
  const totalNetProfit = campaigns.reduce((sum, c) => sum + c.metrics.netProfitVnd, 0);
  const pendingReplies = interactions.filter((i) => i.status !== 'replied').length;

  const activeFeatures = features.filter((f) => f.category === 'active');
  const upcomingFeatures = features.filter((f) => f.category === 'upcoming');

  return (
    <div>
      <div className="page-header-row" style={{ marginBottom: 22 }}>
        <div>
          <h1 className="page-h1">
            Bảng Điều Khiển Trung Tâm & Lộ Trình Tính Năng
          </h1>
          <p className="page-lead">
            Vận hành đồng nhất trên Windows, macOS Universal và Web. Hiện tại mở khóa toàn diện phân hệ{' '}
            <strong>Marketing Sản Phẩm & Điều Phối Đa AI Agent</strong> (không cần API chính thống, đã để sẵn cổng nối Official API tương lai).
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            id="btn-goto-ads"
            type="button"
            className="btn btn-primary"
            onClick={() => onNavigate('ads_studio')}
          >
            Tạo Chiến Dịch Ads Ngay
            <ArrowRight size={15} />
          </button>
          <button
            id="btn-goto-agents"
            type="button"
            className="btn btn-secondary"
            onClick={() => onNavigate('ai_agents')}
          >
            Giao Việc Cho AI Agent
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid-kpi-4" style={{ marginBottom: 24 }}>
        <div className="kpi-tile">
          <div className="kpi-label">
            <span>Doanh thu từ chiến dịch</span>
            <span className="badge badge-info">{campaigns.length} chiến dịch</span>
          </div>
          <div className="kpi-value">
            {totalRevenue.toLocaleString('vi-VN')}đ
          </div>
          <div className="kpi-footnote">
            Tổng hợp Facebook, Shopee & TikTok Ads
          </div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-label">
            <span>Lợi nhuận ròng (Sau trừ Ads)</span>
            <span className="badge badge-profit">Có lãi thực</span>
          </div>
          <div className="kpi-value" style={{ color: 'var(--semantic-profit)' }}>
            +{totalNetProfit.toLocaleString('vi-VN')}đ
          </div>
          <div className="kpi-footnote">
            Chi phí Ads: {totalAdSpend.toLocaleString('vi-VN')}đ (ROAS{' '}
            {(totalRevenue / Math.max(1, totalAdSpend)).toFixed(2)}x)
          </div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-label">
            <span>Bài đăng & Tương tác 5 MXH</span>
            <span className="badge badge-terracotta">
              {pendingReplies} chờ trả lời
            </span>
          </div>
          <div className="kpi-value">{socialPosts.length} bài đa kênh</div>
          <div className="kpi-footnote">
            FB · YouTube · Threads · Instagram · TikTok
          </div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-label">
            <span>Bộ nhớ & Bàn giao AI</span>
            <span className="badge badge-neutral">Đồng bộ 3 Agent</span>
          </div>
          <div className="kpi-value" style={{ fontSize: 18 }}>
            {handoff.lastAgent.toUpperCase()}
          </div>
          <div className="kpi-footnote">
            HANDOFF.md & DIRECTORY_MAP.md sẵn sàng
          </div>
        </div>
      </div>

      {/* Active Modules Section */}
      <section className="surface-panel" style={{ marginBottom: 24 }}>
        <div className="surface-header">
          <div>
            <h2 className="surface-title">
              Tính Năng Đang Hoạt Động (Mở Khóa Toàn Phần Phiên Bản Hiện Tại)
            </h2>
            <p className="surface-subtitle">
              Sẵn sàng chạy thực tế ngay hôm nay mà không phụ thuộc xét duyệt API chính thống
            </p>
          </div>
          <span className="badge badge-profit">
            <CheckCircle2 size={13} /> Đang mở 100%
          </span>
        </div>

        <div className="grid-equal-2">
          {activeFeatures.map((mod) => (
            <div key={mod.id} className="module-roadmap-item">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <span className="badge badge-profit">{mod.phase}</span>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>
                  {mod.adapterReadiness}
                </span>
              </div>
              <h3 style={{ fontSize: 16, fontWeight: 700 }}>{mod.title}</h3>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                {mod.subtitle}
              </p>
              <div className="progress-track">
                <div
                  className="progress-fill profit"
                  style={{ width: `${mod.progressPercent}%` }}
                />
              </div>
              <ul
                style={{
                  margin: '4px 0 0',
                  paddingLeft: 18,
                  fontSize: 12.5,
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                {mod.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                {mod.id === 'marketing-omnigrowth' ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onNavigate('ads_studio')}
                    >
                      Mở Trình Chạy Ads
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onNavigate('pricing_optimizer')}
                    >
                      Tối Ưu Giá Bán
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onNavigate('social_hub')}
                    >
                      Quản Trị 5 MXH
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onNavigate('ai_agents')}
                    >
                      Điều Khiển Claude / Codex / Antigravity
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onNavigate('handoff_memory')}
                    >
                      Xem File Bàn Giao & Cây Thư Mục
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Upcoming Modules Roadmap */}
      <section className="surface-panel" style={{ marginBottom: 24 }}>
        <div className="surface-header">
          <div>
            <h2 className="surface-title">
              Hệ Sinh Thái Tính Năng Sắp Ra Mắt (Product Roadmap)
            </h2>
            <p className="surface-subtitle">
              Kiến trúc dự án đã chừa sẵn module slot và chuẩn dữ liệu chung để các AI Agent phát triển nối tiếp
            </p>
          </div>
          <span className="badge badge-amber">
            <Layers size={13} /> {upcomingFeatures.length} phân hệ kế tiếp
          </span>
        </div>

        <div className="grid-3-col">
          {upcomingFeatures.map((mod) => (
            <div key={mod.id} className="module-roadmap-item upcoming">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span className="badge badge-amber">
                  <Clock3 size={12} /> {mod.phase}
                </span>
                <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                  {mod.progressPercent}%
                </span>
              </div>
              <h3 style={{ fontSize: 15, fontWeight: 700 }}>{mod.title}</h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                {mod.subtitle}
              </p>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${mod.progressPercent}%` }}
                />
              </div>
              <ul
                style={{
                  margin: '2px 0 0',
                  paddingLeft: 17,
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                {mod.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Dual-Adapter Architecture Readiness Table */}
      <section className="surface-panel">
        <div className="surface-header">
          <div>
            <h2 className="surface-title">
              Trạng Thái Kiến Trúc Dual-Adapter (Không Cần API Chính Thống + Sẵn Cổng API Tương Lai)
            </h2>
            <p className="surface-subtitle">
              Vận hành ngay qua Browser Session của chủ shop, đồng thời giữ nguyên cấu trúc DTO để cắm khóa API chính thức bất cứ lúc nào
            </p>
          </div>
          <span className="badge badge-info">
            <PlugZap size={13} /> 6 nền tảng kết nối
          </span>
        </div>

        <div className="clean-table-wrap">
          <table className="clean-table">
            <thead>
              <tr>
                <th>Nền tảng</th>
                <th>Nhóm nghiệp vụ</th>
                <th>Chế độ Không Dùng API (Hiện tại)</th>
                <th>Cổng Chờ Official API (Tương lai)</th>
                <th>Ghi chú kỹ thuật</th>
              </tr>
            </thead>
            <tbody>
              {adapterSlots.map((slot) => (
                <tr key={`${slot.platform}-${slot.domain}`}>
                  <td style={{ fontWeight: 700, textTransform: 'capitalize' }}>
                    {slot.platform}
                  </td>
                  <td>
                    <span className="badge badge-neutral">
                      {slot.domain === 'ads' ? 'Ads & Đấu thầu' : 'Bài đăng, Comment & DM'}
                    </span>
                  </td>
                  <td>
                    <span className="badge badge-profit">
                      <ShieldCheck size={12} /> Browser Session Sẵn Sàng
                    </span>
                    <div
                      className="mono"
                      style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 3 }}
                    >
                      {slot.browserProfilePath}
                    </div>
                  </td>
                  <td>
                    <span className="badge badge-amber">
                      <Cpu size={12} /> Đã chừa cổng ({slot.officialApiSlot.sdkInterfaceName})
                    </span>
                    <div
                      className="mono"
                      style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 3 }}
                    >
                      {slot.officialApiSlot.endpointBaseUrl}
                    </div>
                  </td>
                  <td style={{ fontSize: 12.5, color: 'var(--text-secondary)', maxWidth: 320 }}>
                    {slot.officialApiSlot.notes}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div
          style={{
            marginTop: 14,
            padding: '10px 14px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--bg-surface-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 12.5,
            color: 'var(--text-secondary)',
          }}
        >
          <TrendingUp size={16} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
          <span>
            <strong>Đóng gói Đa Nền Tảng:</strong> Toàn bộ giao diện này chạy chung mã nguồn cho{' '}
            <strong>Web</strong>, <strong>Windows 10/11 (.exe/.msi)</strong> và{' '}
            <strong>macOS Universal (Apple Silicon M-series + Intel .dmg)</strong> thông qua Tauri v2.
          </span>
        </div>
      </section>
    </div>
  );
}
