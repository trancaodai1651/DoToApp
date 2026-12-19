# Triển khai tunnel riêng

## Chế độ DashboardOnly (ứng viên, chưa nghiệm thu production)

Mặc định vẫn sử dụng Access và email cụ thể. Chủ dự án có thể chọn chế độ công khai **trang đăng nhập** (không phải dữ liệu công khai) bằng `-Action Tunnel -DashboardOnly`. Bộ cài từ chối nếu hostname đã có ứng dụng Access hay tuyến/DNS xung đột, không tạo policy bypass và không đổi chế độ của biên nhận có sẵn. Chỉ hỗ trợ ứng dụng ghim v0.1.1-rc.1 sau kiểm tra CI; cần đúng thông tin đăng nhập admin sinh ngẫu nhiên 64 hex, tài khoản admin duy nhất không có command, bất đồng thông tin ghép nối bị từ chối. Không dùng mật khẩu dễ đoán. Token cần quyền đọc Zone, sửa DNS giới hạn đúng zone, sửa Tunnel của đúng tài khoản và đọc Access Apps and Policies (chế độ mặc định vẫn cần Edit cho Access). Không lưu token API, chỉ lưu token connector riêng ở 01. Tạo bản sao trước thay đổi. Tiếp tục khi nhập chính xác `DASHBOARD ONLY` tại prompt; truy cập không xác thực phải bị từ chối ở API/camera/command, /ingest và /frame vẫn 404. Nếu probe công khai sau publish thất bại, tắt riêng unit vừa publish, giữ biên nhận để kiểm tra và chạy lại; không ảnh hưởng tunnel khác. Không tự chuyển giữa hai chế độ.

```powershell
.\scripts\windows\DEPLOY-DOTO.ps1 -Action Tunnel -DashboardOnly -ProxyPort <proxy-port> -EdgePort <edge-port>
.\scripts\windows\DEPLOY-DOTO.ps1 -Action TunnelStatus -DashboardOnly -ProxyPort <proxy-port> -EdgePort <edge-port>
.\scripts\windows\DEPLOY-DOTO.ps1 -Action Verify -DashboardOnly -ProxyPort <proxy-port> -EdgePort <edge-port>
```

Điểm hạn chế: trang đăng nhập và health endpoint nhìn được trên Internet; giới hạn đăng nhập hiện tại là toàn ứng dụng, có nguy cơ bị lạm dụng làm gián đoạn đăng nhập. Không chia sẻ tài khoản admin cho công chúng. Access vẫn là lựa chọn khuyến nghị khi không cần truy cập công khai. Chỉ đánh dấu hoàn thành sau CI, probe TLS và kiểm tra trình duyệt đăng nhập/đăng xuất, WS và quyền API. Xem [phát triển qua Codex SSH](CODEX_REMOTE_DEV.md).

## Thực thi tại 01 sau khi xác minh nội bộ

