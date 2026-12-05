# DoTo OmniGrowth — Hệ Điều Hành Marketing Sản Phẩm & Đa AI Agent

Ứng dụng đa nền tảng chạy trên **Windows 10/11**, **macOS Universal (Apple Silicon M-series + Intel)** và **Trình duyệt Web**, tích hợp điều phối liên phiên giữa **Antigravity**, **Claude (Claude Code)** và **OpenAI Codex**.

---

## 0. DoToApp v2.0 (alpha) — Văn phòng AI ảo + DoTo Slicer

Mỗi chức năng nghiệp vụ là một **AI agent chuyên biệt** (76 agent) có queue, workspace, phiên AI và quyền riêng; nhiều agent chạy song song trên máy host mà không ghi đè dữ liệu của nhau. **AI Manager** nhận yêu cầu bằng tiếng Việt/Anh, chia việc, chọn agent + Claude Code / Codex / Antigravity + model + effort (kèm lý do) và theo dõi kết quả.

- Kiến trúc: `docs/AGENT_ARCHITECTURE.md` · Ma trận agent: `docs/AGENT_CAPABILITIES.md`
- Cài đặt: `docs/INSTALLATION_GUIDE.md` · Truy cập từ xa: `docs/REMOTE_ACCESS_GUIDE.md`
- Bảo mật: `docs/SECURITY_REPORT.md` · Backup: `docs/BACKUP_RESTORE_GUIDE.md`
- In 3D: `docs/PRINTING_COMPATIBILITY.md` (Flashforge Creator 5 / 5 Pro, Snapmaker U1) · Kiểm thử đồng thời: `docs/CONCURRENCY_TEST_REPORT.md`
- **DoTo Slicer** — slicer riêng dựa trên Bambu Studio (AGPL-3.0), có sẵn Creator 5 / 5 Pro / Snapmaker U1: `engines/slicing/README.md`
- Báo cáo bàn giao: `docs/FINAL_DELIVERY_REPORT.md` · Thay đổi: `CHANGELOG.md`

```bash
npm ci
npm run dev:all        # worker + giao diện tại http://localhost:5173 (tạo tài khoản Owner lần đầu)
npm test               # 208 test (gồm 10 bài kiểm thử đồng thời)
npm run e2e            # Playwright: các màn hình + viewport iPhone/iPad/Android
```

## 1. Tính Năng Cốt Lõi Hiện Tại & Lộ Trình Hệ Sinh Thái

### Phân Hệ Đang Hoạt Động (Mở Khóa 100%)
1. **Dashboard Tổng Quan & Hệ Sinh Thái:** Theo dõi KPI doanh thu, chi phí Ads, lợi nhuận ròng thực tế cùng danh mục nhiều phân hệ đang hoạt động và 5 phân hệ sắp ra mắt (OMS Kho đa sàn, CRM & RFM, Radar Đối thủ, Đối soát Tài chính TMĐT, Studio Video AI).
2. **Studio Chạy Ads Đa Sàn (`Facebook`, `Shopee`, `TikTok`):**
   - Nhắm mục tiêu theo từng **lứa tuổi**, **giới tính**, **khu vực tỉnh/thành**, **thiết bị (`iOS`, `Android`, `Windows`, `macOS`)** và **khoảng cách bán kính (`1 km` – `100 km`) dựa trên vị trí người dùng ghim trực tiếp trên bản đồ**.
   - **Kiến trúc Dual-Adapter:** Vận hành ngay qua *Browser Session Automation* không cần API chính thống, đồng thời chừa sẵn khung nối *Official API* cho tương lai.
3. **Bộ Tối Ưu Chi Phí Ads & Đề Xuất Giá Thành Bán:**
   - Tự động tính toán giá vốn, đóng gói, trợ ship, phí sàn và CPA quảng cáo kết hợp mô hình độ co giãn cầu theo giá để đề xuất **3 mức giá bán** đảm bảo **trừ hết quảng cáo vẫn có lời ròng** nhưng vẫn hút mạnh lượng truy cập (CTR) và lượng mua hàng (CVR).
4. **Đăng Bài, Quản Lý Bài & Hộp Thư Hợp Nhất 5 MXH (`Facebook`, `YouTube`, `Threads`, `Instagram`, `TikTok`):**
   - Đăng bài hàng loạt, quản lý bài viết, trả lời Comment và trả lời Tin nhắn (DM) không cần API chính thống + sẵn cổng chờ Official API.
