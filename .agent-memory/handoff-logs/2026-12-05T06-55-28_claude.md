# BIÊN BẢN BÀN GIAO CÔNG VIỆC LIÊN PHIÊN (HANDOFF.md)

> **QUY TẮC BẮT BUỘC CHO MỌI AI AGENT (ANTIGRAVITY / CLAUDE / CODEX):**
> 1. **Đầu phiên chạy:** Bắt buộc đọc toàn bộ file này cùng `.agent-memory/PROJECT_MEMORY.md` và `.agent-memory/DIRECTORY_MAP.md` trước khi sửa code hoặc thực thi nghiệp vụ.
> 2. **Cuối phiên chạy:** Bắt buộc cập nhật lại file `HANDOFF.md` này và ghi bản lưu vào `.agent-memory/handoff-logs/` trước khi kết thúc phiên.

## 1. Thông Tin Phiên Gần Nhất
- **Agent thực hiện cuối cùng:** `CLAUDE`
- **Thời điểm bàn giao:** `2026-12-05T06:55:28.439Z`
- **Tóm tắt phiên:** DoTo Slicer (fork Bambu Studio v02.09.02.62, AGPL-3.0): patch 0002 đổi tên/thư mục dữ liệu DoToSlicer/bundle id com.dotoapp.doto-slicer/About, icon riêng, cài vendor Flashforge Creator 5/5 Pro + Snapmaker U1 (OrcaSlicer main @ e20db29); máy đích snapmaker_u1 trong 3D Printing Studio (đầu phun 0.2-0.8, filament theo compatible_printers, validator nhận macro của profile); CI: slicer-smoke.ts slice thật 1 đầu/4 đầu mỗi máy, bộ cài riêng setup.exe/portable.zip/.dmg/.app.zip + source.tar.gz; test 208 (205 đạt, 3 cần máy in), E2E 31/31; version 2.0.0-alpha.2, PR #2 draft. Đang chạy: release v2.0.0-alpha.1 (run 47486744882) và v2.0.0-alpha.2 (run 47491371217). Tiếp theo: theo dõi 2 run, sửa lỗi CI tận gốc, đọc báo cáo slicing-check (4 đầu có thể cần patch BambuStudio), điền RELEASE_REPORT + FINAL_DELIVERY_REPORT mục 8; backup ổ E: vẫn BLOCKED.
- **Kiểm tra bản đồ thư mục (DIRECTORY_MAP.md):** Đạt 100% (377 file đã mô tả đầy đủ)

