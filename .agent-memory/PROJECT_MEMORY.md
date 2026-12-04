# BỘ NHỚ CHUNG DỰ ÁN — DoTo OmniGrowth (`PROJECT_MEMORY.md`)

Tài liệu này là **Bộ nhớ dài hạn dùng chung (Shared Project Memory)** giữa **Antigravity**, **Claude** và **Codex**. Mọi quyết định kiến trúc, công thức tính toán và định hướng mở rộng đều được ghi nhận tại đây.

---

## 1. Mục Tiêu Sản Phẩm Cốt Lõi
Xây dựng hệ điều hành thương mại & tăng trưởng đa nền tảng chạy trên **Windows**, **macOS Universal (Apple Silicon + Intel)** và **Web**:
- **Dashboard Hệ Sinh Thái:** Thể hiện rõ bức tranh nhiều tính năng đang hoạt động (Phân hệ Marketing Sản Phẩm & Điều Phối AI Agent mở khóa 100%) cùng lộ trình 5 tính năng sắp ra mắt (OMS Quản lý kho đa sàn, CRM & Loyalty RFM, Radar Giá đối thủ, Đối soát Tài chính TMĐT, Studio Video AI).
- **Tính năng trọng tâm giai đoạn 1 — Marketing Sản Phẩm Toàn Diện:**
  1. **Chạy Ads Đa Sàn (Facebook, Shopee, TikTok):** Nhắm mục tiêu chi tiết theo từng lứa tuổi (`ageMin`–`ageMax` & nhóm tuổi), giới tính, khu vực tỉnh/thành, thiết bị (`iOS`, `Android`, `Windows`, `macOS`), loại kết nối mạng và **khoảng cách bán kính (`1 km` – `100 km`) tính từ tọa độ vị trí người dùng ghim trên bản đồ**.
  2. **Tối Ưu Chi Phí Ads & Đề Xuất Giá Bán Có Lời:** Tính toán đồng thời giá vốn (COGS), đóng gói, trợ ship, phí sàn, phí thanh toán và chi phí quảng cáo trên mỗi đơn (CPA) kết hợp đường cong độ co giãn cầu theo giá (Price Elasticity) để đề xuất 3 mức giá:
     - *Giá Mồi Hút Traffic (`traffic_magnet`)*: Hút lượng truy cập & đơn đầu phễu tối đa nhưng vẫn giữ lãi ròng dương.
     - *Giá Điểm Ngọt Tối Ưu Tổng Lợi Nhuận (`optimal_sweet_spot`)*: Cực đại hóa tổng lợi nhuận ròng thu về mỗi ngày.
     - *Giá Bảo Vệ Biên Lãi (`margin_shield`)*: Tạo đệm lợi nhuận dày cho tệp cao cấp / mùa CPM cao.
  3. **Đăng Bài, Quản Lý Bài, Trả Lời Comment & Tin Nhắn Đa MXH:** Bao phủ 5 nền tảng **Facebook, YouTube, Threads, Instagram, TikTok**.
  4. **Kiến Trúc Dual-Adapter (Không Cần API Chính Thống + Để Chỗ Cho API Sau Này):**
     - Lớp thực thi hiện tại (`BrowserSessionAdapter`): Điều khiển phiên trình duyệt hợp lệ của chủ shop qua Playwright CDP hoặc giả lập Sandbox trên Web (an toàn, có bước chờ chủ tài khoản xác nhận nếu gặp xác minh 2FA, không can thiệp trái phép vào hệ thống bảo mật nền tảng).
     - Lớp chờ tích hợp tương lai (`ReservedOfficialAdsApiAdapter`, `ReservedOfficialSocialApiAdapter`): Đã định nghĩa sẵn interface và bộ biên dịch JSON Payload chuẩn cho Meta Marketing API v21, Shopee Open Platform v2, TikTok Business API v1.3, YouTube Data API v3, Threads API và Instagram Graph API.
  5. **Tích Hợp 3 AI Agent (Antigravity, Claude, Codex) & Bàn Giao Liên Phiên:**
     - Giao diện điều khiển trực tiếp trong ứng dụng + cầu nối CLI/Workspace.
     - Cơ chế đọc/ghi bắt buộc `.agent-memory/HANDOFF.md`, `.agent-memory/DIRECTORY_MAP.md` và `.agent-memory/PROJECT_MEMORY.md`.

