# Changelog

## v2.0.0-alpha.3 (prerelease)

### Sửa
- DoTo Slicer: slice máy 4 đầu (Flashforge Creator 5 / 5 Pro, Snapmaker U1) bị crash ở v2.0.0-alpha.2 vì profile xuất cho BambuStudio chỉ khai báo 1 vòi phun cho cả 4 đầu (`extruder_max_nozzle_count`, `extruder_nozzle_count`). Nay khai báo 1 vòi phun mỗi đầu và đủ các khoá theo đầu in như profile H2D.

## v2.0.0-alpha.2 (prerelease)

### Mới
- **DoTo Slicer**: phần mềm slicer riêng dựa trên Bambu Studio `v02.09.02.62` (AGPL-3.0) — tên/icon riêng, thư mục cấu hình riêng `DoToSlicer`, bundle id `com.dotoapp.doto-slicer`, ghi công Bambu Studio trong About. Bộ cài riêng Windows x64 (`setup.exe`, `portable.zip`) và macOS Universal (`.dmg`, `.app.zip`) kèm nguồn tương ứng; cùng bản build được nhúng trong DoToApp.
- **Snapmaker U1** (4 đầu in thay đầu, Klipper): profile chính thức từ OrcaSlicer `main` @ `e20db29`; máy đích mới trong 3D Printing Studio (đầu phun 0.2/0.4/0.6/0.8, preset, ánh xạ T0–T3, chuyển đổi 3MF, kiểm G-code), có trong DoTo Slicer.
- CI kiểm chứng slicing thật cho Creator 5 / 5 Pro / U1 (1 đầu và 4 đầu) bằng chính bản build, báo cáo đính kèm release.

### Thay đổi
- Dữ liệu profile hỗ trợ nhiều nguồn ghim, ghi nguồn theo từng file; đầu phun, process, filament chọn theo từng máy.
- Bộ kiểm tra G-code chấp nhận macro có trong G-code mẫu của chính profile máy đích.

## v2.0.0-alpha.1 (prerelease)

### Mới
- Runtime đa agent: 76 agent chuyên biệt (11 active, 45 experimental, 20 planned), queue/workspace/phiên/quyền riêng mỗi agent, SQLite (`node:sqlite`), state machine 16 trạng thái, scheduler có giới hạn toàn cục/agent/provider, DAG, phê duyệt, quota gate, khóa tài nguyên, retry backoff, circuit breaker, khôi phục sau khi host khởi động lại.
- AI Manager Bot: 5 chế độ (Manual, Auto Model, Auto Agent, Full Auto, Multi-Agent), lý do chọn agent/provider/model/effort, lập kế hoạch bằng AI provider có kiểm tra, giao sửa có giới hạn.
- Adapter Claude Code, OpenAI Codex, Google Antigravity (Unsupported khi runtime không hỗ trợ).
- AI Usage Monitor: quota chính thức tách khỏi token cục bộ, ngưỡng 70/85/95.
- 3D Printing Studio: 3MF Bambu → Flashforge Creator 5/5 Pro, thông số A/B/C/D, map T0–T3, kiểm G-code, chi phí in, slicer sidecar BambuStudio (build trong CI).
- Bảo mật & truy cập từ xa: đăng nhập, CSRF, RBAC, ghép thiết bị bằng mã/QR, LAN, Tailscale Serve, Cloudflare Tunnel, kho secret của hệ điều hành.
- Dashboard v2: menu nhóm, Sáng/Tối/Theo hệ thống, vi/en, responsive, PWA.
- Desktop: token cục bộ cho webview, tray, giữ host chạy khi đóng cửa sổ, worker phục vụ giao diện web cho thiết bị khác.
- Backup mã nguồn bằng git có xác minh SHA (script + Backup Agent).
- CI phát hành: validate, E2E, security scan, slicer, Windows x64, macOS Universal (kiểm lipo), web, prerelease kèm SHA256SUMS.

### Thay đổi
- Worker mặc định chỉ lắng nghe 127.0.0.1; bỏ CORS mở; mọi API cần đăng nhập.
- `/api/agents/execute` giao việc cho AI Manager thật thay vì mô phỏng; xóa `server/agents/orchestrator.ts`.
- Gộp v1.1.0: trình duyệt thật cho 7 tài khoản, hàng đợi job trình duyệt, đồng bộ Shopee ↔ TikTok Shop.

### Đã biết
Xem mục "Giới hạn đã biết" trong release notes và `docs/FINAL_DELIVERY_REPORT.md`.

## v1.0.0
Bản đầu tiên: Dashboard, Ads, tối ưu giá, đăng bài MXH, bộ nhớ bàn giao; bản cài Windows và macOS Universal.
