# DoTo OmniGrowth — Hệ Điều Hành Marketing Sản Phẩm & Đa AI Agent

Ứng dụng đa nền tảng chạy trên **Windows 10/11**, **macOS Universal (Apple Silicon M-series + Intel)** và **Trình duyệt Web**, tích hợp điều phối liên phiên giữa **Antigravity**, **Claude (Claude Code)** và **OpenAI Codex**.

---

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