---

## 2. Kiến Trúc Công Nghệ (Tech Stack)
- **Giao diện dùng chung (Web + Desktop):** React 19 + TypeScript + Vite + **Vanilla CSS Design System** (`src/styles/tokens.css`, `layout.css`, `components.css`), font chữ tiếng Việt chuyên biệt `Be Vietnam Pro` kết hợp `JetBrains Mono`.
- **Đóng gói Desktop Đa Nền Tảng:** **Tauri v2** (`src-tauri/`) biên dịch ra bộ cài siêu nhẹ cho:
  - **Windows 10/11:** `.exe` (NSIS) và `.msi` (`x86_64-pc-windows-msvc`).
  - **macOS Universal:** Gộp chung nhân Apple Silicon (`aarch64-apple-darwin`) và Intel (`x86_64-apple-darwin`) thành một file `.dmg` / `.app` duy nhất (`--target universal-apple-darwin`).
  - **CI/CD Tự động:** `.github/workflows/build-universal.yml`.
- **Backend Automation & Agent Worker (`server/`):** Node.js + Express + `playwright-core` chạy ở cổng `3001` cho Tauri Desktop và hỗ trợ cờ `--unified` (cổng `5173`) phục vụ đồng thời cả Web Bundle (`dist/`) lẫn REST API `/api/*` trên cùng một tiến trình tốc độ cao.
- **Tài sản hình ảnh đa nền tảng (`shared/productAssets.ts`):** Ảnh chụp studio sản phẩm chuẩn Retina được nhúng trực tiếp giúp hiển thị tức thời trên Web, Windows và macOS Universal không phụ thuộc đường dẫn tĩnh bên ngoài.

---

## 3. Công Thức Toán Học Trong `shared/pricingEngine.ts`
- Tổng chi phí cố định mỗi đơn: `FixedCost = COGS + Packaging + ShippingSubsidy`
- Tỷ lệ phí biến đổi trên doanh thu: `FeeRate = (PlatformFee% + PaymentFee%) / 100`
- Hệ số co giãn tỷ lệ chuyển đổi theo tỷ số giá `r = Price / CompetitorAvgPrice`:
  - `CTR(P) = 2.5% * clamp(r^-0.92, 0.52, 1.85)`
  - `CVR(P) = BaseCVR * clamp(r^-1.88, 0.32, 2.25)`
- Chi phí quảng cáo trên mỗi đơn hàng: `CPA(P) = EffectiveCPC(P) / (CVR(P) / 100)`
- Lợi nhuận ròng mỗi đơn: `NetProfitPerUnit(P) = P * (1 - FeeRate) - FixedCost - CPA(P)`
- Mọi mức giá đề xuất đều được lọc qua điều kiện bắt buộc `NetProfitPerUnit(P) > 0` và làm tròn đẹp theo tâm lý bán lẻ Việt Nam (`...5.000đ` hoặc `...9.000đ`).

---

## 4. Quy Ước Mở Rộng Dành Cho Agent Kế Tiếp
1. Khi cắm Official API thật cho bất kỳ nền tảng nào: Chỉ cần triển khai hàm gọi HTTP thực trong `server/adapters/officialApiSlots.ts` và đổi `configured: true` trong `ADAPTER_SLOTS` (`src/data/seedData.ts`), toàn bộ UI phía trên không cần viết lại.
2. Khi mở khóa 1 trong 5 tính năng "Sắp ra mắt" (ví dụ Quản lý kho OMS): Đổi `category: 'active'` trong `FEATURE_MODULES`, tạo component mới trong `src/components/`, đăng ký tab vào `Sidebar.tsx` và ghi mô tả file mới vào `.agent-memory/DIRECTORY_MAP.md`.
