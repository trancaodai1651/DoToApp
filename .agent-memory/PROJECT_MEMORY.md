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

---

## 5. Quyết Định Kiến Trúc v1.1.0 — Trình Duyệt Thật, Hàng Đợi & Đồng Bộ Đa Sàn
- **Profile trình duyệt bền vững theo tài khoản:** mỗi tài khoản có một thư mục profile trong `.doto-data/browser-profiles/<id>`. Người dùng tự đăng nhập trong cửa sổ Chrome/Edge thật. App không đọc và không lưu mật khẩu; phiên được giữ bởi cookie của profile.
- **Chrome/Edge đã cài là engine mặc định** (không đóng gói Chromium vào installer). `DOTO_CHROME_PATH` ghi đè. Nếu không có, app đề nghị cài Chromium riêng của Playwright.
- **Một profile, một tiến trình:** job chạy tuần tự. Khi cửa sổ đăng nhập của tài khoản đang mở, job của tài khoản đó chờ.
- **Dừng khi cần người:** checkpoint, 2FA, CAPTCHA hoặc phiên hết hạn chuyển job sang `needs_human`. Không tự thử lại và không cố vượt. Không thêm kỹ thuật chống phát hiện bot.
- **Kịch bản dạng dữ liệu:** công thức trong `server/browser/recipes.ts` là danh sách bước. Khi sàn đổi giao diện, chỉ sửa danh sách đó. Mọi selector đều chưa kiểm thử trên tài khoản thật.
- **Chạy ads an toàn mặc định:** robot chỉ điền chiến dịch nháp. `autoPublish` (mặc định tắt) cho phép tự bấm Publish khi người dùng chủ động bật.
- **Tồn kho nội bộ là nguồn sự thật:** `ProductItem.stockOnHand` quyết định số lượng hiển thị trên mỗi sàn qua `allocationPercent`. Job `sync_stock` đọc lại tồn kho lúc chạy, nên job cũ không ghi đè số mới. Job trùng được gộp.
- **Ghi state qua một đường duy nhất:** `mutateState` trong `server/store.ts`. Route không giữ state qua `await`, vì worker có thể ghi giữa chừng.
- **Desktop mang theo worker:** bản release Tauri spawn `resources/worker/bin/node server.mjs` với `DOTO_DATA_DIR` là thư mục app-data. Node runtime đóng gói sẵn; macOS dùng binary universal gộp bằng `lipo` và ký ad-hoc lại.
- **Trả lời comment/DM chưa tự động hóa:** adapter trả `ok: false`, không báo thành công giả.
- **Quy ước vẫn giữ:** Dual-Adapter (`BrowserSessionAdapter` + `officialApiSlots`), Vanilla CSS, mọi file mới được ghi vào `DIRECTORY_MAP.md`.

---

## 6. Quyết Định Kiến Trúc v2.0.0-alpha.1 — Runtime Đa Agent
- **Mỗi chức năng = một agent** trong `server/agents/catalog.ts`; maturity phản ánh thực tế (active/experimental/planned). Agent planned → task BLOCKED kèm lý do, không giả lập.
- **SQLite tích hợp Node 22** (`node:sqlite`) cho task, agent, phiên, khóa, sự kiện, usage, bộ nhớ, phê duyệt, audit, người dùng. Không dùng native module để giữ build macOS Universal đơn giản. `state.json` vẫn giữ dữ liệu Marketing cũ.
- **Scheduler** là nơi duy nhất chuyển trạng thái task (bảng chuyển trạng thái trong `shared/contracts/tasks.ts`).
- **Cô lập**: workspace theo task + kiểm tra realpath; process group riêng; git worktree riêng cho agent lập trình; khóa có lease cho máy in/trình duyệt/repo; phiên provider mới cho mỗi task.
- **Provider**: chỉ gửi cờ CLI mà `--help` của bản đang cài liệt kê; model/effort chỉ lấy từ dữ liệu provider công bố hoặc người dùng khai báo; Antigravity chỉ chạy khi người dùng cấu hình tham số headless.
- **Usage**: chỉ dữ liệu chính thức mới được dùng cho % quota và quota gate; token cục bộ hiển thị riêng.
- **Bảo mật**: worker bind 127.0.0.1 mặc định; mọi API cần đăng nhập; desktop dùng token ngẫu nhiên mỗi lần chạy; secret trong kho của hệ điều hành; Owner đầu tiên chỉ tạo từ máy host.
- **In 3D**: dữ liệu Creator 5/5 Pro lấy từ profile Flashforge trong OrcaSlicer PR 13259 (có nguồn từng trường); slicer là sidecar BambuStudio build trong CI (AGPL-3.0, xem THIRD_PARTY_NOTICES.md).
- **Phát hành**: tag `vX.Y.Z[-pre]` khớp package.json; Tauri/Cargo dùng phần số (MSI); release chỉ tạo khi mọi job bắt buộc đạt; không ghi đè release đã có.

