# Rollout và tiếp quản

## Khảo sát

Kiểm CPU, RAM, ổ đĩa, trạng thái dịch vụ, quyền SSH/sudo, Tailscale direct/relay và jitter/loss/throughput trong hai chiều. Kiểm tra zone, route Tunnel và HEAD/DNS của hostname. Lần chuyển DoTo AI Cloud sang DotoApp ngày 09/12/2026 được ghi tại [runbook production](production.md).

## Chuẩn bị

- Tạo database và role riêng, user hệ thống riêng, chứng thư TLS tới endpoint DB nếu đi qua WAN theo cấu hình thực tế. Đặt biến môi trường ở `~/.config/dotoapp/runtime.env` với quyền 0600. Không cho database nhận kết nối Internet. Chỉ cho origin và DB kết nối qua ứng dụng/địa chỉ tailnet đã định.
- Cài hai unit trong `infra/systemd` vào `~/.config/systemd/user`, daemon-reload và bật chạy sau reboot. Cần linger trên cả hai host nếu dùng user service. Kiểm tra quyền và dung lượng trước khi bật. Dữ liệu và cấu hình nằm ngoài release directory.
- Tải một artifact Linux từ CI hoặc tạo bằng `bash infra/release/package.sh` trên Linux checkout sạch. Xác minh checksum từ nguồn tin cậy. Chuyển cùng archive và SHA-256 đến hai host bằng SSH đã kiểm khóa máy. `stage.sh ROOT COMMIT SHA256 ARCHIVE` kiểm digest, chuẩn bị Node và cài dependency theo lockfile. ROOT mặc định cho unit là đường dẫn tuyệt đối đến `~/.local/share/dotoapp`.
- Chạy rollout từ một máy điều phối, giữ khóa `flock` trong suốt lần migrate và kích hoạt hai node. Sau backup hợp lệ, từ release đã stage trên primary, nạp runtime.env rồi chạy `./runtime/bin/node dist/apps/api/migrate.js` một lần. Chỉ chạy migration tương thích phiên bản cũ khi rollout/rollback.
- Chạy `activate.sh ROOT COMMIT HEALTH_URL` từng node. Trước node tiếp theo, kiểm readiness và commit qua đường nội bộ và public. Marker drain khiến proxy rút origin qua health check; worker nhận SIGTERM và hoàn thành job nội bộ đang chạy. Nếu lỗi readiness, script thử khởi động release trước. Giữ schema tương thích và kiểm lại node cũ ngay.
- `Caddyfile.example` chọn local trước, sau đó origin trực tiếp của peer. Hai Caddy không proxy lẫn nhau. Sử dụng app origin trực tiếp trên tailnet, kiểm tra ACL và chặn truy cập public. `cloudflared.yml.example` là mẫu một named tunnel với connector trên từng Ubuntu; mỗi connector tới Caddy loopback trên máy của nó. Kiểm quyền Cloudflare, hostname, UUID/DNS và các route đang tồn tại trước chuyển đổi. Khi Cloudflare Access bật, nghiệm thu cả phiên web và desktop. Cấu hình bypass cache cho API và dữ liệu riêng tư.

- Đặt `ORDER_IMPORT_PRIMARY_NODE` bằng `NODE_ID` của máy chính trên cả hai worker. Máy chính báo tín hiệu qua PostgreSQL mỗi 5 giây. Khi tín hiệu còn mới, máy phụ chỉ nhận việc tiếp theo nếu máy chính đang bận. Sau 15 giây thiếu tín hiệu, máy phụ nhận được việc mới. Việc đang chạy chỉ được lấy lại khi lease 60 giây hết hạn và hàng tác vụ không còn khóa. Khi tín hiệu trở lại, máy chính được ưu tiên cho việc mới và máy phụ hoàn thành việc đã nhận.
- Hàng đợi cần PostgreSQL writer trong cả hai chế độ. Nếu mất đồng thời worker và writer trên máy A, thực hiện tiếp quản PostgreSQL có fencing theo [runbook](postgres-production-switch.md). Worker B tự tiếp tục sau khi có writer.

## Diễn tập

Kiểm tra mất A, mất B, app dừng khi connector vẫn chạy, connector dừng, lỗi kết nối tailnet, xác thực và tệp CSV thực qua public HTTPS. Ghi thời gian phục hồi và dữ liệu/job sau sự cố. Tác vụ có tác động phải có idempotency hoặc đối soát, không bật thử lại proxy mù.

Dùng PostgreSQL streaming replication và pg_basebackup/WAL đúng phiên bản; giữ backup có checksum, phân quyền, đủ dung lượng WAL. Diễn tập restore sang cơ sở cô lập, so số đơn, inventory invariant và tiến trình job. Khi mất primary, xác minh dừng/cô lập primary cũ, kiểm WAL replay và chọn điểm tiếp quản rồi mới promote; đổi endpoint DB và kiểm readiness từng node. Mở ghi ngoài chỉ khi đã đối soát cả cửa sổ WAL có thể mất, kể cả intent vắng trên database khôi phục. Repo hiện chỉ có thao tác ghi sổ và nhập tệp, mọi ghi thực bên ngoài do con người thao tác. Không bật auto-promote khi thiếu witness hoặc fencing độc lập.
