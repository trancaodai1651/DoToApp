# GIAO THỨC ĐIỀU PHỐI ĐA AI AGENT — DoTo OmniGrowth (`AGENTS.md`)

Tài liệu này là quy chuẩn bắt buộc dành cho **OpenAI Codex**, **Claude Code** và **Antigravity** khi làm việc trên mã nguồn `DoToApp`.

## QUY TẮC BẮT BUỘC MỖI PHIÊN LÀM VIỆC (MANDATORY SESSION PROTOCOL)

### Bước 1: TRƯỚC KHI BẮT ĐẦU MỌI CÔNG VIỆC (PRE-RUN)
Bất kỳ AI Agent nào vừa được khởi động **BẮT BUỘC** phải thực hiện theo đúng thứ tự:
1. Chạy lệnh kiểm tra đầu phiên (hoặc đọc trực tiếp 3 tệp sau):
   ```bash
   npm run agent:start
   ```
2. Đọc toàn bộ 3 tệp cốt lõi trong thư mục bộ nhớ chung:
   - `.agent-memory/HANDOFF.md` — Xem Agent phiên trước vừa làm xong gì, đang dở việc gì, có cảnh báo gì.
   - `.agent-memory/PROJECT_MEMORY.md` — Nắm vững kiến trúc Dual-Adapter, thuật toán giá bán, cấu hình Tauri v2 (Windows + macOS Universal + Web).
   - `.agent-memory/DIRECTORY_MAP.md` — Nắm rõ từng nhánh thư mục nhỏ và chức năng cụ thể của từng file trước khi tạo/sửa file.

### Bước 2: TRONG KHI THỰC HIỆN YÊU CẦU NGƯỜI DÙNG
- Mọi tính năng liên quan tới **Ads (Facebook, Shopee, TikTok)** và **Mạng xã hội (Facebook, YouTube, Threads, Instagram, TikTok)** đều phải tuân thủ **Kiến trúc Dual-Adapter**:
  - Hoạt động ngay không cần API chính thống thông qua `server/adapters/browserSessionAdapter.ts`.
  - Đồng thời khai báo rõ schema/interface chờ sẵn tại `server/adapters/officialApiSlots.ts` để tích hợp API chính thống về sau.
- Giữ chuẩn thẩm mỹ Vanilla CSS (không cài thêm TailwindCSS nếu người dùng chưa yêu cầu; không dùng màu tím trên nền tối).
- Nếu tạo thêm bất kỳ thư mục hay file mới nào, phải ghi chú ngay chức năng của file đó vào `.agent-memory/DIRECTORY_MAP.md` và mảng `DIRECTORY_ENTRIES` trong `server/store.ts`.

### Bước 3: TRƯỚC KHI KẾT THÚC PHIÊN LÀM VIỆC (POST-RUN)
Không được phép kết thúc phiên khi chưa bàn giao! Trước khi trả kết quả cuối cùng cho người dùng:
1. Cập nhật `.agent-memory/DIRECTORY_MAP.md` nếu có thay đổi cấu trúc file.
2. Cập nhật `.agent-memory/PROJECT_MEMORY.md` nếu có quyết định kiến trúc mới.
3. Ghi biên bản bàn giao mới vào `.agent-memory/HANDOFF.md` và lưu bản chụp lịch sử vào `.agent-memory/handoff-logs/` thông qua lệnh:
   ```bash
   npm run agent:finish -- --agent=codex --summary="Mô tả ngắn gọn các hạng mục vừa hoàn thành và việc tiếp theo"
   ```
4. Chạy `npm run build` để đảm bảo cả TypeScript và Vite Web/Desktop bundle biên dịch sạch lỗi 100%.
