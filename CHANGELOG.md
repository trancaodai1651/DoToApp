# Changelog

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