## 2. Các Hạng Mục Đã Hoàn Thành
- [x] [CLAUDE] DoTo Slicer (fork Bambu Studio v02.09.02.62, AGPL-3.0): patch 0002 đổi tên/thư mục dữ liệu DoToSlicer/bundle id com.dotoapp.doto-slicer/About, icon riêng, cài vendor Flashforge Creator 5/5 Pro + Snapmaker U1 (OrcaSlicer main @ e20db29); máy đích snapmaker_u1 trong 3D Printing Studio (đầu phun 0.2-0.8, filament theo compatible_printers, validator nhận macro của profile); CI: slicer-smoke.ts slice thật 1 đầu/4 đầu mỗi máy, bộ cài riêng setup.exe/portable.zip/.dmg/.app.zip + source.tar.gz; test 208 (205 đạt, 3 cần máy in), E2E 31/31; version 2.0.0-alpha.2, PR #2 draft. Đang chạy: release v2.0.0-alpha.1 (run 47486744882) và v2.0.0-alpha.2 (run 47491371217). Tiếp theo: theo dõi 2 run, sửa lỗi CI tận gốc, đọc báo cáo slicing-check (4 đầu có thể cần patch BambuStudio), điền RELEASE_REPORT + FINAL_DELIVERY_REPORT mục 8; backup ổ E: vẫn BLOCKED.
- [x] [CLAUDE] v2.0.0-alpha.1: runtime đa agent (76 agent, scheduler SQLite, cô lập workspace/process/worktree/khóa), AI Manager, adapter Claude Code/Codex/Antigravity, AI Usage, 3D Printing Studio (3MF Bambu→Flashforge Creator 5/5 Pro, sidecar BambuStudio build trong CI), bảo mật + truy cập từ xa (auth, CSRF, RBAC, ghép thiết bị, LAN/Tailscale/Cloudflare), Dashboard v2 (vi/en, sáng/tối, PWA), backup git, CI phát hành prerelease. Kiểm thử: 189/192 pass (3 cần máy in), E2E 30/30, cargo fmt/clippy đạt. NOT VERIFIED: Codex/Antigravity/Tailscale/Cloudflare/máy in/thiết bị di động thật, keychain macOS/Windows, slicer sidecar (chờ CI). BLOCKED: backup ổ E: (chạy scripts/backup-project.ps1 trên Windows). Tiếp theo: theo dõi CI tag v2.0.0-alpha.1, sửa lỗi CI nếu có, kiểm thử với tài khoản/thiết bị thật, Skills Library import, Video Studio.
- [x] [CLAUDE] v1.1.0: tích hợp trình duyệt thật (Playwright + Chrome/Edge đã cài, profile bền vững theo tài khoản), hàng đợi job tuần tự với needs_human khi gặp checkpoint/2FA, công thức theo sàn (Facebook, Instagram, Threads, YouTube, TikTok, Shopee Seller, TikTok Shop Seller), đồng bộ tồn kho và sản phẩm giữa Shopee và TikTok Shop (hàm thuần, gộp job), worker Node đóng gói cho Tauri (spawn có DOTO_DATA_DIR). Đã xác minh: lint (3 cảnh báo cũ), build, 18 test, cargo check (exit 0), chụp màn hình 2 tab mới không lỗi console, agent:verify 66/66. CHƯA xác minh: selector trên sàn thật (sandbox không truy cập được các trang này), DMG/MSI (chỉ build được trên CI). BLOCKER: push git bị 403 (cần cài Claude GitHub App cho repo hoặc kết nối lại GitHub). Bước tiếp theo: khi push được, commit, mở draft PR vào main, tag v1.1.0 để workflow build-universal.yml đính kèm bản cài vào release; sau đó kiểm thử các công thức trên tài khoản thật và xử lý comment/DM (hiện chưa tự động hóa).
- [x] [ANTIGRAVITY] Bổ sung script npm run tauri cho tauri-apps/tauri-action@v0 để biên dịch và xuất bản bộ cài Windows & macOS Universal vào GitHub Release v1.0.0
- [x] [ANTIGRAVITY] Đồng bộ package-lock.json khớp 100% với package.json để GitHub Actions npm ci build Windows & macOS Universal Release v1.0.0 thành công
- [x] [ANTIGRAVITY] Bổ sung bộ icon Tauri cho Windows & macOS Universal, nâng cấp workflow build-universal.yml tự động xuất bộ cài .exe/.msi/.dmg/.zip lên GitHub Release v1.0.0
- [x] [ANTIGRAVITY] Hoàn thành xây dựng DoTo OmniGrowth v1.0 (Windows, macOS Universal & Web): Dashboard hệ sinh thái hiện có & sắp ra mắt, Studio chạy Ads (FB/Shopee/TikTok) nhắm tuổi-khu vực-thiết bị-giới tính-bán kính tọa độ, Bộ tối ưu chi phí Ads & đề xuất 3 mức giá bán có lời, Quản trị đăng bài/comment/tin nhắn 5 MXH (FB/YT/Threads/IG/TikTok) theo kiến trúc Dual-Adapter, tích hợp 3 AI Agent (Claude/Codex/Antigravity) và bộ nhớ bàn giao .agent-memory/
- [x] [ANTIGRAVITY] Hoàn thành yêu cầu: "Chạy chiến dịch Ads trên Facebook, Shopee, TikTok cho nữ 22-35 tuổi bán kính 10km quanh Quận 1, tự tối ưu giá bán có lãi và đăng bài lên cả 5 kênh MXH kèm trả lời comment đang chờ."
- [x] Khởi tạo chiến dịch Ads "Chiến dịch Đẩy Đơn Đa Sàn — Tối Ưu Bán Kính Địa Lý" trên [facebook, shopee, tiktok] (bán kính 12km)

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
