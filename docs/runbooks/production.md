# Vận hành DotoApp production

Public ingress tại `https://doto.cloud09.id.vn` dùng named tunnel đã dành riêng cho hostname. Route `http://api:8080` giữ nguyên sau khi chuyển ứng dụng. Node chính chạy connector và Caddy trong mạng Docker nội bộ, với alias `api` trỏ vào Caddy. Node thứ hai chạy connector và Caddy bằng tài khoản vận hành. Connector thứ hai dùng một mount namespace riêng với mục hosts `127.0.0.1 api`. Caddy ở máy này lắng nghe loopback. Token chỉ nằm trong cấu hình hạn chế quyền trên hai host. Caddy ưu tiên app cùng máy và dùng origin Tailnet trực tiếp của peer khi readiness lỗi.

API và worker dùng release theo SHA dưới `~/.local/share/dotoapp/releases`, với cấu hình ở `~/.config/dotoapp`. Node chính dùng hai user service systemd. Node thứ hai dùng cron và flock cho API, worker, Caddy và cloudflared. Các mục cron được giới hạn bằng cặp marker DOTOAPP RUNTIME và DOTOAPP EDGE. Kiểm đầy đủ quyền ghi thư mục và trạng thái process sau thay đổi. Giữ worker drain và tránh dừng đồng thời cả hai connector.

Hai ứng dụng kết nối bằng TLS có xác minh CA tới `dotoapp_prod` trong cụm PostgreSQL hiện hữu, với role `dotoapp_runtime` chỉ nhận kết nối từ hai origin đã cấp quyền. Standby vẫn là async. Khi đổi primary, xác minh fencing và WAL replay, thiết lập quyền host xác thực TLS của role trên primary mới rồi kiểm readiness cả hai app. Diễn tập promote trong môi trường cô lập trước khi áp dụng production.

Tài khoản khởi tạo là `admin`. Người có quyền SSH trên node chính có thể đọc mật khẩu trong `~/.config/dotoapp/admin-bootstrap` ở terminal riêng. Đặt lại bằng lệnh account trong release đã kích hoạt với `runtime.env` và mật khẩu từ stdin. Lệnh thu hồi phiên cũ. Giữ bí mật ngoài GitHub, log và file cài đặt.

Kiểm hiện trạng ở `/api/health/ready` từ public và từng origin. Chờ một origin healthy trước khi đặt marker `~/.local/share/dotoapp/drain` tại origin còn lại. Migrate một lần và áp dụng cùng release, từng node. Trên node cron, cập nhật symlink `current` dưới khóa triển khai và yêu cầu tiến trình cũ kết thúc có kiểm soát. Kiểm phiên bản public và direct sau khi bỏ marker.

Backup khi thu hồi dịch vụ cũ nằm trong `~/.local/share/dotoapp/rollback` của node chính, kèm danh tính image và checksum. Xác minh `pg_restore --list` và restore sang DB riêng trước khi cần dữ liệu. Các volume cũ còn lưu để phục hồi. Rollback DotoApp dùng release trước với schema tương thích theo [runbook rollout](deploy.md).