5. **Trung Tâm AI Agent & Bàn Giao Liên Phiên (`Antigravity`, `Claude`, `Codex`):**
   - Ra lệnh bằng tiếng Việt để Agent tự thực thi chuỗi tác vụ Marketing.
   - Hệ thống Bộ nhớ chung (`.agent-memory/PROJECT_MEMORY.md`), Bản đồ chi tiết từng nhánh thư mục & từng file (`.agent-memory/DIRECTORY_MAP.md`) và Biên bản bàn giao (`.agent-memory/HANDOFF.md`).

---

## 2. Khởi Chạy Nhanh (Bản Web + Automation Worker)

```bash
npm install
npm run dev:all
```

- Giao diện Web mở tại: `http://localhost:5173`
- Automation & Agent API Worker chạy tại: `http://localhost:3001`

---

## 3. Phát Triển & Đóng Gói Desktop (Windows & macOS Universal — Tauri v2)

```bash
# Chạy chế độ phát triển cửa sổ Desktop trực tiếp
npm run tauri:dev

# Xuất bộ cài Windows (.exe NSIS & .msi)
npm run tauri:build:win

# Xuất bộ cài macOS Universal (.dmg & .app chạy cả chip Apple M-series lẫn Intel)
npm run tauri:build:mac-universal
```

Dự án cũng tích hợp sẵn GitHub Actions tại `.github/workflows/build-universal.yml` để tự động đóng gói cả 3 nền tảng trên đám mây.

---

## 3b. Tài Khoản Trình Duyệt, Hàng Đợi Tự Động Hóa & Kho Đa Sàn (v1.1.0)

- **Yêu cầu:** máy có **Google Chrome** hoặc **Microsoft Edge** (Edge có sẵn trên Windows 10/11). Nếu không có, bấm "Cài Chromium" trong tab *Tài khoản & Trình duyệt*.
- **Đăng nhập:** tab *Tài khoản & Trình duyệt* → "Mở đăng nhập" → tự đăng nhập trong cửa sổ hiện ra → đóng cửa sổ. App không lưu mật khẩu; phiên được giữ trong `.doto-data/browser-profiles/`.
- **Xác minh 2FA / CAPTCHA:** app dừng ở trạng thái *Cần xử lý*. Mở cửa sổ đăng nhập, hoàn tất xác minh, đóng cửa sổ, rồi bấm *Thử lại*.
- **Chạy ads:** chiến dịch mặc định chỉ điền bản nháp. Bật "Tự bấm Publish" chỉ khi bạn muốn tiền quảng cáo chạy ngay.
- **Đồng bộ kho:** tab *Kho & Đồng bộ sàn*. Điều chỉnh tồn hoặc ghi nhận đơn bán, số lượng mới được đưa lên Shopee và TikTok Shop.
- **Kiểm thử engine:** `npm test` (chạy unit test đồng bộ kho và kịch bản trình duyệt trên trang cục bộ).
- **Đóng gói worker cho Desktop:** `npm run worker:bundle` (CI chạy bước này trước khi build Tauri).

> ⚠️ Tự động hóa thao tác trên Shopee, TikTok Shop, Meta có thể vi phạm điều khoản nền tảng và khiến tài khoản bị hạn chế. Ưu tiên API chính thức khi đã có khóa; slot `server/adapters/officialApiSlots.ts` được giữ sẵn cho việc đó.
> Các công thức thao tác (`server/browser/recipes.ts`) chưa được kiểm thử trên tài khoản thật; giao diện sàn thay đổi thường xuyên.

---

## 4. Quy Trình Chuyển Đổi Giữa Antigravity · Claude · Codex

Mọi AI Agent đều tuân thủ quy trình 3 lệnh:

```bash
# 1. Đầu phiên chạy: Đọc HANDOFF.md & kiểm tra tính toàn vẹn DIRECTORY_MAP.md
npm run agent:start -- --agent=antigravity

# 2. Kiểm tra mọi file trong dự án đã được giải thích chức năng trong DIRECTORY_MAP.md chưa
npm run agent:verify

# 3. Trước khi kết thúc phiên: Ghi HANDOFF.md mới & lưu lịch sử vào .agent-memory/handoff-logs/
npm run agent:finish -- --agent=antigravity --summary="Tóm tắt công việc vừa hoàn tất"
```
