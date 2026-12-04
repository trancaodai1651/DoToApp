# CHỈ DẪN CHUYÊN BIỆT CHO ANTIGRAVITY AGENT (`.antigravity/instructions.md`)

Tệp này định nghĩa quy trình làm việc chuẩn khi dự án `DoToApp` được mở bằng **Antigravity**.

## Quy Trình Vận Hành Liên Thông 3 AI Agent (Antigravity ↔ Claude ↔ Codex)

1. **Khởi động phiên (Mandatory Pre-Run):**
   - Đọc `.agent-memory/HANDOFF.md` đầu tiên để tiếp nhận bàn giao từ phiên trước.
   - Tra cứu `.agent-memory/DIRECTORY_MAP.md` và `.agent-memory/PROJECT_MEMORY.md` để nắm chính xác vị trí file và kiến trúc hiện hữu.
   - Chạy `npm run agent:start -- --agent=antigravity` để xác minh không có file mồ côi nào chưa được ghi nhận trong bản đồ thư mục.

2. **Nguyên tắc kỹ thuật bất biến:**
   - Duy trì 1 codebase giao diện duy nhất (`src/`) chạy trên cả **Web**, **Windows 10/11** và **macOS Universal** (`src-tauri/`).
   - Mọi tính năng chạy Ads (`Facebook`, `Shopee`, `TikTok`) và Quản trị MXH (`Facebook`, `YouTube`, `Threads`, `Instagram`, `TikTok`) đều giữ cấu trúc **Dual-Adapter**:
     - `BrowserSessionAdapter` (chạy ngay qua phiên trình duyệt người dùng đã đăng nhập hợp lệ, tuyệt đối không vượt CAPTCHA hay cơ chế chống bot trái phép).
     - `OfficialApiSlots` (để sẵn khung tích hợp API chính thống tương lai).
   - Bộ tối ưu giá bán (`shared/pricingEngine.ts`) luôn đảm bảo biên lợi nhuận ròng dương (`Net Profit > 0`) sau khi trừ giá vốn, đóng gói, phí sàn và CPA quảng cáo.

3. **Kết thúc phiên (Mandatory Post-Run):**
   - Cập nhật `.agent-memory/DIRECTORY_MAP.md` cho mọi file/nhánh thư mục mới hoặc thay đổi.
   - Chạy `npm run agent:finish -- --agent=antigravity --summary="..."` để xuất bản `.agent-memory/HANDOFF.md` mới và lưu bản ghi lịch sử vào `.agent-memory/handoff-logs/`.
