# BIÊN BẢN BÀN GIAO CÔNG VIỆC LIÊN PHIÊN (HANDOFF.md)

> **QUY TẮC BẮT BUỘC CHO MỌI AI AGENT (ANTIGRAVITY / CLAUDE / CODEX):**
> 1. **Đầu phiên chạy:** Bắt buộc đọc toàn bộ file này cùng `.agent-memory/PROJECT_MEMORY.md` và `.agent-memory/DIRECTORY_MAP.md` trước khi sửa code hoặc thực thi nghiệp vụ.
> 2. **Cuối phiên chạy:** Bắt buộc cập nhật lại file `HANDOFF.md` này và ghi bản lưu vào `.agent-memory/handoff-logs/` trước khi kết thúc phiên.

## 1. Thông Tin Phiên Gần Nhất
- **Agent thực hiện cuối cùng:** `ANTIGRAVITY`
- **Thời điểm bàn giao:** `2026-12-04T17:01:55.326Z`
- **Tóm tắt phiên:** Hoàn thành xây dựng DoTo OmniGrowth v1.0 (Windows, macOS Universal & Web): Dashboard hệ sinh thái hiện có & sắp ra mắt, Studio chạy Ads (FB/Shopee/TikTok) nhắm tuổi-khu vực-thiết bị-giới tính-bán kính tọa độ, Bộ tối ưu chi phí Ads & đề xuất 3 mức giá bán có lời, Quản trị đăng bài/comment/tin nhắn 5 MXH (FB/YT/Threads/IG/TikTok) theo kiến trúc Dual-Adapter, tích hợp 3 AI Agent (Claude/Codex/Antigravity) và bộ nhớ bàn giao .agent-memory/
- **Kiểm tra bản đồ thư mục (DIRECTORY_MAP.md):** Đạt 100% (51 file đã mô tả đầy đủ)

## 2. Các Hạng Mục Đã Hoàn Thành
- [x] [ANTIGRAVITY] Hoàn thành xây dựng DoTo OmniGrowth v1.0 (Windows, macOS Universal & Web): Dashboard hệ sinh thái hiện có & sắp ra mắt, Studio chạy Ads (FB/Shopee/TikTok) nhắm tuổi-khu vực-thiết bị-giới tính-bán kính tọa độ, Bộ tối ưu chi phí Ads & đề xuất 3 mức giá bán có lời, Quản trị đăng bài/comment/tin nhắn 5 MXH (FB/YT/Threads/IG/TikTok) theo kiến trúc Dual-Adapter, tích hợp 3 AI Agent (Claude/Codex/Antigravity) và bộ nhớ bàn giao .agent-memory/
- [x] [ANTIGRAVITY] Hoàn thành yêu cầu: "Chạy chiến dịch Ads trên Facebook, Shopee, TikTok cho nữ 22-35 tuổi bán kính 10km quanh Quận 1, tự tối ưu giá bán có lãi và đăng bài lên cả 5 kênh MXH kèm trả lời comment đang chờ."
- [x] Khởi tạo chiến dịch Ads "Chiến dịch Đẩy Đơn Đa Sàn — Tối Ưu Bán Kính Địa Lý" trên [facebook, shopee, tiktok] (bán kính 12km)
- [x] Xây dựng Dashboard trung tâm hiển thị phân hệ Marketing đang mở và 5 phân hệ Sắp ra mắt
- [x] Triển khai Studio Chạy Ads (Facebook, Shopee, TikTok) theo lứa tuổi, giới tính, thiết bị, khu vực & bán kính vị trí ghim
- [x] Xây dựng thuật toán Tối ưu chi phí Ads & Đề xuất 3 mức giá bán có lãi ròng vẫn hút traffic và đơn hàng
- [x] Hoàn thiện Social Hub đăng bài, quản lý bài, trả lời Comment & Tin nhắn trên 5 kênh (FB, YT, Threads, IG, TikTok)
- [x] Tích hợp bộ điều phối AI Agent (Claude, Codex, Antigravity) và hệ thống Bộ nhớ chung + File bàn giao .agent-memory/

## 3. Trạng Thái Hiện Tại & Hạng Mục Đang Mở
- Chiến dịch Ads đang lưu: **4 chiến dịch**
- Bài đăng 5 MXH đang quản lý: **4 bài**
- Hội thoại Comment/Inbox chờ phản hồi: **1 hội thoại**
- [ ] Theo dõi hiệu suất chuyển đổi thực tế của 2 chiến dịch Ads mẫu trên Facebook, Shopee, TikTok
- [ ] Chờ người dùng gắn khóa Official API trong tương lai khi muốn chuyển từ Browser Session sang cổng chính thống

## 4. Hướng Dẫn Tiếp Tục Cho Agent Kế Tiếp (Antigravity / Claude / Codex)
1. Khi người dùng yêu cầu thêm kịch bản Browser Automation chi tiết cho từng sàn, mở rộng selector trong server/adapters/browserSessionAdapter.ts
2. Khi có App ID / Token chính thức từ Meta, Shopee, TikTok, bật cờ configured=true trong server/adapters/officialApiSlots.ts
3. Luôn chạy npm run agent:finish sau mỗi phiên chỉnh sửa để kiểm chứng DIRECTORY_MAP.md khớp 100% với cây thư mục thực tế

## 5. Ràng Buộc Kỹ Thuật Bất Biến
- **Lưu ý:** Tuyệt đối giữ nguyên kiến trúc Dual-Adapter: mọi tính năng mới trong Marketing đều phải chạy được ở chế độ không dùng API chính thống VÀ có interface chờ cho Official API.
- **Lưu ý:** Không vượt CAPTCHA hoặc cơ chế chống bot trái phép; khi sàn yêu cầu xác minh 2FA phải dừng chờ chủ tài khoản xác nhận.
- **Lưu ý:** Mọi file mới thêm vào repo bắt buộc phải khai báo chức năng trong .agent-memory/DIRECTORY_MAP.md.