Bộ cài [7c822cc](https://github.com/trancaodai1651/DoToApp/commit/7c822cc7e1c0ad7bc82137113d9aca5f1c2e21f5) trên nhánh `ops/doto-bootstrap` đã qua [CI bộ cài](https://github.com/trancaodai1651/DoToApp/actions/runs/50523073161/job/155892526646). Ứng dụng vẫn ghim `v0.1.1-rc.1` tại `85e43f4bd0838bfa07903f9e594ebb666db834b4`. Chưa clone trên máy người dùng hoặc Ubuntu. Phiên Windows báo CreateProcessWithLogonW 3 trước khi chạy SSH, kể cả từ thư mục hệ thống. Chưa backup máy thật, chưa tạo tài nguyên Cloudflare, chưa kết nối máy in. [Đo công khai](https://github.com/trancaodai1651/DoToApp/actions/runs/50523073161/job/155892526846) lúc 01:22:55 ngày 20/12/2026 theo giờ Việt Nam trả lỗi phân giải DNS, curl 6.

Dùng phiên 01 tại thư mục bộ cài đã xác minh. Kiểm tra trước các tuyến được quản lý cục bộ vì API chỉ đọc được cấu hình từ xa. Kiểm tra cả chính sách wildcard và Access theo đường dẫn, phương thức đăng nhập được kích hoạt và MFA tại IdP. Cần tài khoản có Zero Trust, token giới hạn cho đọc zone, sửa DNS đúng zone, quản lý Cloudflare Tunnel và Access Apps and Policies của đúng tài khoản. Không gửi token qua chat hoặc tham số lệnh.

```bash
sudo bash scripts/bootstrap/install-cloudflare.sh
sudo bash scripts/bootstrap/verify-production.sh 01 --public
sudo systemctl is-active doto-print-farm.service
sudo systemctl is-enabled doto-print-farm.service
```

Có thể thay bằng `-Action Tunnel` từ Windows. Nhập mật khẩu dashboard, danh sách email chính xác cách nhau bằng dấu phẩy và token API tại prompt riêng. Mật khẩu và token được nhập ẩn. Bộ cài đối chiếu danh sách quyền, từ chối wildcard DNS, ứng dụng trùng, tunnel trùng không có biên nhận hoặc tệp systemd khác. Lưu thông tin trước thay đổi trong thư mục sao lưu riêng. Nếu chưa có cloudflared, dùng kho APT có chữ ký. Dừng nếu binary hiện tại thiếu --token-file.

Bộ cài tạo ứng dụng self-hosted và kiểm tra đúng một policy Allow khớp danh sách email trước khi tạo route. Dịch vụ dùng token riêng, không giữ API token. Chỉ thêm CNAME khi tunnel healthy, kiểm tra lại Access và không có bản ghi trùng. Nếu API ngắt giữa chừng, đối chiếu tài nguyên và `/etc/doto-farm/cloudflare.json` trước khi chạy lại. Không tự dọn tài nguyên. Kiểm tra trình duyệt tách riêng theo [tiêu chí nghiệm thu](PRODUCTION_VERIFICATION.md).

Tham chiếu [API Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel-api/), [Access](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) và [gói cài](https://pkg.cloudflare.com/).

## Checklist thủ công

**Trạng thái BLOCKED.** Chưa xác thực tài khoản quản lý zone và chưa có origin đã nghiệm thu. Chưa tạo DNS hoặc tunnel. Nút chặn hiện tại là phiên Windows không khởi chạy được SSH và trình duyệt.

1. Trên máy trung tâm, chạy healthcheck, xác minh bind proxy chỉ tại loopback, kiểm tra cả 401 của API và camera khi không có phiên. Không định tuyến cổng nhận telemetry ra Internet.
2. Đăng nhập Cloudflare Zero Trust bằng tài khoản có quyền đọc tunnel, sửa tunnel và DNS của zone tương ứng. Kiểm tra quyền Access, DNS, hostname công khai, ingress và tuyến wildcard hiện hữu. Sao lưu cấu hình vào kho riêng. Nếu tên miền đã phục vụ dịch vụ khác, dừng để đối chiếu chủ sở hữu. Giữ nguyên các tuyến khác.
3. Tạo ứng dụng Access dạng self-hosted cho `3d.cloud09.id.vn`, giới hạn người vận hành, bật MFA tại IdP. Chặn mặc định. Xác minh chính sách trước khi nối origin. Chọn tunnel sẵn có chỉ khi mọi connector đều trỏ đúng origin. Nếu cần tunnel riêng, tạo `doto-print-farm` trên máy 01. Không chạy replica tại 02 chỉ để dự phòng.
4. Nếu dùng tunnel riêng, kiểm tra `command -v cloudflared`, phiên bản hỗ trợ `--token-file` và đường dẫn curl. Lưu token ngoài Git tại /etc/doto-farm/tunnel.token, owner root, mode 0600. Tạo tunnel.env chỉ chứa PROXY_PORT trùng với cấu hình trung tâm. Sau khi sao lưu, cài unit trong infrastructure/cloudflare bằng systemd, daemon-reload rồi enable --now riêng unit đó. Không thay dịch vụ cloudflared hệ thống.
5. Public hostname trỏ HTTP tới 127.0.0.1 tại PROXY_PORT. Bật WebSockets, tắt cache API, camera và trang phiên. Chỉ cho phép snapshot theo nhu cầu khi gói dịch vụ phù hợp. Với luồng video liên tục, sử dụng mạng Tailscale riêng hoặc dịch vụ video phù hợp. Chưa cấu hình truyền video liên tục qua tunnel.
6. Kiểm tra HTTPS từ mạng ngoài và điện thoại, Access, đăng nhập, quyền từng máy, WS 101 tại /ws/, lịch sử, camera khi có quyền và hết phiên. Xác minh /frame và /ingest trả 404 từ proxy. Kiểm tra cả trường hợp mất đường đến 02. Chỉ công bố khi đạt.

## Quay lui

Tắt riêng unit vừa cài. Gỡ liên kết mới sau khi đối chiếu bản sao, giữ các bản ghi cũ và quyền truy cập cũ. Không chuyển quyền ghi DB. Chỉ chuyển origin thủ công sau khi cô lập 01 và xác minh DB, khóa ghi, session và health của ứng viên.

Tham khảo [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/), [replica](https://developers.cloudflare.com/tunnel/configuration/), [video](https://developers.cloudflare.com/fundamentals/reference/policies-compliances/delivering-videos-with-cloudflare/).
