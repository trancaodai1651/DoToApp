# Cài DotoApp trên hai máy Ubuntu

Trạng thái bàn giao ngày 20/12/2026 là **chưa triển khai**. Không dùng kết quả CI để xác nhận máy thật. Mã ứng dụng `v0.1.1-rc.1` cố định tại `85e43f4bd0838bfa07903f9e594ebb666db834b4`. Bộ cài độc lập tại `060a39c8d6001ed67416d4f7d808a8e4b4dcaf82`. Git clone từng máy, kiểm tra tag và job verify thành công trước dry run.

| Máy | Thành phần | Vùng truy cập |
|---|---|---|
| 01 | doto-farm-01 gồm db PostgreSQL 17, central với dashboard và proxy Nginx | HTTP 8770 loopback, ingest 8771 tại Tailscale IPv4, DB nội bộ |
| 02 | doto-farm-02 gồm edge, SQLite, outbox và adapter LAN | MagicDNS của 01, chưa đăng ký máy in |
| 01 | doto-print-farm.service | Chỉ chạy sau cấu hình Access, kết nối ra ngoài |

Dùng [Windows](WINDOWS_DEPLOYMENT.md) hoặc hai phiên SSH tương tác [01](SERVER01_INSTALL.md), [02](SERVER02_INSTALL.md). Trước khi chạy, xác minh fingerprint SSH ngoài băng, quyền sudo và Tailscale giữa hai máy. Kiểm tra dung lượng Docker, cổng, NTP và dịch vụ cũ. Giữ bản sao ngoài máy theo quy trình nội bộ. Không thêm runner vào mạng xưởng.

## Bố trí mã và trạng thái

- `scripts/windows/` điều phối từ Windows. Mỗi lần gọi kiểm tra máy qua Tailscale, khóa SSH và hostname. Bộ cài trên máy đích nằm trong `/opt/doto-print-farm-tools/<SHA>`.
- `scripts/bootstrap/` là công cụ vận hành. Các tệp Bash chọn vai trò, farm.py kiểm tra release, cấu hình và gọi lại scripts/ops.sh của đúng phiên bản. cf.py quản lý Access, tunnel và DNS riêng. Không đưa logic nghiệp vụ vào bộ cài.
- Trong ứng dụng, apps/central.js nhận HTTP, modules chứa dịch vụ, model và repository, dashboard là giao diện. apps/edge.js kết nối adapter trong connectors và ghi outbox. Xem [kiến trúc](../03-PROJECT-STRUCTURE.md).
- `/opt/doto-print-farm/releases/<SHA>` lưu checkout sạch. `current` là symlink chỉ đổi sau khi kiểm tra cục bộ. `shared` dành cho dữ liệu riêng. `deployment-history/events.jsonl` ghi thời gian UTC, bước và SHA. Dữ liệu chính nằm trong volume Compose.
- `/etc/doto-farm` chứa server01.env hoặc server02.env mode 0600, JSON root nhóm 1000 mode 0440 trong thư mục hạn chế. 02 có certs. Giả định Docker rootful không remap UID, người dùng node có GID 1000. Không sửa quyền thành world-readable.
- `/var/backups/doto-farm` lưu dữ liệu và cấu hình nhạy cảm. `/var/log/doto-farm` được dành riêng. Xem log thực bằng Docker và journalctl. Không gửi log thô ra ngoài.

## Trình tự

1. Audit cả hai, xử lý xung đột trước. Máy có Docker bị dừng cần kiểm tra workload cũ trước khi khởi động. Bộ cài không bật lại daemon đã có đang dừng.
2. Tạo **một** khóa ghép nối ngẫu nhiên 64 ký tự hex thường bằng trình quản lý mật khẩu, lưu riêng. Dùng cùng khóa ở hai máy. Chọn mật khẩu admin riêng 16–128 ký tự ASCII in được. Chỉ nhập qua prompt ẩn, không chuyển qua Git hoặc tham số lệnh.
3. Prepare cả hai trước khi apply. Bước này có thể cài Docker và Compose từ Ubuntu, tạo backup, clone và tạo cấu hình. Không thay mật khẩu đã có. Nếu chưa có Docker, cần Ubuntu cung cấp docker.io và docker-compose-v2. Không gỡ gói xung đột.
4. Apply 01 rồi 02. [Kiểm tra nội bộ](PRODUCTION_VERIFICATION.md), sau đó [tạo tunnel](CLOUDFLARE_TUNNEL.md) và xác minh ngoài mạng. Xem [cập nhật](UPDATE_GUIDE.md), [khôi phục](ROLLBACK_GUIDE.md) và [xử lý sự cố](TROUBLESHOOTING.md).
